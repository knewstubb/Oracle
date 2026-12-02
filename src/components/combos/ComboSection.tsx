'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
export interface ComboSectionItem {
  key: string
  render: () => ReactNode
}
export interface ComboSectionProps {
  testId: string
  title: string
  subline: string
  emptyLine: string
  /** Real total (can be higher than the items when the saved list was cut). */
  count: number
  items: ComboSectionItem[]
  limit?: number
}
export function ComboSection({ testId, title, subline, emptyLine, count, items, limit = 10 }: ComboSectionProps) {
  const [shown, setShown] = useState(limit)
  const list = useRef<HTMLDivElement>(null)
  const focusAt = useRef<number | null>(null)
  const visible = items.slice(0, shown)
  const more = items.length - visible.length
  useEffect(() => {
    if (focusAt.current !== null) {
      list.current?.querySelectorAll<HTMLElement>('h4')[focusAt.current]?.focus()
      focusAt.current = null
    }
  }, [shown])
  return (
    <section className="mt-5" aria-labelledby={`${testId}-h`} data-testid={testId}>
      <div className="flex items-baseline gap-2">
        <h3 id={`${testId}-h`} className="text-[length:var(--fs-md)] font-semibold">{title}</h3>
        <span className="text-[length:var(--fs-sm)] text-muted-foreground" data-testid={`${testId}-count`}>{count}</span>
      </div>
      <p className="mb-2 text-[length:var(--fs-sm)] text-muted-foreground">{subline}</p>
      {items.length === 0 ? (
        <p className="text-[length:var(--fs-sm)] text-muted-foreground">{emptyLine}</p>
      ) : (
        <div ref={list}>
          {visible.map((it) => (
            <div key={it.key}>{it.render()}</div>
          ))}
        </div>
      )}
      {more > 0 && (
        <div className="my-2 flex justify-center">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => {
              focusAt.current = visible.length
              setShown((n) => n + items.length)
            }}
            data-testid={`${testId}-show-more`}
          >
            <span aria-hidden="true">Show {more} more</span>
            <span className="sr-only">{`Show ${more} more ${title} combos`}</span>
          </Button>
        </div>
      )}
    </section>
  )
}
