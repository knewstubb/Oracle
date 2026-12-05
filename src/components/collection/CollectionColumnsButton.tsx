'use client'

import { Columns3 } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { BAR_CONTROL_CLASS } from '@/components/collection/CollectionToolbar'
import { columnsFor, defaultColumnIds, type ColumnId } from '@/lib/collection-columns'

/** Pick which columns the list shows (a checkbox per column, like Archidekt). Name and Row options stay on. */
export function CollectionColumnsButton({ selected, onChange, rollup = false }: { selected: readonly ColumnId[]; onChange: (ids: ColumnId[]) => void; rollup?: boolean }) {
  const available = columnsFor(rollup)
  const toggle = (id: ColumnId) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onChange(available.filter((c) => c.required || next.has(c.id)).map((c) => c.id))
  }

  return (
    <Popover>
      <PopoverTrigger className={BAR_CONTROL_CLASS} aria-label="Columns">
        <Columns3 className="size-3.5" aria-hidden="true" />
        Columns
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-[70vh] w-64 gap-2 overflow-y-auto p-3">
        <ul className="flex flex-col" aria-label="Columns to show">
          {available.map((c) => (
            <li key={c.id}>
              <label className="flex min-h-7 cursor-pointer items-center gap-2 text-[length:var(--fs-sm)]">
                <input
                  type="checkbox"
                  checked={selected.includes(c.id)}
                  disabled={c.required}
                  onChange={() => toggle(c.id)}
                  className="size-3.5 accent-[var(--accent-primary)]"
                />
                <span className="flex-1">{c.label}</span>
                {!c.hasData && <span className="text-[length:var(--fs-xs)] text-muted-foreground">no data yet</span>}
              </label>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => onChange(defaultColumnIds(rollup))}
          className="self-start rounded-md px-1 text-[length:var(--fs-xs)] text-[var(--accent-primary-text)] hover:underline"
        >
          Reset to default
        </button>
      </PopoverContent>
    </Popover>
  )
}
