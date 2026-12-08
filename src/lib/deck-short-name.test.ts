import { describe, expect, it } from 'vitest'
import { checkShortName, commanderFirstName, displayShortName } from './deck-short-name'

describe('displayShortName', () => {
  it('prefers the saved short name', () => {
    expect(displayShortName({ name: "Rocco's Secret Sauce", short_name: 'Norin', commander_name: 'Rocco, Street Chef' })).toBe('Norin')
  })
  it('falls back to the commander first name, then the full name', () => {
    expect(displayShortName({ name: 'X', commander_name: 'Norin the Wary' })).toBe('Norin')
    expect(displayShortName({ name: 'Aunie, Ool, and the Chaos Engine — Budget', commander_name: 'Aunie, Ool, and the Chaos Engine' })).toBe('Aunie')
    expect(displayShortName({ name: 'All gas, no breaks', commander_name: null, short_name: ' ' })).toBe('All gas, no breaks')
  })
  it('skips a leading article and handles partners', () => {
    expect(commanderFirstName('The Gitrog Monster')).toBe('Gitrog')
    expect(commanderFirstName('Tymna the Weaver // Thrasios, Triton Hero')).toBe('Tymna')
  })
})

describe('checkShortName', () => {
  it('tidies, clears and limits', () => {
    expect(checkShortName('  Big   Sepheroth ')).toEqual({ value: 'Big Sepheroth' })
    expect(checkShortName('   ')).toEqual({ value: null })
    expect(checkShortName('x'.repeat(41))).toEqual({ error: 'too_long' })
    expect(checkShortName(5)).toEqual({ error: 'bad_type' })
  })
})
