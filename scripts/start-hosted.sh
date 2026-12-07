#!/usr/bin/env bash
# Runs the app against the hosted Supabase project instead of the local stack, for testing
# on a phone (Expo Go), the Simulator or the web. Uses port 8082 so it can't be mixed up
# with a local run on 8081.
#
# In development Expo bundles .env.local into the app whatever is set here (EXPO_NO_DOTENV
# included), and its values win. So .env.local is moved aside to .env.local.paused while
# this runs, and put back when it stops (Ctrl+C included). If the Mac crashes mid-run,
# rename .env.local.paused back to .env.local by hand.
set -euo pipefail
cd "$(dirname "$0")/.."

URL=$(node -p "require('./eas.json').build.base.env.EXPO_PUBLIC_SUPABASE_URL")
KEY=$(node -p "require('./eas.json').build.base.env.EXPO_PUBLIC_SUPABASE_ANON_KEY")
if [ -z "$URL" ] || [ -z "$KEY" ] || [ "$KEY" = "undefined" ]; then
  echo "Couldn't read the hosted address and key from eas.json." >&2
  exit 1
fi

# .env.local already pointing at hosted (switched by hand, local kept in .env.local.paused):
# nothing to move, just start.
if [ -e .env.local ] && grep -q "^EXPO_PUBLIC_SUPABASE_URL=$URL" .env.local; then
  echo "Starting Beauty Shelf against HOSTED: $URL (.env.local already points there)"
  echo "(Settings and the sign-in screen should say: connected to hosted)"
  echo
  exec npx expo start --clear --port 8082 "$@"
fi

if [ -e .env.local.paused ]; then
  echo ".env.local.paused already exists: an earlier run didn't finish." >&2
  echo "Rename it back to .env.local (if .env.local isn't there), then run this again." >&2
  exit 1
fi
restore() {
  if [ -e .env.local.paused ]; then mv .env.local.paused .env.local && echo "Put .env.local back."; fi
}
trap restore EXIT INT TERM
if [ -e .env.local ]; then mv .env.local .env.local.paused; fi

echo "Starting Beauty Shelf against HOSTED: $URL"
echo "(Settings and the sign-in screen should say: connected to hosted)"
echo

export EXPO_NO_DOTENV=1
export EXPO_PUBLIC_SUPABASE_URL="$URL"
export EXPO_PUBLIC_SUPABASE_ANON_KEY="$KEY"
npx expo start --clear --port 8082 "$@"
