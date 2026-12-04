import { redirect } from 'next/navigation'

/** Binders now live on the Collection page. */
export default function StoragePage() {
  redirect('/collection')
}
