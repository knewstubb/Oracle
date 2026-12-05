# Report: phone-bottom-gap
Role: Developer
Status: DONE
Task as received: Brad's report after your fix (9d5469c) was pushed and deployed (verbatim): "The deck card lists are fixed but the gap at the bottom is still there". So the card list fix works on his real iPhone, but the empty strip below the bottom menu bar remains. Please dig further [...] Make the visible gap as small as iOS allows (a ~8-12px gap below icons is fine). Same rules: commit on main, no push, short plain-English handoff.

## Summary for the owner
When Oracle is opened from the iPhone home-screen icon, the whole app was being drawn a little shorter than the screen, which left an empty strip under the bottom menu. The previous fix only worked if the phone said "I'm a home-screen app" in a way that iPhones often don't, so it never kicked in. The app now asks the iPhone directly, fills the full screen, and leaves only a small gap (about 1 cm less than before) so the icons stay clear of the swipe-up bar.

## Changed files
- src/app/layout.tsx — tiny script that runs before the page draws and marks the page when it is opened from the home screen (uses `navigator.standalone`, which iOS reliably sets); explicit `apple-mobile-web-app-capable` meta tag; removed the `display-mode: standalone` Tailwind variant that didn't match on iOS.
- src/app/globals.css — `html[data-standalone] body { height: 100vh; }` (unlayered so it overrides `h-dvh`). On iOS standalone with `viewport-fit=cover`, `100dvh` is short by the top safe-area inset (47px on a 390×844 phone), while `100vh` is the full screen.
- src/components/AppNav.tsx — phone tab bar bottom padding `max(0.25rem, env(safe-area-inset-bottom) - 1.5rem)`: 10px with a 34px home-indicator inset (was 14px).
- docs/oracle/reports/screens/2026-12-05-phone-bottom-gap-*.png — before/after screenshots.

## Root cause
[Confirmed: production head + src/app/layout.tsx] 9d5469c fixed body height only inside `@media (display-mode: standalone)`. iOS home-screen apps frequently don't match that media query, so the body stayed at `100dvh` = 797px of an 844px screen. The bar sat 47px above the bottom, plus its 14px padding and the button's inner space: 72px from the icon to the screen bottom. Background colours of html and the bar are identical, so it looked like an empty strip. No spacer, footer or main padding below the bar was found.

## Measurements (Playwright WebKit, iPhone 13 390×844, real deck 791112176)
| Case | Body height | Icon to screen bottom |
|---|---|---|
| Before (prod behaviour, 34px inset) | 797 | 72px |
| After, 34px inset | 844 | 21px (10px bar padding + 11px inside the 44px button) |
| After, 0px inset | 844 | 15px |
| Normal Safari (not home screen) | 844 | 15px (unchanged) |

Playwright can't reproduce the real iOS safe-area values or the short-viewport bug, so the inset and the 47px shortfall were injected to simulate them.

## New decisions made (need owner confirmation)
- Keep ~10px between the bottom menu and the screen edge on home-indicator iPhones so taps don't hit the swipe-up bar.

## Assumptions
- iOS sets `navigator.standalone === true` for home-screen apps (documented Apple behaviour).

## Challenges to locked decisions
- none

## Open questions
- If a strip remains on the real phone after the update: swipe the app closed and reopen once; if still there, delete and re-add the home-screen icon (iOS caches some settings at install time).

## Verification
- npm run -s typecheck — pass
- npx eslint src/app/layout.tsx src/components/AppNav.tsx — pass
- npx vitest --run (useReloadOnNewDeploy, middleware, AppNav tests) — 20 passed
- Screenshots: before/after with 34px inset, after with 0px inset
- Not verified on a real iPhone
