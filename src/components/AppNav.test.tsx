import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

let mockPath = '/'
vi.mock('next/navigation', () => ({ usePathname: () => mockPath }))
vi.mock('@/app/actions/auth', () => ({ logout: vi.fn() }))
vi.mock('@/components/CardDataLastUpdate', () => ({ CardDataLastUpdate: () => null }))
const openNewDeck = vi.fn()
vi.mock('@/contexts/NewDeckContext', () => ({ useNewDeck: () => ({ openNewDeck }) }))
const prefetchScreen = vi.fn()
vi.mock('@/hooks/useScreenPrefetch', () => ({ useScreenPrefetch: () => prefetchScreen }))

import { AppNav, AppTabBar, isNavItemActive } from './AppNav'

describe('isNavItemActive', () => {
  it('treats deck pages as Decks', () => {
    expect(isNavItemActive('/decks/abc', '/')).toBe(true)
    expect(isNavItemActive('/collection/x', '/collection')).toBe(true)
    expect(isNavItemActive('/storage', '/')).toBe(false)
  })
})

describe('AppNav', () => {
  it('the rail + opens the New Deck modal instead of navigating', async () => {
    mockPath = '/'
    openNewDeck.mockClear()
    render(<AppNav />)
    await userEvent.click(screen.getByRole('button', { name: 'New Deck' }))
    expect(openNewDeck).toHaveBeenCalledTimes(1)
  })

  it('labels every destination and marks the active one', () => {
    mockPath = '/collection'
    render(<AppNav />)
    for (const name of ['Decks', 'Collection', 'Wishlist', 'Picklist', 'Add card', 'Search', 'Settings', 'Account and sign out']) {
      expect(screen.getAllByLabelText(name).length).toBeGreaterThan(0)
    }
    const current = screen.getAllByRole('link', { hidden: true }).filter((l) => l.getAttribute('aria-current') === 'page')
    expect(current.map((l) => l.getAttribute('aria-label'))).toEqual(['Collection'])
    // Reconcile moved into Wishlist -> Short in decks.
    expect(screen.queryAllByLabelText('Reconcile')).toHaveLength(0)
    // Card Management is retired; Collection's Roll up view replaces it.
    expect(screen.queryAllByLabelText('Card Management')).toHaveLength(0)
    // Binders live inside Collection now.
    expect(screen.queryAllByLabelText('Binders')).toHaveLength(0)
  })

  it('starts loading a main screen when its link is hovered, focused or pressed, but not the open one', async () => {
    mockPath = '/'
    prefetchScreen.mockClear()
    const user = userEvent.setup()
    render(<><AppNav /><AppTabBar /></>)
    const [railCollection, tabCollection] = screen.getAllByRole('link', { name: 'Collection', hidden: true })
    await user.hover(railCollection)
    expect(prefetchScreen).toHaveBeenLastCalledWith('/collection')
    tabCollection.focus()
    expect(prefetchScreen).toHaveBeenCalledTimes(2)
    prefetchScreen.mockClear()
    for (const deckLink of screen.getAllByRole('link', { name: 'Decks', hidden: true })) await user.hover(deckLink)
    await user.hover(screen.getAllByRole('link', { name: 'Picklist', hidden: true })[0])
    expect(prefetchScreen).not.toHaveBeenCalled()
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
  it('shows the phone bar with More; the + opens the New Deck modal', async () => {
    mockPath = '/'
    openNewDeck.mockClear()
    render(<AppTabBar />)
    expect(screen.getByLabelText('More')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'New Deck', hidden: true }))
    expect(openNewDeck).toHaveBeenCalledTimes(1)
  })
})

describe('context-aware +', () => {
  const cases: [string, string][] = [
    ['/', 'New Deck'],
    ['/decks/new', 'New Deck'],
    ['/collection', 'Add card'],
    ['/decks/12', 'Add card'],
  ]
  it.each(cases)('on %s the phone + is "%s"', async (path, name) => {
    mockPath = path
    openNewDeck.mockClear()
    const added = vi.fn()
    window.addEventListener('oracle:add-card', added)
    render(<AppTabBar />)
    await userEvent.click(screen.getByRole('button', { name, hidden: true }))
    expect(openNewDeck).toHaveBeenCalledTimes(name === 'New Deck' ? 1 : 0)
    expect(added).toHaveBeenCalledTimes(name === 'Add card' ? 1 : 0)
    window.removeEventListener('oracle:add-card', added)
  })

  it('the desktop rail + follows the same rule', async () => {
    mockPath = '/collection'
    const added = vi.fn()
    window.addEventListener('oracle:add-card', added)
    render(<AppNav />)
    await userEvent.click(screen.getByRole('button', { name: 'Add card' }))
    expect(added).toHaveBeenCalledTimes(1)
    window.removeEventListener('oracle:add-card', added)
  })
})
