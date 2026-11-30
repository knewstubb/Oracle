/** Display and screen-reader text for a combo card (two-faced cards keep both names, spec section 3). */
export function displayName(name: string, backName?: string): string {
  return backName ? `${name} // ${backName}` : name
}
export function spokenName(name: string, backName?: string): string {
  return backName ? `${name}, back face ${backName}` : name
}
/** "20 Nov", or "just now" when the check was a moment ago. */
export function checkedLabel(iso: string, now: number = Date.now()): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  if (Math.abs(now - t) < 60_000) return 'just now'
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
