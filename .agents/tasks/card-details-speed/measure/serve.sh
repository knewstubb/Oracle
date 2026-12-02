#!/bin/zsh
# usage: serve.sh <prod|dev> <port> <label>   -- starts a server from the worktree with the fetch logger; logs to results/<label>.qlog
. /Users/bradknewstubb/Developer/Personal/oracle_app/.agents/tasks/card-details-speed/measure/env.sh
mkdir -p $KIT/results; rm -f $KIT/results/$3.qlog
export QLOG=$KIT/results/$3.qlog NODE_OPTIONS="--require $KIT/preload.cjs"
cd $WT
if [ "$1" = prod ]; then exec npx next start -p $2; else exec npx next dev -p $2; fi
