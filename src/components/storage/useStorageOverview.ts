'use client'

import { useQuery } from '@tanstack/react-query'
import type { StorageOverview } from './binder-rail-items'

export function useStorageOverview() {
  return useQuery<StorageOverview>({
    queryKey: ['storage', 'overview'],
    queryFn: async () => {
      const res = await fetch('/api/storage/overview')
      if (!res.ok) throw new Error('Failed to load binders')
      return res.json()
    },
    staleTime: 60 * 1000,
  })
}
