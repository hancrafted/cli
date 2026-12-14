#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u3i-heartbeat-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q -- packages
  git clean -qfd packages >/dev/null
}

A=packages/slots/src/pool/admission.impure.ts
POOL='npx vitest run --project slots src/pool/slot-pool.test.ts'
R='operator U3i: a heartbeat or re-queued release error of any kind is ignored, so a defect never crashes a run'

plantswap "$R" 'an uncoded error is rethrown again (SQ6 restored)' "$POOL" $A \
  "function keepRunningOnCoordinationError(): void {}" \
  "function keepRunningOnCoordinationError(error?: unknown): void {
  if (!(error instanceof Error && 'code' in error)) throw error;
}"
plantswap "$R" 'the heartbeat chain has no catch' "$POOL" $A \
  "      .catch(keepRunningOnCoordinationError)
" ""
plantswap "$R" 'the re-queued release has no catch' "$POOL" $A \
  "void withMutex(context.ports, context.root, () => removeHeld(context, record.id)).catch(
          keepRunningOnCoordinationError,
        );" \
  "void withMutex(context.ports, context.root, () => removeHeld(context, record.id));"
plantswap "$R" 'the re-queued release rethrows an uncoded error' "$POOL" $A \
  "void withMutex(context.ports, context.root, () => removeHeld(context, record.id)).catch(
          keepRunningOnCoordinationError,
        );" \
  "void withMutex(context.ports, context.root, () => removeHeld(context, record.id)).catch((error: unknown) => {
          if (!(error instanceof Error && 'code' in error)) throw error;
        });"
plantswap "$R" 'the heartbeat rethrows an uncoded error, the release still swallows' "$POOL" $A \
  "      .catch(keepRunningOnCoordinationError)
" "      .catch((error: unknown) => {
        if (!(error instanceof Error && 'code' in error)) throw error;
      })
"
