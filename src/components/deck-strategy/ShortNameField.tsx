'use client'
// Deck settings: the deck's short name, used in the Wishlist rail and rows. Saves when the field is left or Enter is pressed.
import { useEffect, useId, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { SHORT_NAME_MAX } from '@/lib/deck-short-name'

export function ShortNameField({ deckId }: { deckId: number }) {
  const id = useId()
  const qc = useQueryClient()
  const { data } = useQuery<{ short_name: string | null; fallback: string }>({
    queryKey: ['deck-short-name', deckId],
    queryFn: () => fetch(`/api/decks/${deckId}/short-name`).then((r) => r.json()),
    staleTime: 60_000,
  })
  const [value, setValue] = useState('')
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle')
  useEffect(() => { if (data) setValue(data.short_name ?? '') }, [data])

  const save = async () => {
    if (!data || value.trim() === (data.short_name ?? '')) return
    const res = await fetch(`/api/decks/${deckId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ short_name: value }) })
    if (!res.ok) { setStatus('error'); return }
    setStatus('saved')
    qc.invalidateQueries({ queryKey: ['deck-short-name', deckId] })
    qc.invalidateQueries({ queryKey: ['wishlist'] })
    qc.invalidateQueries({ queryKey: ['wishlist-short'] })
  }

  return (
    <div className="mb-4">
      <label htmlFor={id} className="block text-[10px] font-medium uppercase tracking-wide text-[rgba(255,255,255,0.4)]">Short name</label>
      <input
        id={id}
        value={value}
        maxLength={SHORT_NAME_MAX}
        placeholder={data?.fallback ?? ''}
        onChange={(e) => { setValue(e.target.value); setStatus('idle') }}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save() } }}
        className="mt-1 h-11 w-full rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] px-2.5 text-[length:var(--fs-sm)] sm:h-8"
      />
      <p className="mt-1 text-[length:var(--fs-xs)] text-[rgba(255,255,255,0.5)]" role="status">
        {status === 'error' ? "Couldn't save the short name. Try again." : status === 'saved' ? 'Saved.' : 'Shown in the Wishlist. Leave empty to use the default.'}
      </p>
    </div>
  )
}
