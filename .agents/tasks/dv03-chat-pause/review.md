# In-app AI chat paused behind one switch (DV-03)

The change adds `isAiChatEnabled()` in `src/lib/ai-chat-switch.ts`, which is the only reader of `NEXT_PUBLIC_AI_CHAT_ENABLED`. Anything other than the exact string `true` means paused. Eleven AI routes return a 503 "paused" answer as their first statement. The Oracle top-bar button, the side panel mount, "Chat about this", "Help me find one", the Explore chat card, and the Brew Deck link are hidden, and `/new-deck` redirects to `/explore`. No chat code is deleted. Deck Strategy, left-rail, Picklist, decisions.md and status.md are untouched, and there are no database changes. Watch for: no test covers the `/new-deck` redirect, `NewDeckModal` or `MobileHeader` (confirmed); the switch is build-time, so flipping it needs a redeploy (confirmed, documented in the report).

**Verdict**: APPROVED

## High-level view

One helper holds the switch. Screens call it to hide entry points. Routes call `aiChatPausedResponse()` before auth, database or any AI client, so a paused route makes no outbound call. The side panel is not mounted while paused. The chat context also ignores open, toggle, the Cmd+Shift+O shortcut and send, which covers auto-open paths such as Explore and `/decks/new`.

Every route that constructs an Anthropic or Gemini client, or calls `createProviderAdapter`, carries the guard. The remaining AI-capable code is `provider-factory`, the adapters (only reachable from guarded routes) and `scripts/distill-single-commander.ts`. The script is a manual script and the report lists it as intentionally left. The connector and card-data jobs are not touched.

Layout holds up with entry points gone. The top-bar button is conditionally rendered, so neighbours close up. The Explore spacing class is dropped along with the card. `OracleSidebar` is passed `null`, and the panel slot is an empty `contents` div. The deck page tab bar is unchanged, and `DeckChatTab` and `OracleChat` are not mounted anywhere (confirmed by grep).

The report follows the AGENTS.md format: it has the status, task, owner summary, changed files, decisions, assumptions, challenges, open questions and verification. It also has plain-words instructions for switching the chat back on, and a 3-minute check with six steps. The commit message records full vitest, typecheck and lint results, and I did not re-run them.

<details>
<summary>Issues (3)</summary>

1. **No redirect test (confirmed)**: nothing proves `/new-deck` redirects to `/explore` while paused, or renders normally when on. Add a small layout test.
2. **NewDeckModal and MobileHeader untested (confirmed)**: the "Help me find one" and "Brew Deck" hiding has no paused/on test, although the report lists these as covered entry points. Non-blocking.
3. **Redirect hides route-level resume (possible)**: the draft tiles link to `/new-deck?resume=…` but are mounted nowhere, so this is a non-issue today. The report notes it.

</details>

<details>
<summary>Details</summary>

## Switch placement and build-time reading

The reference is a literal `process.env.NEXT_PUBLIC_…`, so browser code inlines it. Server routes read the same inlined value. That means a single setting and one redeploy, which matches the owner's "one switch" and the "default PAUSED" requirement because a missing value pauses. A runtime-only switch would be more flexible but would need a second variable, and this design avoids that.

## Route guards

Each of the 11 routes puts the guard before `requireAuth`, so an old open tab gets 503 `{error:'paused'}` with no database or outbound traffic. The `paused` string meets the "plain paused answer" wording. The tests assert zero AI client constructions and zero `fetch` calls when paused, and that the routes are not refused when on. `src/test/setup.ts` defaults the switch to on, so the existing 3903 tests keep exercising the old behaviour, and paused tests use `vi.stubEnv`.

## Not tested

The `/new-deck` layout redirect, the `NewDeckModal` option and the `MobileHeader` link have no paused tests.

</details>

<details>
<summary>File map</summary>

Full diff: `git diff main...HEAD` in the dv03-chat-pause worktree.

- src/lib/ai-chat-switch.ts: new single switch and paused response
- 11 route files under src/app/api: first-line refusal
- src/app/layout.tsx, TopNav, OracleContext, HealthStrip, explore page, NewDeckModal, MobileHeader: entry points hidden
- src/app/new-deck/layout.tsx: redirect while paused
- src/test/setup.ts: switch on by default in tests
- three new test files: switch, UI and context
- the report in docs/oracle/reports

</details>
