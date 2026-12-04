import { redirect } from 'next/navigation'
import { binderHref } from '@/components/storage/binder-rail-items'

export default function Page() {
  redirect(binderHref('missing'))
}
