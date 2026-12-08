#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
revision=$(git rev-parse HEAD)
project=$(jq -er '.projects.default' .firebaserc)
rules_file=$(jq -er '.firestore.rules' firebase.json)

for host in findthebabies.org www.findthebabies.org; do
  published=$(curl -fsSL --max-time 20 "https://$host/version.txt")
  if [[ "$published" != "$revision" ]]; then
    echo "$host serves $published, expected $revision" >&2
    exit 1
  fi
  echo "$host serves $revision"
done

token=$(gcloud auth print-access-token)
api=https://firebaserules.googleapis.com/v1
ruleset=$(curl -fsS --max-time 20 -H "Authorization: Bearer $token" \
  "$api/projects/$project/releases/cloud.firestore" | jq -er '.rulesetName')
if [[ "$ruleset" != "projects/$project/rulesets/"* ]]; then
  echo "Unexpected Firestore ruleset resource" >&2
  exit 1
fi

live_rules=$(curl -fsS --max-time 20 -H "Authorization: Bearer $token" \
  "$api/$ruleset" | jq -ce '.source.files | if length == 1 then .[0].content else error("Expected one rules source file") end')
expected_rules=$(git show "HEAD:$rules_file" | jq -Rs .)
if [[ "$live_rules" != "$expected_rules" ]]; then
  echo "Live Firestore rules differ from $rules_file at $revision" >&2
  exit 1
fi
echo "Live Firestore rules match $rules_file at $revision"
