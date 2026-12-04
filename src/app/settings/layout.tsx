'use client'

import { usePathname } from 'next/navigation'
import { PageRail, PageShell } from '@/components/layout/PageRail'

const ITEMS = [
  { key: '/settings', label: 'General', href: '/settings' },
  { key: '/settings/claude-connector', label: 'Claude connector', href: '/settings/claude-connector' },
  { key: '/settings/components', label: 'Component library', href: '/settings/components' },
]

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/settings'
  const active = ITEMS.find((i) => i.key !== '/settings' && pathname.startsWith(i.key))?.key ?? '/settings'
  return (
    <PageShell
      rail={<PageRail title="Settings" ariaLabel="Settings sections" groups={[{ items: ITEMS }]} activeKey={active} />}
    >
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </PageShell>
  )
}
