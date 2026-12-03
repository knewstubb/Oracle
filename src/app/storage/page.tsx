'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { usePageHeader } from '@/contexts/PageHeaderContext'
import { Skeleton } from '@/components/ui/skeleton'
import { defaultBinderHref } from '@/components/storage/binder-rail-items'
import { useStorageOverview } from '@/components/storage/useStorageOverview'

/** /storage opens on the default Unsorted binder. */
export default function StoragePage() {
  const router = useRouter()
  const { data, isError, refetch } = useStorageOverview()
  usePageHeader({ title: 'Binders', subtitle: 'Your card binders' })

  useEffect(() => {
    if (data) router.replace(defaultBinderHref(data))
  }, [data, router])

  if (isError) {
    return (
      <div role="alert" className="m-4 rounded-lg border border-[var(--border-default)] p-4 text-[length:var(--fs-sm)]">
        Couldn&apos;t load your binders.{' '}
        <button type="button" onClick={() => void refetch()} className="min-h-11 underline">Try again</button>
      </div>
    )
  }
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-9 w-full rounded-lg" />)}
    </div>
  )
}
