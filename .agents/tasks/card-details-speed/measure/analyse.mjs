// usage: node analyse.mjs <label> <ctx>   -- joins results/<label>-<ctx>.json (browser) with results/<label>-<ctx>.qlog (server fetch log)
// and prints, per open, the outgoing database/auth calls made during the card details request.
import fs from 'fs'
const [label, ctx] = process.argv.slice(2)
const r = JSON.parse(fs.readFileSync(`${process.env.KIT}/results/${label}-${ctx}.json`))
const q = fs.readFileSync(`${process.env.KIT}/results/${label}-${ctx}.qlog`, 'utf8').trim().split('\n').map(JSON.parse)
for (const o of r.opens) {
  const req = o.res.find((x) => x.url.includes('/details'))
  if (!req) { console.log(`\n## ${o.kind}: no request (served from the browser cache)`); continue }
  const calls = q.filter((c) => c.s >= req.epochStart - 5 && c.e <= req.epochEnd + 5).sort((a, b) => a.s - b.s)
  const db = calls.filter((c) => c.path.startsWith('/rest/')), auth = calls.filter((c) => c.path.startsWith('/auth/'))
  const t0 = req.epochStart
  let overlap = 0
  for (let i = 1; i < calls.length; i++) if (calls[i].s < calls[i - 1].e - 2) overlap++
  console.log(`\n## ${o.kind}: request ${req.dur} ms; calls ${calls.length} (db ${db.length}, auth ${auth.length}); sum of call time ${Math.round(calls.reduce((a, c) => a + c.ms, 0))} ms; overlapping ${overlap}`)
  for (const c of calls) console.log(`  +${String(c.s - t0).padStart(5)} ${String(Math.round(c.ms)).padStart(5)}ms ${c.method} ${c.path} ${decodeURIComponent(c.q).slice(0, 110)}`)
}
