'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TooltipProvider } from '@/components/ui/tooltip'
import { PageHeaderProvider } from '@/contexts/PageHeaderContext'
import { NewDeckProvider } from '@/contexts/NewDeckContext'
import { useState } from 'react'
import { useRefreshOnTabReturn } from '@/hooks/useRefreshOnTabReturn'
import { PersistedCacheBridge } from '@/components/PersistedCacheBridge'
import { useReloadOnNewDeploy } from '@/hooks/useReloadOnNewDeploy'

function RefreshOnTabReturn() {
  useRefreshOnTabReturn()
  useReloadOnNewDeploy()
  return null
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 60 * 1000, // 5 min — consider data fresh
            gcTime: 60 * 60 * 1000, // 1 hour — keep in cache much longer
            retry: 1,
            refetchOnWindowFocus: false, // Don't refetch when tab becomes active
          },
        },
      })
  )

  return (
    <QueryClientProvider client={queryClient}>
      <RefreshOnTabReturn />
      <PersistedCacheBridge />
      <TooltipProvider>
        <PageHeaderProvider>
          <NewDeckProvider>{children}</NewDeckProvider>
        </PageHeaderProvider>
      </TooltipProvider>
    </QueryClientProvider>
  )
}
