import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BindersRail } from './BindersRail'
import { buildRailItems, collectionHrefForStoragePath, locationParamForKey, NO_LOCATION_LABEL } from './binder-rail-items'

vi.mock('next/navigation', () => ({ usePathname: () => '/collection', useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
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
      ['Unsorted', 120, '/collection?binder=10'],
      [NO_LOCATION_LABEL, 3, '/collection?binder=unsorted'],
      ['In your hand', 2, '/collection?binder=in-hand'],
      ['Missing', 1, '/collection?binder=missing'],
    ])
    expect(items.custom.map((i) => i.label)).toEqual(['Black Binder', 'Bulk Box'])
  })
})

describe('binder addresses', () => {
  it('turns a rail key into the list filter, ignoring anything that is not a place', () => {
    expect(locationParamForKey('unsorted')).toBe('none')
    expect(locationParamForKey('in-hand')).toBe('in_hand')
    expect(locationParamForKey('missing')).toBe('missing')
    expect(locationParamForKey('12')).toBe('12')
    expect(locationParamForKey('0')).toBeNull()
    expect(locationParamForKey('abc')).toBeNull()
    expect(locationParamForKey(null)).toBeNull()
  })

  it('sends old Binders addresses to the same binder on Collection', () => {
    expect(collectionHrefForStoragePath('12')).toBe('/collection?binder=12')
    expect(collectionHrefForStoragePath('unsorted')).toBe('/collection?binder=unsorted')
    expect(collectionHrefForStoragePath('nonsense')).toBe('/collection')
  })
})

describe('BindersRail', () => {
  it('starts loading a binder when it is hovered or focused, but not the open one', () => {
    const items = buildRailItems(overview, system)
    const onIntent = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BindersRail system={items.system} custom={items.custom} isLoading={false} activeKey="12" fullCount={1063} header={<h1>Collection</h1>} onIntent={onIntent} />
      </QueryClientProvider>,
    )
    const link = (name: RegExp) => screen.getAllByRole('link', { hidden: true }).find((l) => name.test(l.textContent ?? ''))!
    link(/Black Binder/).focus()
    expect(onIntent).toHaveBeenLastCalledWith('11')
    link(/Full collection/).focus()
    expect(onIntent).toHaveBeenLastCalledWith(null)
    onIntent.mockClear()
    link(/Bulk Box/).focus()
    expect(onIntent).not.toHaveBeenCalled()
  })

  function mount(activeKey: string | null) {
    const items = buildRailItems(overview, system)
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BindersRail system={items.system} custom={items.custom} isLoading={false} activeKey={activeKey} fullCount={1063} header={<h1>Collection</h1>} />
      </QueryClientProvider>,
    )
  }

  it('shows Full collection first, then system binders, then custom binders, marking the open one', () => {
    mount('10')
    const nav = screen.getByRole('navigation', { name: 'Collection and binders' })
    const full = within(nav).getByRole('link', { name: /Full collection/ })
    expect(full.getAttribute('href')).toBe('/collection')
    expect(full.getAttribute('aria-current')).toBeNull()
    expect(full.textContent).toContain('1,063')
    const binders = within(screen.getByTestId('rail-binders'))
    expect(binders.getByText('Binders')).toBeTruthy()
    expect(binders.getByRole('link', { name: /Unsorted/ }).getAttribute('aria-current')).toBe('page')
    expect(binders.getByRole('link', { name: /Bulk Box/ }).getAttribute('href')).toBe('/collection?binder=12')
    expect(binders.getByRole('button', { name: 'New binder' })).toBeTruthy()
    const links = binders.getAllByRole('link').map((l) => l.textContent ?? '')
    expect(links.findIndex((t) => t.includes('Missing'))).toBeLessThan(links.findIndex((t) => t.includes('Bulk Box')))
    expect(binders.getByRole('separator')).toBeTruthy()
  })

  it('marks Full collection when no binder is open', () => {
    mount(null)
    const nav = screen.getByRole('navigation', { name: 'Collection and binders' })
    expect(within(nav).getByRole('link', { name: /Full collection/ }).getAttribute('aria-current')).toBe('page')
  })
})
