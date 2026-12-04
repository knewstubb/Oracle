'use client'

import { useState } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'

/** Exports the open collection view: the whole collection, or just the selected binder (location = the printings-style binder filter). */
export function CollectionExportButton({ location = null, label = null }: { location?: string | null; label?: string | null }) {
  const [isExporting, setIsExporting] = useState(false)

  async function handleExport() {
    setIsExporting(true)
    try {
      const res = await fetch(`/api/collection/export${location ? `?location=${encodeURIComponent(location)}${label ? `&label=${encodeURIComponent(label)}` : ''}` : ''}`)
      if (!res.ok) {
        toast.error('Export failed')
        return
      }

      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const filename = res.headers.get('Content-Disposition')?.match(/filename="(.+)"/)?.[1]
        ?? `oracle-collection-${new Date().toISOString().split('T')[0]}.csv`

      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)

      toast.success(label ? `${label} exported` : 'Collection exported')
    } catch {
      toast.error('Export failed')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      aria-label={label ? `Export ${label}` : 'Export collection'}
      onClick={handleExport}
      disabled={isExporting}
      className="text-[length:var(--fs-md)]"
    >
      <Download className="size-4" aria-hidden="true" />
      <span className="hidden sm:inline">{isExporting ? 'Exporting...' : 'Export'}</span>
    </Button>
  )
}
