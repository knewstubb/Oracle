import type { User } from '@supabase/supabase-js'
import { createAuthServerClient } from './supabase-server'

export type AuthUser = Pick<User, 'id' | 'email' | 'app_metadata' | 'user_metadata'>

/**
 * Retrieves the authenticated user from the current session.
 * The sign-in token is verified locally (signature + expiry) with getClaims, which
 * avoids a round trip to Supabase on every request. Expired tokens are refreshed first.
 * Returns null if no valid session exists.
 */
export async function getAuthUser(): Promise<AuthUser | null> {
  const supabase = await createAuthServerClient()
  const { data, error } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (error || !claims?.sub) return null
  return {
    id: claims.sub,
    email: claims.email,
    app_metadata: claims.app_metadata ?? {},
    user_metadata: claims.user_metadata ?? {},
  }
}

/**
 * Requires authentication for an API route.
 * Returns the authenticated User if a valid session exists,
 * or a 401 Response if no valid session is found.
 *
 * Callers must check `instanceof Response` to distinguish between the two return types.
 */
export async function requireAuth(): Promise<AuthUser | Response> {
  const user = await getAuthUser()
  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return user
}
