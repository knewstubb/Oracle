import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BindersRail, activeRailKey } from './BindersRail'
import { buildRailItems, defaultBinderHref, NO_LOCATION_LABEL } from './binder-rail-items'

let pathname = '/storage/10'
vi.mock('next/navigation', () => ({ usePathname: () => pathname, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
afterEach(() => cleanup())

const overview = {
  locations: [
    { id: 11, name: 'Black Binder', color: '#000000', isDefault: false, cardCount: 40 },
    { id: 10, name: 'Unsorted', color: null, isDefault: true, cardCount: 120 },
    { id: 12, name: 'Bulk Box', color: '#22C55E', isDefault: false, cardCount: 900 },
  ],
  unsortedCount: 3,
}
const system = { inHand: { count: 2 }, missing: { count: 1 } }

describe('buildRailItems', () => {
  it('pins the default binder, No location, In your hand and Missing; the rest are custom', () => {
    const items = buildRailItems(overview, system)
    expect(items.system.map((i) => [i.label, i.count, i.href])).toEqual([
      ['Unsorted', 120, '/storage/10'],
      [NO_LOCATION_LABEL, 3, '/storage/unsorted'],
      ['In your hand', 2, '/storage/in-hand'],
      ['Missing', 1, '/storage/missing'],
    ])
    expect(items.custom.map((i) => i.label)).toEqual(['Black Binder', 'Bulk Box'])
  })

  it('opens on the default binder, or No location when there is none', () => {
    expect(defaultBinderHref(overview)).toBe('/storage/10')
    expect(defaultBinderHref({ locations: [], unsortedCount: 0 })).toBe('/storage/unsorted')
  })
})

describe('BindersRail', () => {
  function mount() {
    const items = buildRailItems(overview, system)
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BindersRail system={items.system} custom={items.custom} isLoading={false} />
      </QueryClientProvider>,
    )
  }

  it('shows system binders in the fixed section and custom binders below, marking the open one', () => {
    pathname = '/storage/10'
    mount()
    const fixed = within(screen.getByTestId('rail-system'))
    expect(fixed.getByRole('link', { name: /Unsorted/ }).getAttribute('aria-current')).toBe('page')
    expect(fixed.getByRole('link', { name: /No location/ })).toBeTruthy()
    expect(fixed.queryByRole('link', { name: /Bulk Box/ })).toBeNull()
    const custom = within(screen.getByTestId('rail-custom'))
    expect(custom.getByRole('link', { name: /Bulk Box/ }).getAttribute('href')).toBe('/storage/12')
    expect(custom.getByRole('button', { name: 'New binder' })).toBeTruthy()
  })

  it('reads the open binder from the address', () => {
    expect(activeRailKey('/storage/unsorted')).toBe('unsorted')
    expect(activeRailKey('/storage/12')).toBe('12')
    expect(activeRailKey('/storage')).toBeNull()
  })
})
