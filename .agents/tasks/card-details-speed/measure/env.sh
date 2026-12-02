# Source me. Paths for the measurement kit.
export WT=/Users/bradknewstubb/Developer/Personal/oracle_app/.worktrees/card-details-speed
export KIT=/Users/bradknewstubb/Developer/Personal/oracle_app/.agents/tasks/card-details-speed/measure
export NODE_PATH=$WT/node_modules
set -a; . $WT/.env.local; set +a
export CHROME=$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell
