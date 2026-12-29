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
  # D'abord sans pilote : la page seule, comme si on touchait un lien
  (cd .. && python3 -m http.server 8098 >/dev/null 2>&1) & W=$!; sleep 2; xcrun simctl openurl "$ID" "http://localhost:8098/"; for k in 1 2 3 4; do sleep 20; xcrun simctl io "$ID" screenshot "$SORTIE/seul-$k.png" 2>/dev/null; done; kill $W
  sudo safaridriver --enable; safaridriver -p 4444 & P=$!; sleep 3
  node essai.js simu; R=$?; xcrun simctl io "$ID" screenshot "$SORTIE/ecran-final.png" 2>/dev/null; kill $P; ls -t ~/Library/Logs/DiagnosticReports 2>/dev/null | head -8; exit $R
fi
