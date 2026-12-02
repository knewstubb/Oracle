// Round trip to the hosted database: trivial read-only queries, N times, from this machine.
import { createRequire } from 'module'
const require = createRequire(process.env.WT + '/package.json')
const { createClient } = require('@supabase/supabase-js')
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const N = 20, ts = []
for (let i = 0; i < N + 1; i++) {
  const t = performance.now()
  const { error } = await sb.from('ref_cards').select('name').limit(1)
  if (error) throw error
  ts.push(performance.now() - t)
}
const first = ts.shift(), s = [...ts].sort((a, b) => a - b)
const p = (q) => s[Math.min(s.length - 1, Math.floor(q * s.length))]
console.log(JSON.stringify({ first_ms: +first.toFixed(0), n: N, min: +s[0].toFixed(0), median: +p(0.5).toFixed(0), p90: +p(0.9).toFixed(0), max: +s.at(-1).toFixed(0) }))
// bare TCP/TLS/HTTP latency to the API host (no database work): GET /auth/v1/health
const h = []
for (let i = 0; i < 10; i++) { const t = performance.now(); await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + '/auth/v1/health', { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY } }); h.push(performance.now() - t) }
h.sort((a, b) => a - b); console.log('auth health median ms', Math.round(h[5]), 'min', Math.round(h[0]))
