// usage: node analyse-api.mjs <label> <ctx> <qlogFile>  -- per run: outgoing database/auth calls inside the request window
import fs from 'fs'
const [label, ctx, qlogFile] = process.argv.slice(2)
const r = JSON.parse(fs.readFileSync(`${process.env.KIT}/results/${label}-${ctx}-api.json`))
const q = fs.readFileSync(qlogFile, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
for (const o of r.out) {
  const calls = q.filter((c) => c.s >= o.s - 5 && c.e <= o.e + 5).sort((a, b) => a.s - b.s)
  let overlap = 0
  for (let i = 1; i < calls.length; i++) if (calls[i].s < calls[i - 1].e - 2) overlap++
  const db = calls.filter((c) => c.path.startsWith('/rest/')).length
  console.log(`\n## run ${o.run}: ${o.ms} ms, ${o.bytes} bytes; calls ${calls.length} (db ${db}, auth ${calls.length - db}); sum ${Math.round(calls.reduce((a, c) => a + c.ms, 0))} ms; overlapping ${overlap}; first call at +${calls[0] ? calls[0].s - o.s : '-'} ms`)
  for (const c of calls) console.log(`  +${String(c.s - o.s).padStart(5)} ${String(Math.round(c.ms)).padStart(5)}ms ${c.method} ${c.path} ${decodeURIComponent(c.q).slice(0, 100)}`)
}
