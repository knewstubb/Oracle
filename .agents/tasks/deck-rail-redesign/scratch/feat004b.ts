import { createClient } from '/Users/bradknewstubb/Developer/Personal/oracle_app/.worktrees/deck-rail-redesign/node_modules/@supabase/supabase-js'
import { readFileSync } from 'fs'
const env: Record<string,string> = {}
for (const l of readFileSync('/Users/bradknewstubb/Developer/Personal/oracle_app/.env.local','utf8').split('\n')) { const m = l.match(/^([A-Z0-9_]+)="?(.*?)"?$/); if (m) env[m[1]] = m[2] }
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)
async function main() {
  for (const p of ['%Khalni%','%Finality%','%Old-Growth%','%Tanglespan%','%Bridgeworks%','%Revitalizing%']) {
    const { data } = await sb.from('ref_cards').select('name, commander_legal').ilike('name', p).limit(5); console.log(p, JSON.stringify(data))
  }
  const { count } = await sb.from('ref_cards').select('name', { count: 'exact', head: true }).ilike('name', '% // %'); console.log('ref_cards with " // ":', count)
  const { count: tot } = await sb.from('ref_cards').select('name', { count: 'exact', head: true }); console.log('ref_cards total', tot)
  const { data: cols } = await sb.from('ref_cards').select('*').limit(1); console.log(Object.keys(cols![0]).join(','))
}
main()
