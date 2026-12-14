'use client'
// DV-02: the Strategy window. One dialog: target bracket, one-line summary, Strategy text, playgroup.
// Spec: docs/oracle/specs/deck-rail-strategy-tags.md section 3. Nothing here blocks, filters or refuses a suggestion
// because of bracket; the warning only informs.
// There is no Save button: changes save by themselves (a pause after typing, leaving a field, picking a bracket, closing).
import { useEffect, useId, useRef, useState } from 'react'
import { AlertTriangle, Check, Sparkles, WifiOff, X, XCircle } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { SaveStatus } from '@/components/SaveStatus'
import { cn } from '@/lib/utils'
import { BRACKETS, bracketReviewNote } from '@/lib/deck-bracket'
import { STRATEGY_BUSY, useLiveRefreshBusy } from '@/lib/live-refresh-holds'
import { useAutosave, type SaveResult } from '@/hooks/useAutosave'
import { PLAYGROUP_MAX, STRATEGY_MAX, SUMMARY_MAX, bracketWarning, shortDateText, type StrategyWindowData } from '@/lib/deck-strategy-window'
import { FOCUS_RING } from './focus'
export type { SaveResult }
export interface WindowValues {
  bracket: number | null
  summary: string
  strategy: string
  playgroup: string
}
export interface StrategyWindowProps {
  open: boolean
  deckName: string
  /** Undefined while loading. Fresh data arriving while the window is open is merged in; typed text is never replaced. */
  data: StrategyWindowData | undefined
  online: boolean
  onClose: () => void
  /** Saves only the fields that changed. */
  onSave: (changed: Partial<WindowValues>) => Promise<SaveResult>
  /** Sends unsaved fields when the page is hidden, closed or left (cannot wait for an answer). */
  onSaveOnLeave?: (changed: Partial<WindowValues>) => void
  /** Called after the window has closed; opens wherever History opens today. */
  onSeeHistory: () => void
  finalFocusRef?: React.RefObject<HTMLElement | null>
  /** Set by the Deck settings window: adds the tabs and the Deck health tab around this same form. */
  settings?: SettingsTabs
}
export type SettingsTab = 'strategy' | 'health'
export interface SettingsTabs {
  tab: SettingsTab
  onTabChange: (tab: SettingsTab) => void
  /** The Deck health tab's contents. Stays mounted (hidden) while the Strategy tab shows, so nothing typed there is lost. */
  health: React.ReactNode
  /** The Deck health tab puts its "save everything now" here; closing waits for it. Resolves false when a save failed. */
  flushHealth: React.MutableRefObject<(() => Promise<boolean>) | null>
  /** Optional build type row at the top of the Strategy tab. */
  build?: React.ReactNode
}
const NOT_SAVED_YET = 'Not saved yet. Nothing in History.'
function fromData(d: StrategyWindowData | undefined): WindowValues {
  return { bracket: d?.bracket ?? null, summary: d?.summary ?? '', strategy: d?.strategy ?? '', playgroup: d?.playgroup ?? '' }
}
/** The server tidies the one-line fields (spaces, line breaks), so those compare after the same tidying. */
const tidy = (v: unknown) => (typeof v === 'string' ? v.replace(/\s*[\r\n]+\s*/g, ' ').trim() : v)
const sameValue = (key: keyof WindowValues, a: unknown, b: unknown) => (key === 'summary' || key === 'playgroup' ? tidy(a) === tidy(b) : a === b)
const BTN = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-3 text-[length:var(--fs-xs)] font-medium sm:min-h-7 sm:min-w-7'
const OUTLINE = 'border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)]'
const LABEL = 'block text-[10px] font-medium uppercase tracking-wide text-[rgba(255,255,255,0.4)]'
const FIELD = 'w-full rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] px-2.5 py-1.5 text-[length:var(--fs-sm)] text-foreground placeholder:text-[rgba(255,255,255,0.3)]'
const UPDATED_BY_CLAUDE = (
  <span className="flex items-center gap-1.5 text-[length:var(--fs-xs)] text-muted-foreground" data-testid="updated-by-claude">
    <Sparkles className="size-4 shrink-0" aria-hidden="true" />
    Updated by Claude
  </span>
)

export function StrategyWindow(props: StrategyWindowProps) {
  const { open, deckName, data, online, onClose, onSave, onSaveOnLeave, onSeeHistory, finalFocusRef, settings } = props
  const showHealth = settings?.tab === 'health'
  const uid = useId()
  const auto = useAutosave<WindowValues>({
    initial: fromData(data),
    save: onSave,
    saveOnLeave: onSaveOnLeave,
    online,
    same: (k, a, b) => sameValue(k, a, b),
  })
  const { draft, status, lastSavedAt, error, notSaved, setField, saveNow, flush, discard, hold, applyIncoming, takeIncoming, keepMine } = auto
  // Fields Claude changed while the window was open (a small note shows until the next edit), and Claude's Strategy when it rewrote text being typed.
  const [claudeFields, setClaudeFields] = useState<(keyof WindowValues)[]>([])
  const [rewrite, setRewrite] = useState<string | null>(null)
  const [unsaved, setUnsaved] = useState<null | 'close' | 'history'>(null)
  // Closing while Claude's and the owner's Strategy are both waiting for a choice: the owner picks one, nothing is dropped.
  const [choosing, setChoosing] = useState<null | 'close' | 'history'>(null)
  const radioRefs = useRef<(HTMLButtonElement | null)[]>([])
  const keepEditingRef = useRef<HTMLButtonElement | null>(null)
  const chooseRef = useRef<HTMLButtonElement | null>(null)
  const closingRef = useRef(false)
  const hadData = useRef(data !== undefined)
  const loading = data === undefined
  useLiveRefreshBusy(STRATEGY_BUSY, status === 'saving')
  // Each time the window opens, old notes go away (adjusting state during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setClaudeFields([])
      setRewrite(null)
      setUnsaved(null)
      setChoosing(null)
    }
  }
  // Fresh data from the server (Claude changed the deck, or this window's own save came back): untouched fields take it,
  // anything being typed, waiting to save or failing to save is kept.
  useEffect(() => {
    if (!data) return
    const first = !hadData.current
    hadData.current = true
    const r = applyIncoming(fromData(data))
    // Merging what the server sent into the window's notes is syncing with outside data, which is what an effect is for.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (!first && r.replaced.length > 0 && data.updatedBy === 'claude') setClaudeFields((f) => [...new Set([...f, ...r.replaced])])
    if (r.conflicts.includes('strategy')) {
      hold('strategy') // nothing the owner typed is saved over Claude's version until they choose
      setRewrite(data.strategy)
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [data, applyIncoming, hold])
  useEffect(() => {
    if (unsaved) keepEditingRef.current?.focus()
  }, [unsaved])
  useEffect(() => {
    if (choosing) chooseRef.current?.focus()
  }, [choosing])
  const edit = <K extends keyof WindowValues>(name: K, value: WindowValues[K]) => {
    setClaudeFields((f) => f.filter((x) => x !== name))
    setField(name, value)
  }
  const pickBracket = (value: number | null) => {
    edit('bracket', value)
    void saveNow(['bracket'])
  }

  const warning = bracketWarning(draft.bracket, data?.implied ?? null)
  const requestClose = async (after: 'close' | 'history', chosen = false) => {
    if (closingRef.current) return
    if (rewrite !== null && !chosen) {
      setChoosing(after)
      return
    }
    closingRef.current = true
    try {
      // Everything typed is sent first. If it cannot be saved, the owner decides.
      const healthOk = settings?.flushHealth.current ? await settings.flushHealth.current() : true
      const ok = (loading ? true : await flush()) && healthOk
      if (!ok) {
        setUnsaved(after)
        return
      }
      onClose()
      if (after === 'history') onSeeHistory()
    } finally {
      closingRef.current = false
    }
  }
  const resolveAndClose = async (mine: boolean) => {
    const after = choosing
    if (rewrite === null || !after) return
    setChoosing(null)
    if (mine) keepMine('strategy', rewrite)
    else {
      takeIncoming('strategy', rewrite)
      setClaudeFields((f) => [...new Set([...f, 'strategy' as const])])
    }
    setRewrite(null)
    await requestClose(after, true)
  }
  const moveBracket = (from: number, delta: number) => {
    const next = (from + delta + BRACKETS.length) % BRACKETS.length
    edit('bracket', BRACKETS[next].number)
    radioRefs.current[next]?.focus()
  }
  const tabbable = draft.bracket === null ? 0 : BRACKETS.findIndex((b) => b.number === draft.bracket)
  const lastChanged = (() => {
    if (!data?.updatedAt) return null
    const d = shortDateText(data.updatedAt)
    if (!d) return null
    const by = data.updatedBy === 'claude' ? ' by Claude' : data.updatedBy === 'owner' ? ' by you' : ''
    return `Last changed${by} · ${d}`
  })()
  const summaryCount = draft.summary.length
  const titleId = `${uid}-title`
  const descId = `${uid}-desc`
  const updated = (name: keyof WindowValues) => claudeFields.includes(name) && UPDATED_BY_CLAUDE
  return (
    <Dialog
      open={open}
      disablePointerDismissal
      onOpenChange={(next) => {
        if (!next) void requestClose('close')
      }}
    >
      <DialogContent
        showCloseButton={false}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        initialFocus={() => (settings && showHealth ? true : radioRefs.current[tabbable] ?? true)}
        finalFocus={finalFocusRef ?? true}
        className="max-h-[92vh] gap-3 overflow-y-auto p-4 sm:max-w-[520px] max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none"
        data-testid="strategy-window"
        data-live-refresh="allow"
        aria-busy={loading || undefined}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <DialogTitle id={titleId} className="text-[length:var(--fs-lg)] font-semibold leading-tight">{settings ? 'Deck settings' : 'Strategy'}</DialogTitle>
            <DialogDescription id={descId} className="mt-0.5 text-[length:var(--fs-sm)] text-muted-foreground">
              {settings ? deckName : `${deckName}. Claude reads this when it advises you.`}
            </DialogDescription>
          </div>
          <button type="button" aria-label="Close" onClick={() => void requestClose('close')} className={cn(BTN, OUTLINE, 'shrink-0 px-0', FOCUS_RING)}>
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        {settings && (
          <div role="tablist" aria-label="Deck settings" className="flex gap-1 border-b border-border" data-testid="settings-tabs">
            {([['strategy', 'Strategy'], ['health', 'Deck health']] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`${uid}-tab-${id}`}
                aria-selected={settings.tab === id}
                aria-controls={`${uid}-panel-${id}`}
                tabIndex={settings.tab === id ? 0 : -1}
                onClick={() => settings.onTabChange(id)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault()
                    const other = id === 'strategy' ? 'health' : 'strategy'
                    settings.onTabChange(other)
                    requestAnimationFrame(() => document.getElementById(`${uid}-tab-${other}`)?.focus())
                  }
                }}
                className={cn(
                  'inline-flex min-h-11 items-center border-b-2 px-3 text-[length:var(--fs-sm)] font-medium sm:min-h-8',
                  settings.tab === id ? 'border-[var(--accent-primary)] text-foreground' : 'border-transparent text-muted-foreground',
                  FOCUS_RING,
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {settings && (
          <div role="tabpanel" id={`${uid}-panel-health`} aria-labelledby={`${uid}-tab-health`} hidden={!showHealth} className="space-y-4">
            {settings.health}
          </div>
        )}
        {status === 'error' && error && (
          <div role="alert" className="flex gap-2 rounded-md border-[0.5px] border-red-400 p-2.5 text-[length:var(--fs-sm)] text-red-300">
            <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {notSaved.includes('summary') && (
          <div role="status" className="flex gap-2 rounded-md border-[0.5px] border-amber-400 p-2.5 text-[length:var(--fs-sm)] text-amber-300">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>Your other changes were saved. The one-line summary was not: Oracle can&apos;t store it yet. It stays in this window until the stored-data update.</span>
          </div>
        )}
        {!online && (
          <div className="flex gap-2 rounded-md border-[0.5px] border-amber-400 p-2.5 text-[length:var(--fs-sm)] text-amber-300">
            <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>You&apos;re offline. You can keep typing. Your changes will save when you&apos;re back online. Your text stays in this window.</span>
          </div>
        )}
        {!showHealth && settings?.build}
        {showHealth ? null : loading ? (
          <div className="space-y-3" data-testid="strategy-window-loading">
            <p className="text-[length:var(--fs-sm)] text-muted-foreground">Loading strategy…</p>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-8 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
            ))}
          </div>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className={cn(LABEL, 'mb-1.5')}>Target bracket</legend>
              <div role="radiogroup" aria-label="Target bracket" className="grid grid-cols-5 gap-2">
                {BRACKETS.map((b, i) => {
                  const selected = draft.bracket === b.number
                  return (
                    <button
                      key={b.number}
                      ref={(el) => {
                        radioRefs.current[i] = el
                      }}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={i === tabbable ? 0 : -1}
                      onClick={() => pickBracket(b.number)}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                          e.preventDefault()
                          moveBracket(i, 1)
                        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                          e.preventDefault()
                          moveBracket(i, -1)
                        }
                      }}
                      className={cn(
                        'relative flex min-h-14 flex-col items-center justify-center rounded-md border px-1 py-1 sm:min-h-11',
                        selected ? 'border-2 border-[var(--accent-primary)] bg-[rgba(113,56,204,0.15)]' : 'border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)]',
                        FOCUS_RING,
                      )}
                    >
                      {selected && <Check className="absolute top-0.5 right-0.5 size-3.5" aria-hidden="true" />}
                      <span className="text-[length:var(--fs-lg)] leading-none font-semibold">{b.number}</span>
                      <span className="mt-0.5 text-[10px] leading-tight">{b.name}</span>
                    </button>
                  )
                })}
              </div>
              {draft.bracket !== null && (
                <p className="text-[length:var(--fs-xs)] text-muted-foreground" data-testid="bracket-rules">
                  {BRACKETS.find((b) => b.number === draft.bracket)?.rules}
                </p>
              )}
              {data?.bracketNeedsReview && data.bracket !== null && (
                <div className="flex gap-2 rounded-md border-[0.5px] border-amber-400 p-2.5 text-[length:var(--fs-sm)] text-amber-300" data-testid="bracket-review-note">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p>{bracketReviewNote(data.bracket)} Pick a bracket below (even the same one) to confirm it.</p>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <p className="text-[length:var(--fs-xs)] text-muted-foreground">The bracket you are aiming for.</p>
                <button type="button" onClick={() => pickBracket(null)} className={cn(BTN, 'px-2 text-[length:var(--fs-xs)] underline', FOCUS_RING)}>
                  Clear target
                </button>
              </div>
              {updated('bracket')}
              {!online && <p className="text-[length:var(--fs-xs)] text-muted-foreground">The card check can&apos;t update while you&apos;re offline.</p>}
            </fieldset>
            <div role="status" aria-live="polite" data-testid="bracket-warning-region">
              {warning && (
                <div className="flex gap-2 rounded-md border-[0.5px] border-amber-400 p-2.5 text-[length:var(--fs-sm)] text-amber-300">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p>{warning.text}</p>
                    <p className="mt-1 text-[length:var(--fs-xs)] text-muted-foreground">Based on: {warning.basedOn}.</p>
                  </div>
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`${uid}-summary`} className={LABEL}>One-line summary</label>
              <input
                id={`${uid}-summary`}
                type="text"
                value={draft.summary}
                maxLength={SUMMARY_MAX}
                onChange={(e) => edit('summary', e.target.value.replace(/[\r\n]+/g, ' '))}
                onBlur={() => void saveNow()}
                aria-describedby={`${uid}-summary-help`}
                className={cn(FIELD, 'min-h-11 sm:min-h-8', FOCUS_RING)}
              />
              <div id={`${uid}-summary-help`} className="flex justify-between gap-2 text-[length:var(--fs-xs)] text-muted-foreground">
                <span>Shown on the deck page.</span>
                <span data-testid="summary-counter">{summaryCount >= SUMMARY_MAX ? `${SUMMARY_MAX} / ${SUMMARY_MAX} · limit reached` : `${summaryCount} / ${SUMMARY_MAX}`}</span>
              </div>
              {updated('summary')}
              {data && !data.canStoreNewFields && (
                <p className="text-[length:var(--fs-xs)] text-amber-300" data-testid="summary-not-yet">
                  The summary can&apos;t be saved yet. Oracle&apos;s stored data needs an update first. Everything else in this window saves normally.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`${uid}-strategy`} className={LABEL}>Strategy</label>
              <textarea
                id={`${uid}-strategy`}
                value={draft.strategy}
                maxLength={STRATEGY_MAX}
                rows={6}
                onChange={(e) => edit('strategy', e.target.value)}
                onBlur={() => void saveNow()}
                placeholder="How the deck wins, what your commander does for it, and any cards Claude should never suggest cutting. Plain sentences are fine."
                className={cn(FIELD, 'min-h-28 resize-y', FOCUS_RING)}
              />
              {draft.strategy.length >= STRATEGY_MAX - 500 && (
                <p className="text-right text-[length:var(--fs-xs)] text-muted-foreground">{draft.strategy.length} / {STRATEGY_MAX}</p>
              )}
              {updated('strategy')}
              {rewrite !== null && (
                <div role="status" data-testid="strategy-claude-rewrote" className="space-y-2 rounded-md border-[0.5px] border-amber-400 p-2.5 text-[length:var(--fs-sm)]">
                  <p className="flex items-center gap-2 font-medium text-amber-300">
                    <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
                    Claude rewrote this
                  </p>
                  <p className="text-muted-foreground">Claude replaced the Strategy while you were typing. Your typing is still above. Neither version is lost until you choose.</p>
                  <p className="max-h-32 overflow-y-auto rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.04)] p-2 whitespace-pre-wrap" data-testid="claude-version" tabIndex={0}>
                    {rewrite || 'Claude cleared the Strategy.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        takeIncoming('strategy', rewrite)
                        setRewrite(null)
                        setClaudeFields((f) => [...new Set([...f, 'strategy' as const])])
                      }}
                      className={cn(BTN, OUTLINE, FOCUS_RING)}
                    >
                      Use Claude&apos;s
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        keepMine('strategy', rewrite)
                        setRewrite(null)
                      }}
                      className={cn(BTN, OUTLINE, FOCUS_RING)}
                    >
                      Keep mine
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`${uid}-playgroup`} className={LABEL}>Playgroup (optional)</label>
              <input
                id={`${uid}-playgroup`}
                type="text"
                value={draft.playgroup}
                maxLength={PLAYGROUP_MAX}
                onChange={(e) => edit('playgroup', e.target.value.replace(/[\r\n]+/g, ' '))}
                onBlur={() => void saveNow()}
                placeholder="Who you usually play against"
                className={cn(FIELD, 'min-h-11 sm:min-h-8', FOCUS_RING)}
              />
              {updated('playgroup')}
            </div>
          </>
        )}
        {choosing && rewrite !== null && (
          <div role="alertdialog" aria-label="Which Strategy do you want to keep?" data-live-refresh="allow" className="space-y-2 rounded-md border-[0.5px] border-amber-400 p-2.5" data-testid="strategy-choose-on-close">
            <p className="text-[length:var(--fs-sm)]">Claude rewrote the Strategy while you were typing. Choose which version to keep. Claude&apos;s version stays in History if you keep yours.</p>
            <div className="flex flex-wrap gap-2">
              <button ref={chooseRef} type="button" onClick={() => setChoosing(null)} className={cn(BTN, OUTLINE, FOCUS_RING)}>
                Keep editing
              </button>
              <button type="button" onClick={() => void resolveAndClose(false)} className={cn(BTN, OUTLINE, FOCUS_RING)}>
                Use Claude&apos;s
              </button>
              <button type="button" onClick={() => void resolveAndClose(true)} className={cn(BTN, OUTLINE, FOCUS_RING)}>
                Keep mine
              </button>
            </div>
          </div>
        )}
        {unsaved && (
          <div role="alertdialog" aria-label="This didn't save." data-live-refresh="allow" className="flex flex-wrap items-center gap-2 rounded-md border-[0.5px] border-amber-400 p-2.5">
            <p className="mr-auto text-[length:var(--fs-sm)]">This didn&apos;t save. Closing now loses what you typed since the last save.</p>
            <button ref={keepEditingRef} type="button" onClick={() => setUnsaved(null)} className={cn(BTN, OUTLINE, FOCUS_RING)}>
              Keep editing
            </button>
            <button
              type="button"
              onClick={() => {
                const after = unsaved
                setUnsaved(null)
                discard()
                onClose()
                if (after === 'history') onSeeHistory()
              }}
              className={cn(BTN, 'border border-red-400 text-red-300', FOCUS_RING)}
            >
              Close anyway
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <p className="text-[length:var(--fs-xs)] text-muted-foreground" data-testid="strategy-footer" hidden={showHealth}>
            {lastChanged ? (
              <>
                {lastChanged} ·{' '}
                <button type="button" onClick={() => void requestClose('history')} className={cn('inline-flex min-h-11 items-center underline', FOCUS_RING)}>
                  See in History
                </button>
              </>
            ) : (
              NOT_SAVED_YET
            )}
          </p>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            {!loading && !showHealth && <SaveStatus status={status} lastSavedAt={lastSavedAt} onRetry={() => void saveNow()} />}
            <button type="button" onClick={() => void requestClose('close')} className={cn(BTN, OUTLINE, FOCUS_RING)}>
              Close
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
