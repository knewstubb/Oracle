'use client'
// Combos in the deck rail: how many combos the deck has, split by how many cards each combo needs.
// Reads the saved list only (never asks Commander Spellbook); the Combos page runs the check.
import { useQuery } from '@tanstack/react-query'
import { combosQueryOptions } from '@/components/CombosPanel'
import { comboSizeRows } from '@/lib/deck-view'
import { RailSection } from './RailSection'
import { RailViewLink } from './RailNavLinks'

const sizeLabel = (size: number) => (size >= 4 ? '4+ cards' : size === 1 ? '1 card' : `${size} cards`)

export function RailCombos({ deckId, active }: { deckId: number; active?: boolean }) {
  const { data, isPending, isError } = useQuery(combosQueryOptions(deckId))
  const rows = comboSizeRows(data?.inDeck?.items ?? [], data?.oneAway?.items ?? [])
  return (
    <RailSection
      id="rail-combos-h"
      title="Combos"
      testId="rail-combos"
      action={<RailViewLink deckId={deckId} view="combos" active={active} label="View combos">View</RailViewLink>}
    >
      {isPending ? (
        <p className="text-[11px] text-[var(--text-secondary)]">Loading combos…</p>
      ) : isError || !data ? (
        <p className="text-[11px] text-[var(--text-secondary)]">Couldn&apos;t load combos.</p>
      ) : data.status === 'none' ? (
        <p className="text-[11px] text-[var(--text-secondary)]">Not checked yet. Open Combos to check this deck.</p>
      ) : rows.length === 0 ? (
        <p className="text-[11px] text-[var(--text-secondary)]">No combos found.</p>
      ) : (
        <table className="w-full text-[11px] tabular-nums" data-testid="rail-combos-table">
          <thead>
            <tr className="text-[10px] text-[var(--text-secondary)]">
              <th scope="col" className="pb-1 text-left font-medium">Combo size</th>
              <th scope="col" className="pb-1 text-right font-medium">In deck</th>
              <th scope="col" className="pb-1 text-right font-medium">1 card away</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.size} className="border-t border-[var(--border-subtle)]">
                <th scope="row" className="py-1 text-left font-normal text-[var(--text-primary)]">{sizeLabel(r.size)}</th>
                <td className="py-1 text-right font-medium text-[var(--text-primary)]">{r.inDeck}</td>
                <td className="py-1 text-right text-[var(--text-secondary)]">{r.oneAway}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data?.savedListCut && <p className="text-[10px] text-[var(--text-secondary)]">Counts cover the 200 most played combos in each list.</p>}
    </RailSection>
  )
}
