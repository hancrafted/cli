#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6ab-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

INIT="npx vitest run --project init packages/init/src/command/init-existing.test.ts"
D=packages/init/src/detect/detect.impure.ts
F=packages/init/src/detect/facts.pure.ts
H=packages/init/src/command/hooks-path.pure.ts

R1="U6ab init below the root refuses husky when the root has a .husky folder"
R2="U6ab init below the root refuses husky when the root prepare script runs husky"
R3="U6ab a root prepare that runs husky for this folder is no conflict"
R4="U6ab init at the repository root reports no declared root husky"
R5="U6ab the conflict names what the root declares and why one husky folder per repository stops the other's hooks"

plantswap "$R1" "detection ignores the root .husky folder" "$INIT" "$D" "const hasHusky = ports.fs.kindOf(husky as AbsolutePath, true) === 'directory';" "const hasHusky = false;"
plantswap "$R2" "detection ignores the root prepare script" "$INIT" "$F" "  const target = huskyRunTarget(prepare);
  return target === undefined ? undefined : { prepare, target };" "  return undefined;"
plantswap "$R3" "husky app/.husky counts as a conflict" "$INIT" "$F" "  if (run?.target === \`\${folder}/\${DEFAULT_HUSKY_FOLDER}\`) return undefined;
" ""
plantswap "$R4" "detection runs at the repository root too" "$INIT" "$D" "  if (folder === '') return undefined;
  const husky = join(root, HUSKY_FOLDER);" "  const husky = join(root, HUSKY_FOLDER);"
plantswap "$R5" "the conflict drops the root's reason" "$INIT" "$H" "the root of this repository declares husky with \${declares}; " ""
