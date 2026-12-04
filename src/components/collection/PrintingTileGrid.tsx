'use client'

/**
 * Card-image grid for one binder (or No location / In your hand / Missing). Uses the same rows as the list,
 * so filters, search, sort and Roll up behave exactly as they do in the list.
 */
import type { ReactNode } from 'react'
import { LoadMoreSentinel } from '@/components/LoadMoreSentinel'
import type { PrintingRowResponse } from '@/lib/collection-printing-utils'
import { printingRowKey } from './PrintingListView'

function imageUrl(id: string): string {
  return `https://cards.scryfall.io/large/front/${id.charAt(0)}/${id.charAt(1)}/${id}.jpg`
}

export function PrintingTileGrid({
  rows,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  renderRowActions,
}: {
  rows: PrintingRowResponse[]
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => unknown
  renderRowActions?: (row: PrintingRowResponse) => ReactNode
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4" data-testid="binder-grid">
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {rows.map((row) => (
          <div
            key={printingRowKey(row)}
            className="group/tile relative aspect-[5/7] overflow-hidden rounded-lg"
            style={{
              border: row.isProxy ? '2px dashed var(--accent-primary)' : '1px solid var(--border-default)',
              boxShadow: row.isProxy ? '0 0 12px rgba(113,56,204,0.6), 0 0 4px rgba(113,56,204,0.3)' : undefined,
            }}
          >
            {row.scryfallPrintingId ? (
              <img src={imageUrl(row.scryfallPrintingId)} alt={row.cardName} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-muted p-2 text-center text-[length:var(--fs-sm)] text-muted-foreground" role="img" aria-label={row.cardName}>
                {row.cardName}
              </div>
            )}
            {row.quantity > 1 && (
              <span className="absolute left-1.5 top-1.5 rounded bg-black/75 px-1.5 text-[length:var(--fs-xs)] font-medium tabular-nums text-white">
                ×{row.quantity}
              </span>
            )}
            <div
              className="absolute inset-0 flex flex-col items-center justify-center opacity-0 transition-opacity group-hover/tile:opacity-100 focus-within:opacity-100"
              style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}
            >
              <span className="px-2 text-center text-[length:var(--fs-sm)] font-medium text-white">{row.cardName}</span>
              <span className="mt-1 text-[length:var(--fs-xs)] text-white/70">
                {row.setName}
                {row.isFoil ? ' · Foil' : ''}
              </span>
              {renderRowActions && <div className="absolute right-1 top-1 rounded bg-black/60">{renderRowActions(row)}</div>}
            </div>
          </div>
        ))}
      </div>
      {onLoadMore && <LoadMoreSentinel hasMore={hasMore} loading={loadingMore} onLoadMore={() => void onLoadMore()} />}
    </div>
  )
}
