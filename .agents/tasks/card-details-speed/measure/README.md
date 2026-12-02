# Card details speed: how to re-run the measurements

Everything here is read-only: the scripts only sign in, open a page, click a card name, press Escape, and make GET requests.
Nothing in the app code is changed. The fetch logger (preload.cjs) is loaded with NODE_OPTIONS and only appends lines to a log file.

## Files
- env.sh: paths, the worktree's .env.local, and the Chrome binary. Run `. ./env.sh` first in every shell.
- login.mjs: signs in with LOCAL_AUTO_LOGIN_EMAIL/PASSWORD and writes session.json, which holds the sign-in cookie.
  Delete session.json when you are done. It is git-ignored here.
- lookup.mjs: read-only lookup of the deck ids, the slot id, and Sol Ring's oracle_id used below.
- rtt.mjs: round trip of a trivial read-only query (`ref_cards select name limit 1`, 20 times) from this machine to the hosted database.
- preload.cjs: wraps fetch in the Next server and logs every outgoing call (Supabase REST and auth) to $QLOG as JSON lines.
  The middleware runs in the edge sandbox, so its sign-in check is not logged. It shows up as the ~250 ms gap before the first logged call.
- serve.sh `<prod|dev> <port> <label>`: starts a server from the worktree with the logger, logging to results/<label>.qlog.
- bench.mjs `<base> <label> deck <warmRuns>`: real headless Chrome on Rocco's Secret Sauce. It clicks Sol Ring and measures
  click → window visible (`[data-testid=card-details]`) and click → content ready (tab panel with no "Loading details" skeleton).
  It also records every request made after the click. Each run is a first open, a reopen on the same page, then N fresh page loads.
  (`collection` mode targets /allocation, which is blocked right now, see baseline.md.)
- apibench.mjs `<base> <label> <deck|collection> <runs>`: times the single request each window makes (GET, signed in).
- analyse.mjs / analyse-api.mjs: join the browser/API timings with the server fetch log and print each database call per open.

## Commands used for the BEFORE numbers (2026-11-20)
```
cd /Users/bradknewstubb/Developer/Personal/oracle_app/.agents/tasks/card-details-speed/measure
. ./env.sh && node login.mjs && node lookup.mjs && node rtt.mjs
# production build from the worktree
(cd $WT && npx next build)                      # 17.6 s
./serve.sh prod 3100 prod-api &                 # fresh start = cold
node apibench.mjs http://127.0.0.1:3100 prod collection 6
node apibench.mjs http://127.0.0.1:3100 prod deck 6
node analyse-api.mjs prod collection results/prod-api.qlog
node analyse-api.mjs prod deck results/prod-api.qlog
./serve.sh prod 3100 prod-deck &                # browser run, fresh server
node bench.mjs http://127.0.0.1:3100 prod deck 5 && node analyse.mjs prod deck
# owner's dev server on :3000 (no logger)
node bench.mjs http://localhost:3000 dev3000 deck 3
node apibench.mjs http://localhost:3000 dev3000 collection 6
node apibench.mjs http://localhost:3000 dev3000 deck 4
# live site, read-only GETs; the x-vercel-id header shows the function region
C="$(node -e "const s=require('./session.json');console.log(s.cookies.map(c=>c.name+'='+c.value).join('; '))")"
curl -s -o /dev/null -D - -w "ttfb %{time_starttransfer} total %{time_total}\n" -b "$C" https://oracle-alpha-two.vercel.app/api/decks/790915275/cards/56460/details
# stop: lsof -ti tcp:3100 -sTCP:LISTEN | xargs kill ; rm session.json
```
For the AFTER numbers, rebuild in the worktree and run the same commands. Use the same card (Sol Ring), deck (Rocco's Secret Sauce, slot 56460) and oracle_id.
