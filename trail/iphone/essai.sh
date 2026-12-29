#!/bin/bash
# bash essai.sh webkit|simu (simu : sur un Mac)
cd "$(dirname "$0")"; mkdir -p "$SORTIE"
if [ "$1" = webkit ]; then
  D=$(mktemp -d); (cd "$D" && npm init -y >/dev/null && npm i playwright@1.56.1 >/dev/null 2>&1 && npx playwright install --with-deps webkit 2>&1 | tail -1)
  NODE_PATH="$D/node_modules" node essai.js webkit
else
  xcrun simctl list devices available | grep iPhone | head -12
  ID=$(xcrun simctl list devices available | grep 'iPhone 1[4-9]' | head -1 | grep -oE '[0-9A-F-]{36}'); echo "choisi : $ID"
  xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b | tail -1
  # D'abord sans pilote, du plus simple au plus complet : 1 triangle, 2 carte plate, 3 carte en relief, puis le site
  (cd .. && python3 -m http.server 8098 >/dev/null 2>&1) & W=$!; sleep 2; RAP=~/Library/Logs/DiagnosticReports
  for u in iphone/temoins/1.html iphone/temoins/2.html iphone/temoins/3.html index.html; do
    n=$(basename $u .html); A=$(ls $RAP 2>/dev/null | grep -c 'WebKit\|Metal'); xcrun simctl openurl "$ID" "http://localhost:8098/$u"; sleep 35; xcrun simctl io "$ID" screenshot "$SORTIE/seul-$n.png" 2>/dev/null
    echo "    témoin $n : $(($(ls $RAP 2>/dev/null | grep -c 'WebKit\|Metal') - A)) plantages graphiques"
  done; kill $W
  for k in SimMetalHost WebKit.GPU; do f=$(ls -t $RAP/*$k* 2>/dev/null | head -1); [ -n "$f" ] && python3 - "$f" <<'P'
import json,sys
t=open(sys.argv[1]).read().split('\n',1); d=json.loads(t[1]); print('    RAPPORT', json.loads(t[0]).get('app_name'), d.get('exception'), d.get('termination'), json.dumps(d.get('asi'))[:600])
for f in d['threads'][d.get('faultingThread',0)]['frames'][:14]: print('      ', d['usedImages'][f['imageIndex']].get('name'), f.get('symbol'))
P
  done
  sudo safaridriver --enable; safaridriver -p 4444 & P=$!; sleep 3
  node essai.js simu; R=$?; xcrun simctl io "$ID" screenshot "$SORTIE/ecran-final.png" 2>/dev/null; kill $P; ls -t ~/Library/Logs/DiagnosticReports 2>/dev/null | head -8; exit $R
fi
