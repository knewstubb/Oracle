'use client'

import { useParams } from 'next/navigation'
import { BinderDetail } from '@/components/storage/BinderDetail'

export default function StorageDetailPage() {
  const raw = useParams().locationId as string
  return raw === 'unsorted' ? <BinderDetail kind="none" /> : <BinderDetail kind="location" locationId={Number(raw)} />
}
