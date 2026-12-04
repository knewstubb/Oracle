import { describe, it, expect } from 'vitest'
import type { CopyActionRequest } from './copy-actions'
import { parseCopyActionBody, planCopyAction, sortCopies, summariseResults, colourSortValue, copyActionErrorMessage } from './copy-actions'

const U = 'user-1'
const idle = { inHand: false, missing: false }

describe('parseCopyActionBody', () => {
  it('accepts each action and de-duplicates ids', () => {
    expect(parseCopyActionBody({ action: 'move', copyIds: [1, 1, 2], locationId: 3 })).toEqual({ action: 'move', copyIds: [1, 2], locationId: 3 })
    expect(parseCopyActionBody({ action: 'pull', copyIds: [1] })).toEqual({ action: 'pull', copyIds: [1] })
    expect(parseCopyActionBody({ action: 'found', copyIds: [1], to: { kind: 'in_hand' } })).toEqual({ action: 'found', copyIds: [1], to: { kind: 'in_hand' } })
  })
  it('rejects bad input', () => {
    expect(parseCopyActionBody({ action: 'move', copyIds: [1] })).toBeNull()
    expect(parseCopyActionBody({ action: 'pull', copyIds: [] })).toBeNull()
    expect(parseCopyActionBody({ action: 'pull', copyIds: ['1'] })).toBeNull()
    expect(parseCopyActionBody({ action: 'found', copyIds: [1], to: { kind: 'deck' } })).toBeNull()
    expect(parseCopyActionBody({ action: 'nope', copyIds: [1] })).toBeNull()
  })
})

describe('planCopyAction', () => {
  const move: CopyActionRequest = { action: 'move', copyIds: [1], locationId: 9 }
  it('moves by current state', () => {
    expect(planCopyAction(move, 1, idle, U, 5)).toMatchObject({ rpc: 'move_copy_to_storage' })
    expect(planCopyAction(move, 1, { inHand: true, missing: false }, U, 5)).toMatchObject({ rpc: 'picklist_tick', args: { p_action: 'placed' } })
    expect(planCopyAction(move, 1, { inHand: false, missing: true }, U, 5)).toMatchObject({ rpc: 'resolve_missing_copy' })
  })
  it('pull puts the card in hand headed for the default Unsorted binder', () => {
    expect(planCopyAction({ action: 'pull', copyIds: [1] }, 1, idle, U, 5)).toEqual({
      rpc: 'picklist_tick',
      args: { p_user_id: U, p_action: 'found', p_copy_id: 1, p_to: { kind: 'location', locationId: 5 } },
    })
    expect(planCopyAction({ action: 'pull', copyIds: [1] }, 1, { inHand: true, missing: false }, U, 5)).toHaveProperty('skip')
    expect(planCopyAction({ action: 'pull', copyIds: [1] }, 1, idle, U, null)).toHaveProperty('skip')
  })
  it('lost marks Missing once; found it only works on Missing cards', () => {
    expect(planCopyAction({ action: 'lost', copyIds: [1] }, 1, idle, U, 5)).toMatchObject({ args: { p_action: 'cant_find' } })
    expect(planCopyAction({ action: 'lost', copyIds: [1] }, 1, { inHand: false, missing: true }, U, 5)).toHaveProperty('skip')
    const found: CopyActionRequest = { action: 'found', copyIds: [1], to: { kind: 'in_hand' } }
    expect(planCopyAction(found, 1, idle, U, 5)).toHaveProperty('skip')
    expect(planCopyAction(found, 1, { inHand: false, missing: true }, U, 5)).toMatchObject({ rpc: 'resolve_missing_copy', args: { p_to: { kind: 'in_hand' } } })
  })
})

describe('messages', () => {
  it('turns refusals into plain sentences', () => {
    expect(copyActionErrorMessage('copy_already_assigned', 'Sol Ring')).toContain('in a deck')
    expect(copyActionErrorMessage('storage_location_not_found', 'Sol Ring')).toContain('no longer exists')
    expect(copyActionErrorMessage('weird', 'Sol Ring')).toContain("Couldn't save")
  })
  it('summarises bulk results', () => {
    expect(summariseResults('pull', [{ copyId: 1, ok: true }, { copyId: 2, ok: true }]).text).toBe('2 cards pulled into your hand.')
    const mixed = summariseResults('move', [{ copyId: 1, ok: true }, { copyId: 2, ok: false, message: 'Nope' }])
    expect(mixed).toEqual({ text: '1 card moved. 1 skipped: Nope', allFailed: false })
    expect(summariseResults('lost', [{ copyId: 1, ok: false, message: 'Nope' }]).allFailed).toBe(true)
  })
})

describe('sortCopies', () => {
  const c = (id: number, cardName: string, extra: object = {}) => ({ physicalCopyId: id, cardName, typeLine: null, setName: '', setCode: null, priceUsd: null, colorIdentity: [] as string[], ...extra })
  it('sorts by name, type, printing and price (no price always last)', () => {
    const list = [c(1, 'B', { typeLine: 'Legendary Creature — Elf', setName: 'Zendikar', priceUsd: 2 }), c(2, 'A', { typeLine: 'Artifact', setName: 'Alpha', priceUsd: null }), c(3, 'C', { typeLine: 'Instant', setName: 'Mirage', priceUsd: 1 })]
    expect(sortCopies(list, 'name', 'desc').map((x) => x.cardName)).toEqual(['C', 'B', 'A'])
    expect(sortCopies(list, 'type', 'asc').map((x) => x.cardName)).toEqual(['A', 'C', 'B'])
    expect(sortCopies(list, 'printing', 'asc').map((x) => x.cardName)).toEqual(['A', 'C', 'B'])
    expect(sortCopies(list, 'price', 'asc').map((x) => x.cardName)).toEqual(['C', 'B', 'A'])
    expect(sortCopies(list, 'price', 'desc').map((x) => x.cardName)).toEqual(['B', 'C', 'A'])
  })
  it('sorts by qty (copies of the same card), ties by name, either direction', () => {
    const list = [c(1, 'B'), c(2, 'A'), c(3, 'C'), c(4, 'C'), c(5, 'C'), c(6, 'B')]
    expect(sortCopies(list, 'qty', 'asc').map((x) => x.physicalCopyId)).toEqual([2, 1, 6, 3, 4, 5])
    expect(sortCopies(list, 'qty', 'desc').map((x) => x.physicalCopyId)).toEqual([3, 4, 5, 1, 6, 2])
  })
  it('sorts colourless, then mono, then more colours', () => {
    expect(colourSortValue([]) < colourSortValue(['W']) && colourSortValue(['W']) < colourSortValue(['U']) && colourSortValue(['G']) < colourSortValue(['W', 'U'])).toBe(true)
  })
})
