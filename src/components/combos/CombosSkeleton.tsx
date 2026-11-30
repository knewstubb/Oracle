import { Skeleton } from '@/components/ui/skeleton'
export function CombosSkeleton() {
  return (
    <div className="space-y-2" data-testid="combos-skeleton" aria-hidden="true">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="rounded-lg border border-border p-3">
          <Skeleton className="mb-3 h-4 w-1/2" />
          <Skeleton className="mb-2 h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ))}
    </div>
  )
}
