// Read-only selects only. Run: cd <worktree> && npx tsx --tsconfig tsconfig.json <this file>
import { createClient } from '/Users/bradknewstubb/Developer/Personal/oracle_app/.worktrees/deck-rail-redesign/node_modules/@supabase/supabase-js'
import { readFileSync } from 'fs'
const W = '/Users/bradknewstubb/Developer/Personal/oracle_app/.worktrees/deck-rail-redesign/src/lib/'
const env: Record<string,string> = {}
for (const l of readFileSync('/Users/bradknewstubb/Developer/Personal/oracle_app/.env.local','utf8').split('\n')) {
  const m = l.match(/^([A-Z0-9_]+)="?(.*?)"?$/); if (m) env[m[1]] = m[2]
}
async function main() {
  const { evaluateCommanderLegality } = await import(W + 'deck-legality')
  const { computeDeckReadiness } = await import(W + 'deck-readiness')
  const { isCountableCard } = await import(W + 'deck-list-data')
  const { deckTargetFor } = await import(W + 'format-config')
  const { frontFaceName } = await import(W + 'basic-lands')
  const { findCommanderCards } = await import(W + 'commander-card-flag')
  const { parseColourLetters } = await import(W + 'command-zone')
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)
  const userId = env.SUPABASE_DEFAULT_USER_ID
  const all: any[] = []
  for (let f = 0; ; f += 1000) {
    const { data, error } = await sb.from('deck_cards').select('id, deck_id, card_name, quantity, categories, is_commander, command_zone_role, copy_id, is_generic, generic_sleeved').order('id').range(f, f + 999)
    if (error) throw error
    all.push(...data!); if (data!.length < 1000) break
  }
  const { data: decks } = await sb.from('decks').select('id, name, format, colour_identity, commander_name')
  console.log('decks', decks!.length, 'deck_cards rows', all.length)

  // ---- Gate A
  const four = ['Khalni Ambush // Khalni Territory','Find // Finality','Revitalizing Repast // Old-Growth Grove','Bridgeworks Battle // Tanglespan Bridgeworks']
  for (const n of four) {
    const dc = all.filter(c => c.card_name === n)
    const ff = frontFaceName(n)
    const ex = await sb.from('ref_cards').select('name, commander_legal, color_identity').eq('name', n)
    const il = await sb.from('ref_cards').select('name, commander_legal, color_identity').ilike('name', n.replace(/[%_]/g,'') .split(' // ')[0] + '%')
    const fr = await sb.from('ref_cards').select('name, commander_legal, color_identity').eq('name', ff)
    console.log('\n==', n, '| deck_cards rows:', dc.length, 'decks', [...new Set(dc.map(c=>c.deck_id))].join(','), JSON.stringify(dc.map(c=>c.card_name)))
    console.log(' exact:', JSON.stringify(ex.data), ex.error?.message ?? '')
    console.log(' ilike prefix:', JSON.stringify(il.data), il.error?.message ?? '')
    console.log(' front-face eq:', JSON.stringify(fr.data), fr.error?.message ?? '')
  }
  // ---- all decks mismatch
  const names = [...new Set(all.map(c => c.card_name as string))]
  const refMap = new Map<string, any>()
  for (let i = 0; i < names.length; i += 200) {
    const { data } = await sb.from('ref_cards').select('name, commander_legal, color_identity').in('name', names.slice(i, i + 200))
    for (const r of data ?? []) refMap.set(r.name, r)
  }
  const missing = names.filter(n => !refMap.has(n))
  const nullLegal = names.filter(n => refMap.has(n) && refMap.get(n).commander_legal == null)
  console.log('\ndistinct names', names.length, 'missing from ref_cards by exact name', missing.length, 'commander_legal null', nullLegal.length)
  const resolvable: string[] = [], unresolvable: string[] = []
  for (const n of missing) {
    const ff = frontFaceName(n)
    const { data } = await sb.from('ref_cards').select('name').or(`name.eq.${ff.replace(/[,()]/g,'_')},name.ilike.${ff.replace(/[,()%]/g,'_')} //%`).limit(3)
    ;(data?.length ? resolvable : unresolvable).push(n + (data?.length ? '  -> ' + data.map((d:any)=>d.name).join(' | ') : ''))
  }
  console.log('missing names:', missing.length); for (const m of resolvable) console.log('  fixable via front face/prefix:', m); for (const m of unresolvable) console.log('  NOT in ref_cards at all:', m)
  const missRows = all.filter(c => !refMap.has(c.card_name)).length
  console.log('deck_cards rows affected', missRows)
  const byDeckMiss: Record<number, string[]> = {}
  for (const c of all) if (!refMap.has(c.card_name)) (byDeckMiss[c.deck_id] ??= []).push(c.card_name)
  console.log('decks affected', JSON.stringify(Object.entries(byDeckMiss).map(([d, l]) => [d, (decks!.find((x:any)=>x.id==+d)?.name), l.length])))

  // ---- Gate B
  console.log('\n=== Gate B')
  for (const d of decks!) {
    const rows = all.filter(c => c.deck_id === d.id)
    const target = deckTargetFor(d.format)
    const main = rows.filter(r => isCountableCard(r.categories))
    const ready = computeDeckReadiness(main, target.deckSize, target.countRule)
    const lmap: any = {}; for (const r of rows) if (refMap.has(r.card_name)) lmap[r.card_name] = { commander_legal: refMap.get(r.card_name).commander_legal, color_identity: refMap.get(r.card_name).color_identity || '' }
    const cmdNames = findCommanderCards(rows as any, d.commander_name).map((c: any) => c.card_name)
    if (d.commander_name && !cmdNames.includes(d.commander_name)) cmdNames.push(d.commander_name)
    let ci = parseColourLetters(d.colour_identity)
    if (cmdNames.length && cmdNames.every((n: string) => lmap[n])) ci = new Set(cmdNames.flatMap((n: string) => [...parseColourLetters(lmap[n].color_identity)]))
    const issues = rows.length ? evaluateCommanderLegality(rows as any, lmap, ci) : []
    const sizeOff = target.deckSize != null && target.countRule === 'exact' ? ready.size !== target.deckSize : false
    const allSleeved = ready.size > 0 && ready.sleeved === ready.size
    const proposed = ready.sleeved === 0 ? 'brewing' : allSleeved && issues.length === 0 ? 'playable' : 'assembling'
    // today's state vs proposed (proposed rule per plan: all sleeved AND legal/unverified; size is part of legality)
    const proposedWithSize = ready.sleeved === 0 ? 'brewing' : allSleeved && issues.length === 0 && !sizeOff ? 'playable' : 'assembling'
    const unver = rows.filter(r => !lmap[r.card_name]).length
    const tag = ready.state !== proposedWithSize ? 'CHANGE' : (issues.length||sizeOff||unver ? 'flag-no-change' : 'ok')
    console.log(tag==='ok'?'ok | '+d.name+' today='+ready.state:'');if (tag !== 'ok') console.log(`${tag} | deck ${d.id} ${d.name} | ${d.format} | today=${ready.state} proposed=${proposedWithSize} (without size: ${proposed}) | size=${ready.size}/${target.deckSize} sleeved=${ready.sleeved} | issues=${issues.map((i:any)=>i.reason+':'+i.cardName).join('; ')||'none'} | unverified rows=${unver}`)
  }
  console.log('total decks', decks!.length)
}
main().catch(e => { console.error(e); process.exit(1) })
