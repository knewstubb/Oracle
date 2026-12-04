import { redirect } from 'next/navigation'
import { collectionHrefForStoragePath } from '@/components/storage/binder-rail-items'

/** Old binder address: open that binder on the Collection page. */
export default async function StorageDetailPage({ params }: { params: Promise<{ locationId: string }> }) {
  const { locationId } = await params
  redirect(collectionHrefForStoragePath(locationId))
}
