/** A deck's short name: the saved nickname, else the commander's first name, else the full deck name. */
export const SHORT_NAME_MAX = 40

export function commanderFirstName(commanderName: string | null | undefined): string | null {
  const first = (commanderName ?? '').split(' // ')[0].split(',')[0].trim().replace(/^(the|a|an)\s+/i, '')
  const word = first.split(/\s+/)[0]?.trim()
  return word ? word : null
}

export function displayShortName(
  deck: { name: string; short_name?: string | null; commander_name?: string | null }
): string {
  const saved = deck.short_name?.trim()
  return saved || commanderFirstName(deck.commander_name) || deck.name
}

/** Tidies a typed short name. Returns null for empty (use the default), or an error. */
export function checkShortName(raw: unknown): { value: string | null } | { error: 'too_long' | 'bad_type' } {
  if (raw === null || raw === undefined) return { value: null }
  if (typeof raw !== 'string') return { error: 'bad_type' }
  const value = raw.replace(/\s+/g, ' ').trim()
  if (value.length > SHORT_NAME_MAX) return { error: 'too_long' }
  return { value: value || null }
}
