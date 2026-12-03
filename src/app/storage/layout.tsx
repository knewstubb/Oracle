'use client'

import { useQuery } from '@tanstack/react-query'
import { BindersRail } from '@/components/storage/BindersRail'
import { buildRailItems, type SystemCounts } from '@/components/storage/binder-rail-items'
import { useStorageOverview } from '@/components/storage/useStorageOverview'

export default function StorageLayout({ children }: { children: React.ReactNode }) {
  const overview = useStorageOverview()
  const system = useQuery<SystemCounts>({
    queryKey: ['locations', 'system'],
    queryFn: async () => {
      const res = await fetch('/api/locations/system')
      if (!res.ok) throw new Error('Failed to load system places')
      return res.json()
    },
    staleTime: 30 * 1000,
  })
  const items = buildRailItems(overview.data, system.data)

  return (
    <div className="flex h-full flex-col bg-[var(--bg-canvas)] md:flex-row">
      <BindersRail system={items.system} custom={items.custom} isLoading={overview.isLoading} />
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  )
}
