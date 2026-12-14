// Commander brackets, one place. The NUMBER is primary everywhere; the name is added only where there is room.
// Names follow the Commander Brackets update of 14 Dec 2026 (owner approved 2026-12-15): 1 Exhibition, 2 Battlecruiser,
// 3 Clash, 4 High-Power, 5 Unlimited. Rules wording is from the official Wizards announcement (no per-category card data).
export const BRACKETS = [
  { number: 1, name: 'Exhibition', rules: 'No Game Changers, no two-card combos, no mass land denial. About 9 turns before losing.' },
  { number: 2, name: 'Battlecruiser', rules: 'No Game Changers, no two-card combos, no mass land denial. About 8 turns before losing.' },
  { number: 3, name: 'Clash', rules: 'Up to 3 Game Changers (none from Permanent Fast Mana), no two-card combos, no mass land denial. About 7 turns.' },
  { number: 4, name: 'High-Power', rules: 'Up to 6 Game Changers (up to 3 Permanent Fast Mana), two-card combos and extra turns allowed, no mass land denial. About 5 turns.' },
  { number: 5, name: 'Unlimited', rules: 'No limits: Game Changers, combos, extra turns and mass land denial are all allowed.' },
] as const
/** Brackets saved before this moment were chosen under the old rules and need the owner's re-confirmation. */
export const BRACKET_RULES_CHANGED_AT = '2026-12-14T00:00:00Z'
/** What each number meant before the 14 Dec 2026 update (old 4 and 5 are now the single Bracket 5). */
const OLD_BRACKET_NAMES: Record<number, string> = { 1: 'Exhibition', 2: 'Core', 3: 'Upgraded', 4: 'Optimized', 5: 'cEDH' }
export function oldBracketName(n: number | null | undefined): string | null {
  return (n != null && OLD_BRACKET_NAMES[n]) || null
}
/** True when a bracket is set and was last saved before the rules changed. Never changes the saved number. */
export function bracketNeedsReview(bracket: number | null | undefined, savedAt: string | null | undefined): boolean {
  if (bracket == null || !savedAt) return false
  const t = Date.parse(savedAt)
  return !Number.isNaN(t) && t < Date.parse(BRACKET_RULES_CHANGED_AT)
}
export const BRACKET_MIN = 1
export const BRACKET_MAX = 5
/** A bracket is a whole number 1 to 5. Anything else (empty, "Bracket 3", 7) is not a value. */
export function parseBracket(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isInteger(raw) && raw >= BRACKET_MIN && raw <= BRACKET_MAX ? raw : null
  if (typeof raw === 'string') {
    const m = /^\s*([1-5])\s*$/.exec(raw)
    return m ? Number(m[1]) : null
  }
  return null
}
export function bracketName(n: number | null | undefined): string | null {
  return BRACKETS.find((b) => b.number === n)?.name ?? null
}
/** "3 Clash" (number first). Only the number when the name is not wanted. */
export function bracketLabel(n: number, withName = true): string {
  const name = bracketName(n)
  return withName && name ? `${n} ${name}` : String(n)
}
/** Plain-words note for a deck whose bracket was saved under the old rules. */
export function bracketReviewNote(n: number): string {
  const old = oldBracketName(n)
  const lead = `You picked ${n} ${old} under the old rules.`
  if (n === 4 || n === 5) return `${lead} Optimized and cEDH are now one bracket, 5 Unlimited, and 4 is now High-Power. Please confirm which fits.`
  if (n === 3) return `${lead} It is now 3 Clash: no two-card combos and no fast mana Game Changers. Decks with those now belong in 4 High-Power. Please confirm.`
  return `${lead} It is now ${n} ${bracketName(n)}. Please confirm.`
}
