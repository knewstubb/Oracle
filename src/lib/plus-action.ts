/** What the app's + button does on each page: add a card on Collection and inside a deck, new deck elsewhere. */
export const ADD_CARD_EVENT = 'oracle:add-card'

export type PlusAction = 'add-card' | 'new-deck'

export function plusActionForPath(pathname: string): PlusAction {
  if (pathname === '/collection' || pathname.startsWith('/collection/')) return 'add-card'
  if (pathname.startsWith('/decks/') && pathname !== '/decks/new' && pathname.length > '/decks/'.length) return 'add-card'
  return 'new-deck'
}

export function plusLabel(action: PlusAction): string {
  return action === 'add-card' ? 'Add card' : 'New Deck'
}

export function requestAddCard() {
  window.dispatchEvent(new CustomEvent(ADD_CARD_EVENT))
}
