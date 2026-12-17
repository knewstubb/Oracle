'use client'

import { useQuery } from '@tanstack/react-query'
import { storageOverviewQueryOptions } from '@/lib/screen-queries'

export function useStorageOverview() {
  return useQuery(storageOverviewQueryOptions())
}
