import { createHash } from 'node:crypto'

/**
 * "Did the deck change?" fingerprint (contract combos-tab.md section 3).
 * `v1:` + SHA-256 hex of: sorted de-duplicated main-list oracle_ids (one per line), a line `|`, sorted commander oracle_ids.
 * Ignores Maybeboard, quantity, finish, printing, Planned versus sleeved. The caller passes only main-list and commander cards.
 */
export function deckFingerprint(mainOracleIds: readonly string[], commanderOracleIds: readonly string[]): string {
  const norm = (ids: readonly string[]) => [...new Set(ids)].sort()
  const text = `${norm(mainOracleIds).join('\n')}\n|\n${norm(commanderOracleIds).join('\n')}`
  return `v1:${createHash('sha256').update(text).digest('hex')}`
}
