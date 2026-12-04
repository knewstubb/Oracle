import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

let mockPath = '/'
vi.mock('next/navigation', () => ({ usePathname: () => mockPath }))
vi.mock('@/app/actions/auth', () => ({ logout: vi.fn() }))
vi.mock('@/components/CardDataLastUpdate', () => ({ CardDataLastUpdate: () => null }))

import { AppNav, AppTabBar, isNavItemActive } from './AppNav'

describe('isNavItemActive', () => {
  it('treats deck pages as Decks but New Deck as its own item', () => {
    expect(isNavItemActive('/decks/abc', '/')).toBe(true)
    expect(isNavItemActive('/decks/new', '/')).toBe(false)
    expect(isNavItemActive('/decks/new', '/decks/new')).toBe(true)
    expect(isNavItemActive('/collection/x', '/collection')).toBe(true)
    expect(isNavItemActive('/storage', '/')).toBe(false)
  })
})

describe('AppNav', () => {
  it('labels every destination and marks the active one', () => {
    mockPath = '/collection'
    render(<AppNav />)
    for (const name of ['Decks', 'Collection', 'Wishlist', 'Card Management', 'Picklist', 'Reconcile', 'New Deck', 'Search', 'Settings', 'Account and sign out']) {
      expect(screen.getAllByLabelText(name).length).toBeGreaterThan(0)
    }
    const current = screen.getAllByRole('link', { hidden: true }).filter((l) => l.getAttribute('aria-current') === 'page')
    expect(current.map((l) => l.getAttribute('aria-label'))).toEqual(['Collection'])
    // Binders live inside Collection now.
    expect(screen.queryAllByLabelText('Binders')).toHaveLength(0)
  })

  it('renders nothing on the login page', () => {
    mockPath = '/login'
    const { container } = render(<><AppNav /><AppTabBar /></>)
    expect(container.innerHTML).toBe('')
  })
})

describe('AppTabBar', () => {
  it('shows the phone bar with More', () => {
    mockPath = '/'
    render(<AppTabBar />)
    expect(screen.getByLabelText('More')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'New Deck', hidden: true })).toBeTruthy()
  })
})
