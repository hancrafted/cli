#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c7-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

APPLY=packages/init/src/apply
UPDATE=packages/init/src/update
RUN="npx vitest run --project init"
CONFLICTS="$RUN $APPLY/conflicts.test.ts"
SAFETY="$RUN packages/init/src/command/init-safety.test.ts"
RESHAPED="$RUN $UPDATE/update-command.test.ts -t 'another type'"

R1="1 init refuses a JSON value of another type at or above a planned key"
R2="2 update never writes over a JSON value of another type"
R3="3 init judges nothing inside an existing seed only init writes"
R4="4 a removed or rewritten path conflicts whenever it exists, and a block conflict names the block"

plantswap "$R1" "the shape walk is skipped for every file" "$CONFLICTS" "$APPLY/conflicts.pure.ts" "if (document === undefined) return [];" "if (document !== undefined) return [];"
plantswap "$R1" "the same plant seen from the command: init merges over engines and permissions" "$SAFETY" "$APPLY/conflicts.pure.ts" "if (document === undefined) return [];" "if (document !== undefined) return [];"
plantswap "$R1" "a value that is not a list where the plan unions one passes" "$CONFLICTS" "$APPLY/conflicts.pure.ts" "isObject(shipped) || (Array.isArray(shipped) && !Array.isArray(current))" "isObject(shipped)"
plantswap "$R1" "the walk steps past a non-object instead of naming it" "$SAFETY" "$APPLY/conflicts.pure.ts" "if (isObject(shipped) && isObject(current)) return misfitsOf(shipped, current, at);" "if (isObject(shipped)) return isObject(current) ? misfitsOf(shipped, current, at) : [];"
plantswap "$R2" "a write below a non-object replaces it" "$RESHAPED" "$UPDATE/json-pointer.pure.ts" "  if (node !== undefined && !isObject(node)) throw new Error(\`\${at} is not an object, refusing to write below it\`);" "  if (!isObject(node)) return {};"
plantswap "$R2" "an item added to a value that is not a list replaces it" "$RESHAPED" "$UPDATE/inject.pure.ts" "  if (members !== undefined && !Array.isArray(members))
    throw new Error(\`\${locator.path}: \${locator.pointer} is not an array\`);
  return members;" "  return Array.isArray(members) ? members : undefined;"
plantswap "$R3" "in-file parts of an existing seed are judged again" "$SAFETY" "$APPLY/conflicts.pure.ts" " && !inFileOf(part.locator, keptWhole))" ")"
plantswap "$R3" "a seed that another action edits is dropped too" "$CONFLICTS" "$APPLY/conflicts.pure.ts" "!edited.has(action.path)" "true"
plantswap "$R4" "a file a command rewrites is judged by the command line text" "$CONFLICTS" "$APPLY/conflicts.pure.ts" "  const occupied = occupiedOf(actions).flatMap(({ path, say }) => (existingAt(path).kind === 'missing' ? [] : [say]));" "  const occupied = occupiedOf(actions).flatMap(({ path, say }) => { const found = existingAt(path); return found.kind === 'missing' || (found.kind === 'text' && found.text === 'node setup') ? [] : [say]; });"
plantswap "$R4" "a differing block reads as the file existing" "$SAFETY" "$APPLY/conflicts.pure.ts" "  if (locator.kind === 'block') {" "  if (locator.kind === 'block' && locator.path === 'never') {"
