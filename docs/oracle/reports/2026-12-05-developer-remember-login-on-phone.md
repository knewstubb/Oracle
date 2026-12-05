# Report: remember-login-on-phone
Role: Developer
Status: DONE
Task as received: Brad: "Every time I open the Oracle on my phone I have to enter the password. Can we make it remember?" He opens it from the iPhone home-screen icon and is asked for the password every time, even minutes later. Investigate the real cause and fix it (check transient getUser failures, iOS home-screen cookie handling, manifest start_url/scope, refresh-token races, Supabase auth settings read-only). Keep logout working, don't weaken security, add focused tests, commit on main, no push/PR/migrations.

## Summary for the owner
The phone was never actually signed out: it still held a valid sign-in, but the login screen never checked for one, so it asked for the password anyway. Now, if you are already signed in and the app opens on the login screen, it goes straight into the app. The app also no longer throws you out when the sign-in service has a brief network hiccup.

## Root cause (evidence)
- Supabase records (read-only) show every phone sign-in creates a new session that the server never refreshes afterwards; the *next* time that session is used is by the phone's own login form, a day later, and that use succeeds. Example: session created 2026-12-04 00:07 UTC, last rotated 02:59 UTC, then refreshed successfully by the iPhone at 2026-12-05 03:40:21 UTC, at the same second Brad typed his password again. So the phone's stored sign-in was valid when the login screen appeared.
- No failed auth calls in the last 24 hours (no 4xx/5xx on `/auth/v1/token` or `/auth/v1/user`), so the session was not rejected and Supabase was not down at those moments.
- `/login` was in the middleware's public route list, so the middleware never looked at the session on that page and `LoginForm` never checked for an existing session. [Confirmed: src/middleware.ts (before this change)]. When the home-screen app opens on `/login` (iOS keeps the URL the icon was added from, or restores the last page), the user sees the form even though signed in.
- Auth cookies already have a 400-day lifetime from `@supabase/ssr` defaults (`DEFAULT_COOKIE_OPTIONS.maxAge = 400 days`), so cookie expiry was not the cause. [Confirmed: node_modules/@supabase/ssr/dist/main/utils/constants.js]

## Changed files
- src/middleware.ts — `/login` now runs the session check and redirects a signed-in user to the safe `next` path (or `/`); a network/5xx failure from Supabase no longer counts as signed out (pages continue, APIs return 503 instead of 401); redirects keep any cookie updates.
- src/lib/auth-session-check.ts — small helper classifying `getUser()` as signed-in / signed-out / unavailable.
- src/middleware.test.ts — tests for: signed-in user on login page redirected; safe/unsafe `next`; login page shown without session; definite sign-out still redirects; network failure doesn't sign out.
- public/manifest.json — added `id` and `scope` "/" so the installed app is tied to the whole site.

## New decisions made (need owner confirmation)
- When Supabase is unreachable, pages load instead of bouncing to the login screen (data is still protected by row-level security and each page's own checks); API calls return "temporarily unavailable".

## Assumptions
- Brad's home-screen icon opens on (or restores) the login page. Not verified on the device; the fix works whichever page it opens.

## Challenges to locked decisions
- none

## Open questions
- Supabase project auth settings (JWT expiry, session time-box/inactivity timeout) could not be read with the available tools. Sessions in the database have no `not_after` set, which suggests no time-box. Nothing was changed.
- Side observation: the shared dev/test account signs in via local auto-login roughly every 15–30 seconds (≈270 sessions/day labelled "Next.js Middleware"), and 9 simultaneous refreshes of one desktop session were seen at 00:58 UTC (handled by Supabase's reuse window, no failures). Not fixed here.

## Verification
- npx vitest --run src/middleware.test.ts — new tests fail on old middleware (4 failed), pass with the fix
- npx vitest --run (excluding .worktrees) — 336 files passed, 4011 tests passed
- npm run typecheck — clean
- npx eslint on changed files — clean
- Not verified: behaviour on Brad's iPhone (needs a deploy).
