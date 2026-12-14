#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
OUT=.audit/u3i-heartbeat-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q -- packages
  git clean -qfd packages >/dev/null
}
swap() {
  python3 -c '
import sys
path, old, new = sys.argv[1:4]
text = open(path).read()
if old not in text:
    sys.exit("plant target missing: " + old)
open(path, "w").write(text.replace(old, new, 1))
' "$1" "$2" "$3"
}
plant() {
  local rule="$1" what="$2" check="$3" file="$4" old="$5" new="$6"
  bash -c "$check" >/dev/null 2>&1; local clean=$?
  swap "$file" "$old" "$new" || { revert; printf '%s\t%s\t%s\t%s\t-\tTARGET-MISSING\n' "$rule" "$what" "$check" "$clean" | tee -a "$OUT"; return; }
  bash -c "$check" >/dev/null 2>&1; local planted=$?
  revert
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$v" | tee -a "$OUT"
}

A=packages/slots/src/pool/admission.impure.ts
POOL='npx vitest run --project slots src/pool/slot-pool.test.ts'
R='operator U3i: a heartbeat or re-queued release error of any kind is ignored, so a defect never crashes a run'

plant "$R" 'an uncoded error is rethrown again (SQ6 restored)' "$POOL" $A \
  "function keepRunningOnCoordinationError(): void {}" \
  "function keepRunningOnCoordinationError(error?: unknown): void {
  if (!(error instanceof Error && 'code' in error)) throw error;
}"
plant "$R" 'the heartbeat chain has no catch' "$POOL" $A \
  "      .catch(keepRunningOnCoordinationError)
" ""
plant "$R" 'the re-queued release has no catch' "$POOL" $A \
  "void withMutex(context.ports, context.root, () => removeHeld(context, record.id)).catch(
          keepRunningOnCoordinationError,
        );" \
  "void withMutex(context.ports, context.root, () => removeHeld(context, record.id));"
plant "$R" 'the re-queued release rethrows an uncoded error' "$POOL" $A \
  "void withMutex(context.ports, context.root, () => removeHeld(context, record.id)).catch(
          keepRunningOnCoordinationError,
        );" \
  "void withMutex(context.ports, context.root, () => removeHeld(context, record.id)).catch((error: unknown) => {
          if (!(error instanceof Error && 'code' in error)) throw error;
        });"
plant "$R" 'the heartbeat rethrows an uncoded error, the release still swallows' "$POOL" $A \
  "      .catch(keepRunningOnCoordinationError)
" "      .catch((error: unknown) => {
        if (!(error instanceof Error && 'code' in error)) throw error;
      })
"
