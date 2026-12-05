'use client'

/**
 * Phone-only row that slides left to reveal actions. The same actions must also exist in the row's sheet,
 * so nothing depends on discovering the gesture.
 */
import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'

export interface SwipeAction {
  label: string
  onAction: () => void
  tone?: 'primary' | 'danger' | 'neutral'
}

const ACTION_WIDTH = 76

export function SwipeRow({ actions, children, onTap, className }: {
  actions: SwipeAction[]
  children: React.ReactNode
  /** Tap on the row (not after a swipe). */
  onTap?: () => void
  className?: string
}) {
  const width = actions.length * ACTION_WIDTH
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ x: number; y: number; from: number; locked: boolean | null } | null>(null)
  const moved = useRef(false)

  const onPointerDown = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY, from: offset, locked: null }
    moved.current = false
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current
    if (!s) return
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    if (s.locked === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) s.locked = Math.abs(dx) > Math.abs(dy)
    if (!s.locked) return
    moved.current = true
    setDragging(true)
    setOffset(Math.max(-width, Math.min(0, s.from + dx)))
  }
  const end = () => {
    const s = start.current
    start.current = null
    if (!s?.locked) return
    setDragging(false)
    setOffset((o) => (o < -width / 2 ? -width : 0))
  }

  return (
    <div className={cn('relative overflow-hidden', className)} data-testid="swipe-row">
      <div className="absolute inset-y-0 right-0 flex" style={{ width }} aria-hidden={offset === 0}>
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            tabIndex={offset === 0 ? -1 : 0}
            onClick={() => { a.onAction(); setOffset(0) }}
            className={cn(
              'min-h-11 flex-1 text-[length:var(--fs-sm)] font-medium text-white',
              a.tone === 'danger' ? 'bg-destructive' : a.tone === 'neutral' ? 'bg-muted-foreground/60' : 'bg-primary'
            )}
          >
            {a.label}
          </button>
        ))}
      </div>
      <div
        className="relative bg-[var(--bg-canvas)]"
        style={{ transform: `translateX(${offset}px)`, transition: dragging ? 'none' : 'transform 150ms', touchAction: 'pan-y' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={end}
        onPointerCancel={end}
        onClickCapture={(e) => {
          if (moved.current) { e.stopPropagation(); e.preventDefault(); moved.current = false; return }
          if (offset !== 0) { e.stopPropagation(); setOffset(0); return }
          onTap?.()
        }}
      >
        {children}
      </div>
    </div>
  )
}
