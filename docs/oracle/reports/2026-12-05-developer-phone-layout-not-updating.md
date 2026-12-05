# Report: phone-layout-not-updating
Role: Developer
Status: DONE
Task as received: Brad's report (verbatim): "Still there and the card list has not changed either". Find out why with evidence: (1) is the latest code deployed, (2) is a service worker / PWA cache serving an old version, (3) otherwise reproduce in iPhone standalone emulation with a real deck and fix the bottom gap, full-width card list and compact header/menu. Desktop unchanged. Commit on main, do not push.

## Summary for the owner
Two separate problems. First, the home-screen app on an iPhone keeps the old page in memory and never fetches updates, so you were still running the version from before the fixes; it now checks for a new version each time you return to it and refreshes itself. Second, iPhones misreport the screen height for home-screen apps, which left an empty strip under the menu bar; that is now fixed, and you can see which version you're on at the bottom of the More menu.

## Findings
- Deployment: both 0705a67 and 60f6ac9 deployed to Production successfully (GitHub status "Vercel – Deployment has completed"). Production alias https://oracle-alpha-two.vercel.app serves CSS containing the new classes (`max-md:rounded-none`, `max-md:border-x-0`, the new tab-bar padding). No failed build.
- Caching: no service worker in the repo or on production (`/sw.js` redirects to login); HTML is `max-age=0, must-revalidate`. So the server is fresh. [Confirmed: next.config.ts, public/]
- Stale page on phone: iOS home-screen apps resume the in-memory page instead of reloading, and the app does client-side navigation only, so old JS keeps running after a deploy. [Approximate: known iOS behaviour; could not observe Brad's device]
- Bottom gap: body used `h-dvh`. In iOS standalone with viewport-fit=cover, WebKit reports 100dvh short by the status-bar height (~47px), leaving an empty band below the tab bar. Earlier fixes only changed the tab bar's own padding, which cannot remove that band. [Confirmed: src/app/layout.tsx; external reports rcarmo/piclaw docs/PWA.md, odysseus-dev/odysseus#6396]
- Card list: with real deck 791112176 at 390x844 (WebKit, iPhone 13), every wrapper from `main` to the section has 0 padding/margin and the section spans x=0..382 (the remaining 8px is the desktop-style scrollbar gutter in emulation). So 60f6ac9's full-width list does work; Brad just wasn't running it.

## Changed files
- src/app/layout.tsx — body uses 100lvh in standalone display mode (browsers unchanged)
- src/hooks/useReloadOnNewDeploy.ts — when the app is shown again, reload once if a newer deployment is live (skipped mid-save)
- src/hooks/useReloadOnNewDeploy.test.tsx — tests for reload / no reload cases
- src/app/api/app-version/route.ts — returns the live commit SHA, no-store
- src/middleware.ts — /api/app-version is public (no data, no session check)
- next.config.ts — exposes NEXT_PUBLIC_BUILD_ID (Vercel commit SHA) to the client
- src/components/providers.tsx — wires the hook
- src/components/AppNav.tsx — More sheet shows short build ID next to the version
- docs/oracle/reports/screens/2026-12-05-phone-homescreen-{before,after}.png — simulated screenshots

## New decisions made (need owner confirmation)
- The app reloads itself when you return to it after a new release (not while saving).

## Assumptions
- Brad's phone was running the pre-fix page from memory. The first update after this deploy may itself need one full close of the app (swipe it away in the app switcher) because the old page doesn't contain the checker yet; after that it updates itself.

## Challenges to locked decisions
- none

## Open questions
- none

## Verification
- gh api commit statuses / deployments — both commits deployed to Production successfully
- curl production CSS — new classes present
- Playwright WebKit iPhone 13, real deck — card list wrapper chain measured, all zero padding
- Simulated standalone (34px inset, viewport 47px short): before shows empty band under tab bar, after does not. Simulated, not a real iPhone.
- Live stylesheet contains `@media (display-mode: standalone) { height: 100lvh }`
- npm run typecheck — pass; eslint on changed files — pass
- vitest src/hooks src/middleware.test.ts — all pass in this checkout (failures only in the .worktrees copy, pre-existing and unrelated)
- Not run: next build (would disturb the running dev server); not tested on a real iPhone
