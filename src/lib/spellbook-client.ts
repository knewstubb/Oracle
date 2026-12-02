/**
 * Commander Spellbook client: one whole-deck `find-my-combos` request per check.
 *
 * Politeness (audit section 5, contract combos-tab.md section 2): a few sparse unauthenticated requests per
 * user action, never the whole dataset, a User-Agent that names the service, one request at a time per process,
 * a 429 pause at most once, and a hard stop at 20 seconds for the whole check.
 * The 60 s same-deck cooldown lives in the check logic (slice 1b); its constant is exported here.
 */
import pkg from '../../package.json'

export const SPELLBOOK_BASE_URL = 'https://backend.commanderspellbook.com'
export const SPELLBOOK_MAIN_CARDS_MAX = 600
export const SPELLBOOK_COMMANDERS_MAX = 12
export const SPELLBOOK_TIMEOUT_MS = 20_000
export const SPELLBOOK_MAX_PAGES = 5
/** A 429 asking us to wait longer than this fails with SOURCE_BUSY instead of waiting. */
export const SPELLBOOK_MAX_RETRY_AFTER_S = 10
export const SAME_DECK_COOLDOWN_MS = 60_000

export type SpellbookErrorCode = 'DECK_TOO_LARGE' | 'SOURCE_BUSY' | 'SOURCE_UNAVAILABLE'

export class SpellbookError extends Error {
  constructor(public readonly code: SpellbookErrorCode, message: string) {
    super(message)
    this.name = 'SpellbookError'
  }
}

export interface SpellbookCard {
  id?: number
  name: string
  oracleId: string
  faces?: number
}
export interface SpellbookVariant {
  id: string
  popularity?: number | null
  bracketTag?: string | null
  identity?: string
  description?: string
  uses: { card: SpellbookCard; quantity?: number; usedFace?: number | null }[]
  produces: { feature: { id?: number; name: string }; quantity?: number }[]
}
/** The lists we use from the answer. The other lists (needs another colour, change commander) are not read. */
export interface SpellbookAnswer {
  included: SpellbookVariant[]
  almostIncluded: SpellbookVariant[]
}
export interface SpellbookDeckInput {
  /** Main-list cards by name (Spellbook takes names). Maybeboard cards are never passed in (D-005). */
  main: { name: string; quantity?: number }[]
  commanders: { name: string }[]
}
export interface SpellbookOptions {
  fetch?: typeof fetch
  /** Wait function for the 429 pause. Must reject when `signal` aborts. */
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>
  timeoutMs?: number
  /** Defaults to env OUTBOUND_CONTACT. Left out of the User-Agent when empty. */
  contact?: string
}

export function buildUserAgent(contact: string | undefined = process.env.OUTBOUND_CONTACT): string {
  const c = contact?.trim()
  const parts = ['personal MTG deck manager']
  if (c) parts.push(c)
  return `TheOracle/${pkg.version} (${parts.join('; ')})`
}

const defaultSleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new Error('aborted'))
    const t = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(t)
      reject(new Error('aborted'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })

// One request at a time per process: callers queue behind this chain.
let tail: Promise<unknown> = Promise.resolve()
function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(job, job)
  tail = run.catch(() => undefined)
  return run
}

function parseRetryAfter(res: Response): number | null {
  const raw = res.headers.get('retry-after')
  if (raw === null) return null
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? n : null
}

function isVariantList(v: unknown): v is SpellbookVariant[] {
  return Array.isArray(v) && v.every((x) => x && typeof x === 'object' && Array.isArray((x as SpellbookVariant).uses) && Array.isArray((x as SpellbookVariant).produces))
}

/**
 * Ask Spellbook about one deck. Throws SpellbookError. Never returns a partial answer:
 * a timeout, a bad answer or paging that does not end within 5 pages is SOURCE_UNAVAILABLE.
 */
export function findMyCombos(deck: SpellbookDeckInput, options: SpellbookOptions = {}): Promise<SpellbookAnswer> {
  if (deck.main.length > SPELLBOOK_MAIN_CARDS_MAX || deck.commanders.length > SPELLBOOK_COMMANDERS_MAX) {
    return Promise.reject(
      new SpellbookError('DECK_TOO_LARGE', `Spellbook accepts at most ${SPELLBOOK_MAIN_CARDS_MAX} cards and ${SPELLBOOK_COMMANDERS_MAX} commanders in one check`),
    )
  }
  return exclusive(() => run(deck, options))
}

async function run(deck: SpellbookDeckInput, options: SpellbookOptions): Promise<SpellbookAnswer> {
  const doFetch = options.fetch ?? fetch
  const sleep = options.sleep ?? defaultSleep
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? SPELLBOOK_TIMEOUT_MS)
  const body = JSON.stringify({
    main: deck.main.map((c) => ({ card: c.name, quantity: c.quantity ?? 1 })),
    commanders: deck.commanders.map((c) => ({ card: c.name, quantity: 1 })),
  })
  const headers = {
    'User-Agent': buildUserAgent(options.contact),
    Accept: 'application/json',
    'Content-Type': 'application/json',
  }
  const unavailable = (why: string) => new SpellbookError('SOURCE_UNAVAILABLE', `Commander Spellbook ${why}`)
  const answer: SpellbookAnswer = { included: [], almostIncluded: [] }
  let url: string | null = `${SPELLBOOK_BASE_URL}/find-my-combos`
  let waited429 = false
  let pages = 0
  try {
    while (url) {
      if (pages >= SPELLBOOK_MAX_PAGES) throw unavailable('answer has more pages than we follow')
      let res: Response
      try {
        res = await doFetch(url, { method: 'POST', headers, body, signal: controller.signal })
      } catch {
        throw unavailable(controller.signal.aborted ? 'did not answer in 20 seconds' : 'could not be reached')
      }
      if (res.status === 429) {
        const wait = parseRetryAfter(res)
        if (waited429 || wait === null || wait > SPELLBOOK_MAX_RETRY_AFTER_S) {
          throw new SpellbookError('SOURCE_BUSY', 'Commander Spellbook is busy')
        }
        waited429 = true
        try {
          await sleep(wait * 1000, controller.signal)
        } catch {
          throw unavailable('did not answer in 20 seconds')
        }
        continue
      }
      if (!res.ok) throw unavailable(`answered ${res.status}`)
      let json: unknown
      try {
        json = await res.json()
      } catch {
        throw unavailable(controller.signal.aborted ? 'did not answer in 20 seconds' : 'sent an answer we could not read')
      }
      const page = json as { next?: string | null; results?: { included?: unknown; almostIncluded?: unknown } }
      const r = page?.results
      if (!r || !isVariantList(r.included) || !isVariantList(r.almostIncluded)) throw unavailable('sent an unexpected answer')
      answer.included.push(...r.included)
      answer.almostIncluded.push(...r.almostIncluded)
      pages++
      const next = page.next ?? null
      if (next !== null && (typeof next !== 'string' || !next.startsWith(`${SPELLBOOK_BASE_URL}/`))) {
        throw unavailable('sent an unexpected next page')
      }
      url = next
    }
    return answer
  } finally {
    clearTimeout(timer)
  }
}
