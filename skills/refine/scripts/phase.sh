#!/usr/bin/env bash
set -eu

[ $# -eq 1 ] || { echo "Usage: bash scripts/phase.sh <session-dir>" >&2; exit 2; }
session=$1

phase=source
next="Fetch the Source through the Tracker contract and write source.md"
for entry in \
  "source.md|source|Run the Calibration phase and write calibration.md" \
  "calibration.md|calibration|Run the Intent phase and write intent.md" \
  "intent.md|intent|Run the Explore phase and write explore.md" \
  "explore.md|explore|Run the Spec phase: take the Template from the workflow and the ticket type, fill the Must-haves, write spec.md" \
  "spec.md|spec|Run the coverage check and the Review, then publish through the Tracker contract" \
  "published.md|published|Run the optional Evolve phase: propose profile changes and learnings, write evolve.md" \
  "evolve.md|evolve|Nothing: the Session is done"; do
  file=${entry%%|*}
  rest=${entry#*|}
  if [ -f "$session/$file" ]; then
    phase=${rest%%|*}
    next=${rest#*|}
  fi
done

echo "Phase: $phase"
echo "Next: $next"
