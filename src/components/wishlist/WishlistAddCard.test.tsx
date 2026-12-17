import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WishlistAddCard } from './WishlistAddCard'

const fetchMock = vi.fn(async () => ({ json: async () => ({ data: [{ name: 'Sol Ring', owned: true, isCommander: false }, { name: 'Solemn Simulacrum', owned: false, isCommander: false }] }) }))
beforeEach(() => { fetchMock.mockClear(); vi.stubGlobal('fetch', fetchMock) })
afterEach(() => vi.unstubAllGlobals())

describe('WishlistAddCard', () => {
  it('picking a suggestion adds that card by name', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    render(<WishlistAddCard wantedNames={[]} onAdd={onAdd} onNotice={vi.fn()} />)
    await user.type(screen.getByRole('combobox'), 'sol')
    await user.click(await screen.findByRole('option', { name: /Solemn Simulacrum/ }))
    expect(onAdd).toHaveBeenCalledWith('Solemn Simulacrum')
  })

  it('an already-wanted card is not added again and says so', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    const onNotice = vi.fn()
    render(<WishlistAddCard wantedNames={['sol ring']} onAdd={onAdd} onNotice={onNotice} />)
    await user.type(screen.getByRole('combobox'), 'sol')
    await user.click(await screen.findByRole('option', { name: /Sol Ring/ }))
    expect(onAdd).not.toHaveBeenCalled()
    expect(onNotice).toHaveBeenCalledWith('Sol Ring is already on your wishlist.')
  })
})
