#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
OUT=.audit/u3i-fix-init-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q HEAD -- packages
  git clean -qfd packages >/dev/null
}

INIT='npx vitest run --project init'
HOST='npx vitest run --project host'
I=packages/init/src
H=packages/host/src/lib

plantswap 'R8 link type wiring' 'a link to a file is a junction again' "$HOST" \
  $H/node-fs.impure.ts 'symlink(target, path, linkTypeOf(targetIsDirectory));' "symlink(target, path, 'junction');"
plantswap 'R8 link type wiring' 'a link to a directory is a file link' "$HOST" \
  $H/node-fs.impure.ts 'symlink(target, path, linkTypeOf(targetIsDirectory));' "symlink(target, path, 'file');"
plantswap 'R10 signal reaches the handler' 'the node host reports every signal as SIGINT' "$HOST" \
  $H/node-machine.impure.ts '[signal, () => handler(signal)] as const' "[signal, () => handler('SIGINT')] as const"
plantswap 'R10 signal reaches the handler' 'the memory host ignores the signal it is given' "$HOST" \
  $H/memory-ports.impure.ts "interrupts.forEach((handler) => handler(signal))" "interrupts.forEach((handler) => handler('SIGINT'))"
plantswap 'R10 log order' 'a command step logs before it checks for the interrupt' "$INIT" \
  $I/apply/apply-commands.impure.ts "  if (session.interrupted()) throw new Error('interrupted');
  session.log(line);" "  session.log(line);
  if (session.interrupted()) throw new Error('interrupted');"
plantswap 'R10 exit code' 'SIGINT exits 3 again' "$INIT" \
  $I/command/init-command.impure.ts '{ SIGINT: 130, SIGTERM: 143 }' '{ SIGINT: 3, SIGTERM: 143 }'
plantswap 'R10 exit code' 'SIGTERM exits 130 like SIGINT' "$INIT" \
  $I/command/init-command.impure.ts '{ SIGINT: 130, SIGTERM: 143 }' '{ SIGINT: 130, SIGTERM: 130 }'
plantswap 'R10 exit code' 'an interrupt exits 3 like a failure' "$INIT" \
  $I/command/init-command.impure.ts 'return error instanceof Interrupted ? EXIT_ON_SIGNAL[error.signal] : 3;' 'return 3;'
plantswap 'R10 wording' 'the interrupt message doubles init again' "$INIT" \
  $I/command/init-command.impure.ts '`stopped by ${signal}. ${RESTORED}`' '`init was interrupted. ${RESTORED}`'
plantswap 'R10 wording' 'the interrupt message tells the user to fix the cause' "$INIT" \
  $I/command/init-command.impure.ts '`stopped by ${signal}. ${RESTORED}`' '`stopped by ${signal}. ${RESTORED} Fix the cause and run init again.`'
plantswap 'R10 wording' 'an interrupt with a failed restore claims the project is back' "$INIT" \
  $I/command/init-command.impure.ts 'restoreFailed === undefined ? `stopped by ${signal}. ${RESTORED}`' 'restoreFailed !== "" ? `stopped by ${signal}. ${RESTORED}`'
plantswap 'F8 npm placeholders' 'main index.js is no npm placeholder' "$INIT" \
  $I/plan/npm-placeholders.pure.ts "{ type: 'commonjs', main: 'index.js' }" "{ type: 'commonjs' }"
plantswap 'F8 npm placeholders' 'placeholders are named in a project that holds JavaScript' "$INIT" \
  $I/plan/npm-placeholders.pure.ts '  if (javaScriptFiles) return {};
' ''
plantswap 'F8 npm placeholders' 'the plan never finds a JavaScript file' "$INIT" \
  $I/plan/plan-harness.impure.ts 'npmPlaceholdersOf(manifestOf(ports.fs, cwd), holdsJavaScript(ports.fs, cwd))' 'npmPlaceholdersOf(manifestOf(ports.fs, cwd), false)'
plantswap 'F8 npm placeholders' 'the package.json merge carries no replaced values' "$INIT" \
  $I/plan/build-plan.pure.ts "return { kind: 'mergeJson', path: 'package.json', patch, ...replacing };" "return { kind: 'mergeJson', path: 'package.json', patch };"
plantswap 'F8 old -> new' 'the plan line names a replaced key without its values' "$INIT" \
  $I/plan/summary.pure.ts '(Object.hasOwn(replacing, key) ? `${was(key)}${show(patch[key])}` : key)' 'key'
plantswap 'F8 old -> new' 'the plan line omits a removed key' "$INIT" \
  $I/plan/summary.pure.ts 'return [...set, ...removed.map((key) => `${was(key)}removed`)];' 'return set;'
plantswap 'F8 stale main' 'apply keeps a key the merge removes' "$INIT" \
  $I/plan/json-merge.pure.ts 'JSON.stringify(without(mergeObjects(base, patch), removed), null, 2)' 'JSON.stringify(mergeObjects(base, patch), null, 2)'
plantswap 'F8 conflicts' 'a replaced key is no conflict whatever the file holds now' "$INIT" \
  $I/apply/conflicts.pure.ts 'Object.hasOwn(replacing, path) && show(replacing[path]) === show(current);' 'Object.hasOwn(replacing, path);'
plantswap 'F8 conflicts' 'the conflict check ignores the replaced values' "$INIT" \
  $I/apply/conflicts.pure.ts 'Object.hasOwn(replacing, path) && show(replacing[path]) === show(current);' 'false && show(current) === "";'
plantswap 'E14 block names' 'the plan line drops the block name' "$INIT" \
  $I/plan/summary.pure.ts "const name = action.name === undefined ? '' : \` \${action.name}\`;" "const name = '';"
