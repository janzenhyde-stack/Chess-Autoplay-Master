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
xcrun simctl bootstatus "$DEVICE" -b > /dev/null
xcrun simctl install "$DEVICE" "$APP"

# The app's own saved data. "defaults" inside the simulator uses a different file.
SAVED="$(xcrun simctl get_app_container "$DEVICE" $ID data)/Library/Preferences/$ID.plist"
mkdir -p "$(dirname "$SAVED")"
python3 - "$SAVED" <<'PY'
import json, plistlib, sys
settings = {'autoStart': True, 'elo': 400, 'moveTimeMs': 50, 'showMoveMs': 0, 'startPage': 'home'}
plistlib.dump({'CapacitorStorage.settings': json.dumps(settings)}, open(sys.argv[1], 'wb'))
PY
xcrun simctl launch "$DEVICE" $ID
GAMES=0
for _ in $(seq 1 60); do
  sleep 5
  GAMES=$(python3 - "$SAVED" <<'PY'
import json, plistlib, sys
try:
    print(len(json.loads(plistlib.load(open(sys.argv[1], 'rb')).get('CapacitorStorage.games', '[]'))))
except Exception:
    print(0)
PY
)
  [ "$GAMES" -ge 2 ] && break
done
mkdir -p simulator
xcrun simctl io "$DEVICE" screenshot simulator/iphone.png
echo "Finished games on the iPhone simulator: $GAMES"

# Keeps the newest picture on a branch of its own, so it can be looked at without downloading the build.
if [ -n "${CI:-}" ]; then
  TREE=$(printf '100644 blob %s\tiphone.png\n' "$(git hash-object -w simulator/iphone.png)" | git mktree)
  COMMIT=$(git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit-tree "$TREE" -m "iPhone simulator, $GAMES games finished")
  git push -f origin "$COMMIT:refs/heads/simulator-screenshot" || true
fi

if [ "$GAMES" -lt 2 ]; then
  python3 -c "import plistlib,sys; print(str(plistlib.load(open(sys.argv[1],'rb')))[:1500])" "$SAVED" || true
  xcrun simctl spawn "$DEVICE" log show --last 6m --style compact --predicate 'process == "App"' | grep -iE 'error|fail|⚡|wasm|worker' | tail -40 || true
  exit 1
fi
