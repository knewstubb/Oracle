import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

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

describe('phone top bar', () => {
  it('is gone: no header strip, only a safe-area spacer for notched phones', () => {
    mockPath = '/decks'
    const { container } = render(<AppNav />)
    expect(container.querySelector('header')).toBeNull()
    expect(screen.getByTestId('phone-safe-top').className).toContain('pt-[env(safe-area-inset-top)]')
  })

  it('search is reachable from the More sheet', async () => {
    mockPath = '/decks'
    const user = userEvent.setup()
    const opened = vi.fn()
    window.addEventListener('open-search', opened)
    render(<AppTabBar />)
    await user.click(screen.getByLabelText('More'))
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(opened).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog', { name: 'More navigation' })).toBeNull()
    window.removeEventListener('open-search', opened)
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
