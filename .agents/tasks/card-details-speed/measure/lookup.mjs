// READ-ONLY: finds deck ids, deck_cards ids, and Sol Ring's oracle_id. Prints ids only.
import { createRequire } from 'module'
import fs from 'fs'
const require = createRequire(process.env.WT + '/package.json')
const { createClient } = require('@supabase/supabase-js')
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const uid = JSON.parse(fs.readFileSync(process.env.KIT + '/session.json')).userId
const { data: decks, error } = await sb.from('decks').select('id,name').eq('user_id', uid).or('name.ilike.%Rocco%,name.ilike.%Yedora%')
console.log('decks', decks, error?.message)
for (const d of decks ?? []) {
  const { data } = await sb.from('deck_cards').select('id,card_name,copy_id').eq('deck_id', d.id).in('card_name', ['Sol Ring', 'Arcane Signet', 'Command Tower']).limit(5)
  const { count } = await sb.from('deck_cards').select('id', { count: 'exact', head: true }).eq('deck_id', d.id)
  console.log(d.name, 'cards:', count, data)
}
const { data: sr } = await sb.from('user_cards').select('id,oracle_id,card_name').eq('user_id', uid).eq('card_name', 'Sol Ring')
console.log('sol ring', sr)
if (sr?.[0]) { const { count } = await sb.from('user_copies').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('card_id', sr[0].id); console.log('sol ring copies', count) }
