// Tiny in-memory stand-in for the Supabase client, for tests only. Supports select / eq / in / order / range / maybeSingle.
import type { LookupClient } from '../owned-copy-lookup'
type Row = Record<string, unknown>
export function fakeDb(tables: Record<string, Row[]>, opts: { failTables?: string[]; log?: string[] } = {}): LookupClient {
  return {
    from(table: string) {
      const filters: ((r: Row) => boolean)[] = []
      const result = () => {
        opts.log?.push(table)
        if (opts.failTables?.includes(table)) return { data: null, error: { message: 'boom' } }
        const rows = (tables[table] ?? []).filter((r) => filters.every((f) => f(r)))
        return { data: rows, error: null }
      }
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
        in: (c: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[c])), q),
        order: () => q,
        range: () => q,
        maybeSingle: async () => {
          const r = result()
          return r.error ? r : { data: (r.data as Row[])[0] ?? null, error: null }
        },
        then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(result()).then(res, rej),
      }
      return q
    },
  }
}
