import { describe, it, expect } from 'vitest'
import { deckFingerprint } from './deck-fingerprint'

const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
const C = '33333333-3333-3333-3333-333333333333'
const K = '99999999-9999-9999-9999-999999999999'

describe('deckFingerprint', () => {
  it('starts with v1: and 64 hex characters', () => {
    expect(deckFingerprint([A], [K])).toMatch(/^v1:[0-9a-f]{64}$/)
  })
  it('does not depend on order or on repeated ids (quantity, printing, finish, Planned vs sleeved)', () => {
    expect(deckFingerprint([A, B, C], [K])).toBe(deckFingerprint([C, A, B, B, A], [K]))
  })
  it('changes when a card is added or removed', () => {
    expect(deckFingerprint([A, B], [K])).not.toBe(deckFingerprint([A, B, C], [K]))
    expect(deckFingerprint([A, B], [K])).not.toBe(deckFingerprint([A], [K]))
  })
  it('changes when the commander changes, and tells a main card from a commander', () => {
    expect(deckFingerprint([A], [K])).not.toBe(deckFingerprint([A], [B]))
    expect(deckFingerprint([A, B], [])).not.toBe(deckFingerprint([A], [B]))
  })
})
