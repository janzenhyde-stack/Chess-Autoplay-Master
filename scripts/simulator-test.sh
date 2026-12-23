#!/bin/bash
# Installs the app on an iPhone simulator, lets it play by itself, and checks that it finished real games.
set -euo pipefail
APP="$1"
ID=com.chessautoplaymaster.app
DEVICE=$(xcrun simctl list devices available -j | python3 -c "
import json, sys
phones = [d for runtime, devices in json.load(sys.stdin)['devices'].items() if 'iOS' in runtime for d in devices if d['name'].startswith('iPhone')]
print(phones[-1]['udid'])")
xcrun simctl boot "$DEVICE" || true
xcrun simctl bootstatus "$DEVICE" -b
xcrun simctl install "$DEVICE" "$APP"
xcrun simctl spawn "$DEVICE" defaults write $ID CapacitorStorage.settings -string '{"autoStart":true,"elo":400,"moveTimeMs":50,"showMoveMs":0,"startPage":"home"}'
xcrun simctl launch "$DEVICE" $ID
GAMES=0
for _ in $(seq 1 40); do
  sleep 5
  SAVED=$(xcrun simctl spawn "$DEVICE" defaults read $ID CapacitorStorage.games 2>/dev/null || true)
  GAMES=$(echo "$SAVED" | { grep -o 'averageEval' || true; } | wc -l | tr -d ' ')
  [ "$GAMES" -ge 2 ] && break
done
mkdir -p simulator
xcrun simctl io "$DEVICE" screenshot simulator/iphone.png
[ "$GAMES" -ge 2 ] || xcrun simctl spawn "$DEVICE" defaults read $ID | cut -c1-1500 || true
echo "Finished games on the iPhone simulator: $GAMES"
[ "$GAMES" -ge 2 ]
