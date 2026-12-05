/**
 * Turns the result of `supabase.auth.getUser()` into a clear answer for the middleware.
 *
 * - 'signed-in'   — a valid user came back.
 * - 'signed-out'  — Supabase definitely said there is no valid session.
 * - 'unavailable' — Supabase could not be reached or failed (network error, timeout, 5xx).
 *                   The session may well still be valid, so callers must not treat this as signed out.
 */
export type AuthSessionState = 'signed-in' | 'signed-out' | 'unavailable'

interface GetUserError {
  name?: string
  status?: number
}

export function classifyGetUserResult(result: {
  data?: { user?: unknown } | null
  error?: GetUserError | null
}): AuthSessionState {
  if (result.data?.user) return 'signed-in'
  return isTransientAuthError(result.error) ? 'unavailable' : 'signed-out'
}

export function isTransientAuthError(error: GetUserError | null | undefined): boolean {
  if (!error) return false
  if (error.name === 'AuthRetryableFetchError') return true
  return typeof error.status === 'number' && (error.status === 0 || error.status >= 500)
}

/** Calls getUser and classifies the outcome. A thrown error (e.g. "fetch failed") counts as unavailable. */
export async function checkAuthSession(getUser: () => Promise<{
  data?: { user?: unknown } | null
  error?: GetUserError | null
}>): Promise<AuthSessionState> {
  try {
    return classifyGetUserResult(await getUser())
  } catch {
    return 'unavailable'
  }
}
