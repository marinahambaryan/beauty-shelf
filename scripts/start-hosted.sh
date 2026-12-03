#!/usr/bin/env bash
# Runs the app against the hosted Supabase project instead of the local stack, for testing
# on a phone (Expo Go) or the Simulator. .env.local is ignored for this run only; nothing
# is changed on disk. Uses port 8082 so it can't be mixed up with a local run on 8081.
set -euo pipefail
cd "$(dirname "$0")/.."

URL=$(node -p "require('./eas.json').build.base.env.EXPO_PUBLIC_SUPABASE_URL")
KEY=$(node -p "require('./eas.json').build.base.env.EXPO_PUBLIC_SUPABASE_ANON_KEY")
if [ -z "$URL" ] || [ -z "$KEY" ] || [ "$KEY" = "undefined" ]; then
  echo "Couldn't read the hosted address and key from eas.json." >&2
  exit 1
fi

echo "Starting Beauty Shelf against HOSTED: $URL"
echo "(Settings and the sign-in screen should say: connected to hosted)"
echo

export EXPO_NO_DOTENV=1
export EXPO_PUBLIC_SUPABASE_URL="$URL"
export EXPO_PUBLIC_SUPABASE_ANON_KEY="$KEY"
exec npx expo start --clear --port 8082 "$@"
