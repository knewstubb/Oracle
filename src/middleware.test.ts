import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const getClaims = vi.fn(async () => ({ data: null }))
const signInWithPassword = vi.fn(async () => ({ error: null }))
vi.mock('@supabase/ssr', () => ({ createServerClient: () => ({ auth: { getClaims, signInWithPassword } }) }))

import { middleware } from './middleware'
import { SIGNED_OUT_COOKIE } from '@/lib/local-auto-login'

describe('middleware: local auto sign-in after Log out', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('LOCAL_AUTO_LOGIN_EMAIL', 'me@example.com')
    vi.stubEnv('LOCAL_AUTO_LOGIN_PASSWORD', 'pw')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://x')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'k')
  })

  it('signs in automatically when the user has not logged out', async () => {
    await middleware(new NextRequest('http://localhost/collection'))
    expect(signInWithPassword).toHaveBeenCalledTimes(1)
  })

  it('does not sign in again after Log out and sends a signed-out user to the login page', async () => {
    const res = await middleware(
      new NextRequest('http://localhost/collection', { headers: { cookie: `${SIGNED_OUT_COOKIE}=1` } })
    )
    expect(signInWithPassword).not.toHaveBeenCalled()
    expect(res.status).toBe(307)
    expect(new URL(res.headers.get('location')!).pathname).toBe('/login')
  })
})

describe('middleware: staying signed in', () => {
  const user = { id: 'u1' }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://x')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'k')
  })

  it('sends a signed-in user who opens the login page straight into the app', async () => {
    getClaims.mockResolvedValueOnce({ data: { claims: { sub: 'u1' } } } as never)
    const res = await middleware(new NextRequest('https://oracle.test/login'))
    expect(res.status).toBe(307)
    expect(new URL(res.headers.get('location')!).pathname).toBe('/')
  })

  it('honours a safe next path from the login page, and ignores an off-site one', async () => {
    getClaims.mockResolvedValueOnce({ data: { claims: { sub: 'u1' } } } as never)
    const res = await middleware(new NextRequest('https://oracle.test/login?next=/decks'))
    expect(new URL(res.headers.get('location')!).pathname).toBe('/decks')

    getClaims.mockResolvedValueOnce({ data: { claims: { sub: 'u1' } } } as never)
    const evil = await middleware(new NextRequest('https://oracle.test/login?next=//evil.example'))
    expect(new URL(evil.headers.get('location')!).host).toBe('oracle.test')
  })

  it('shows the login page when there is no session', async () => {
    const res = await middleware(new NextRequest('https://oracle.test/login'))
    expect(res.status).toBe(200)
    expect(res.headers.get('location')).toBeNull()
  })

  it('still sends a definitely signed-out user to the login page', async () => {
    getClaims.mockResolvedValueOnce({
      data: null,
      error: { name: 'AuthSessionMissingError', status: 400 },
    } as never)
    const res = await middleware(new NextRequest('https://oracle.test/collection'))
    expect(res.status).toBe(307)
    expect(new URL(res.headers.get('location')!).pathname).toBe('/login')
  })

  it('does not sign the user out when Supabase cannot be reached', async () => {
    getClaims.mockResolvedValueOnce({
      data: null,
      error: { name: 'AuthRetryableFetchError', status: 0 },
    } as never)
    const page = await middleware(new NextRequest('https://oracle.test/collection'))
    expect(page.status).toBe(200)
    expect(page.headers.get('location')).toBeNull()

    getClaims.mockRejectedValueOnce(new TypeError('fetch failed'))
    const thrown = await middleware(new NextRequest('https://oracle.test/decks'))
    expect(thrown.headers.get('location')).toBeNull()

    getClaims.mockResolvedValueOnce({
      data: null,
      error: { name: 'AuthRetryableFetchError', status: 503 },
    } as never)
    const api = await middleware(new NextRequest('https://oracle.test/api/decks'))
    expect(api.status).toBe(503)
  })
})
