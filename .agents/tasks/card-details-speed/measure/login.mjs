// Signs in with the local auto-login credentials (same as the dev server does) and saves the session cookies
// to session.json (gitignored location: inside .agents). Needed because the production server has no auto-login.
import { createRequire } from 'module'
import fs from 'fs'
const require = createRequire(process.env.WT + '/package.json')
const { createServerClient } = require('@supabase/ssr')
const jar = new Map()
const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) },
})
const t0 = performance.now()
const { data, error } = await sb.auth.signInWithPassword({ email: process.env.LOCAL_AUTO_LOGIN_EMAIL, password: process.env.LOCAL_AUTO_LOGIN_PASSWORD })
if (error) throw error
fs.writeFileSync(process.env.KIT + '/session.json', JSON.stringify({ userId: data.user.id, cookies: [...jar].map(([name, value]) => ({ name, value })) }))
console.log('signed in', data.user.id, 'in', Math.round(performance.now() - t0), 'ms; cookies:', [...jar.keys()])
