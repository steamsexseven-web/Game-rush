#!/bin/bash
cd /home/user/island
export LD_LIBRARY_PATH=/home/user/chromelibs/usr/lib/x86_64-linux-gnu:/home/user/chromelibs/lib/x86_64-linux-gnu
npx vite preview --port 4173 --strictPort > /home/user/prev.log 2>&1 &
SRV=$!
for i in $(seq 1 20); do curl -s -o /dev/null http://localhost:4173/ && break; sleep 0.5; done
PHASE=$1 Q=${2:-medium} timeout 52 node tests/e2e/playthrough.mjs 2>&1 | grep -v "^    at"
kill $SRV 2>/dev/null
