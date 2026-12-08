import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { attemptLocalAutoLogin, getLocalAutoLoginCredentials, SIGNED_OUT_COOKIE } from '@/lib/local-auto-login'
import { isConnectorPublicPath } from '@/lib/connector/public-paths'
import { safeNextPath } from '@/lib/safe-next'
import { checkAuthSession } from '@/lib/auth-session-check'

// Routes that skip the session check entirely. /login is NOT here: a signed-in user who lands
// on it (e.g. the phone's home-screen icon opens /login) is sent straight into the app.
const PUBLIC_ROUTES = ['/auth/callback', '/api/cards/search', '/api/app-version']

function redirectKeepingCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url)
  from.cookies.getAll().forEach((c) => redirect.cookies.set(c))
  return redirect
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Claude connector: exact-match public paths, before any cookie/session work (the route checks its own token)
  if (isConnectorPublicPath(pathname)) return NextResponse.next()

  if (PUBLIC_ROUTES.some((route) => pathname.startsWith(route))) return NextResponse.next()

  const isLoginPage = pathname.startsWith('/login')

  // Local-only opt-in auto sign-in (null unless dev + both env vars set)
  // Skipped after the user chose Log out, until they sign in manually again
  const autoLogin = request.cookies.has(SIGNED_OUT_COOKIE) ? null : getLocalAutoLoginCredentials()

  // Create Supabase client with cookie read/write access via request/response
  let supabaseResponse = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refresh session — getClaims() refreshes an expired token and verifies the token locally.
  // 'unavailable' means Supabase could not be reached; the session may still be fine.
  let state = await checkAuthSession(async () => {
    const { data, error } = await supabase.auth.getClaims()
    return { data: data?.claims?.sub ? { user: data.claims } : null, error }
  })
  if (state === 'signed-out' && autoLogin && (await attemptLocalAutoLogin(supabase, autoLogin))) {
    state = 'signed-in'
  }

  if (isLoginPage) {
    if (state === 'signed-in') {
      const next = safeNextPath(request.nextUrl.searchParams.get('next'))
      return redirectKeepingCookies(new URL(next, request.url), supabaseResponse)
    }
    return supabaseResponse
  }

  if (state === 'signed-in') return supabaseResponse

  if (state === 'unavailable') {
    // Do not sign the user out over a network blip. APIs report a retryable error;
    // pages carry on (data stays protected by row-level security and the pages' own checks).
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Sign-in service temporarily unavailable' }, { status: 503 })
    }
    return supabaseResponse
  }

  // API routes should return 401 instead of redirecting to an HTML page
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Page routes redirect to login (keeping any cookie clean-up from the failed check)
  const loginUrl = new URL('/login', request.url)
  const back = safeNextPath(pathname + request.nextUrl.search)
  if (back !== '/') loginUrl.searchParams.set('next', back)
  return redirectKeepingCookies(loginUrl, supabaseResponse)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2)$).*)',
  ],
}
