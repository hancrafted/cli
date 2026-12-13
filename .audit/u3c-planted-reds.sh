#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
OUT=.audit/u3c-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q -- packages package.json harness.config.json .archgate .claude .husky scripts vitest.config.ts vitest.slow.config.ts .fallowrc.json .oxlintrc.json
  git clean -qfd packages scripts .archgate .claude/rules >/dev/null
}
BASELINES=$(mktemp -d)
baseline() {
  local key; key=$(printf '%s' "$1" | md5 -q)
  [ -f "$BASELINES/$key" ] || { bash -c "$1" >/dev/null 2>&1; echo $? > "$BASELINES/$key"; }
  cat "$BASELINES/$key"
}
plant() {
  local rule="$1" what="$2" check="$3" doit="$4"
  [ -z "${ONLY_PLANT:-}" ] || [[ "$what" == *"$ONLY_PLANT"* ]] || return 0
  local clean; clean=$(baseline "$check")
  if ! bash -c "$doit" >/dev/null 2>&1; then
    revert
    printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "-" "PLANT-MISSING" | tee -a "$OUT"
    return 0
  fi
  local log; log=$(bash -c "$check" 2>&1); local planted=$?
  revert
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  local failed; failed=$(printf '%s' "$log" | grep -o 'FAIL in [a-z, -]*' | head -1)
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$v${failed:+ ($failed)}" | tee -a "$OUT"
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
export -f swap
plantswap() { export PLANT_FILE="$4" PLANT_OLD="$5" PLANT_NEW="$6"; plant "$1" "$2" "$3" 'swap "$PLANT_FILE" "$PLANT_OLD" "$PLANT_NEW"'; }

TS='npx tsc -p tsconfig.json'; AG='npx archgate check'; FA='npx fallow dead-code'; LI='npx oxlint --type-aware'; G='npm run -s gate'
INIT='npx vitest run --project init'; HOST='npx vitest run --project host'
GEN='npm run -s gen:embedded:check'; PARITY='npm run -s build:bin && npm run -s parity:init'; SMOKE='npm run -s build:bin && npm run -s smoke:bin'
I=packages/init/src; IT=$I/integrations; H=packages/host/src; TABLE=packages/cli/src/embedded.generated.ts
ALLOW=scripts/parity-init.allowlist.json

plant '3 package edge' 'init imports the adr command, not its contract (fallow)' "$FA" "printf \"import { createAdrCommand } from '@hancrafted/adr';\nexport const plantedAdr = createAdrCommand;\n\" >> $I/index.ts"
plant '3 package edge' 'init imports the adr command, not its contract (gate)' "$G" "printf \"import { createAdrCommand } from '@hancrafted/adr';\nexport const plantedAdr = createAdrCommand;\n\" >> $I/index.ts"
plant '3 package edge' 'init imports the verify command, not its contract (fallow)' "$FA" "printf \"import { createVerifyCommand } from '@hancrafted/verify';\nexport const plantedVerify = createVerifyCommand;\n\" >> $I/index.ts"
plant '3 package edge' 'init reaches an adr internal by a relative path (fallow)' "$FA" "printf \"import { desire } from '../../adr/src/sync/desire.pure.ts';\nexport const plantedDesire = desire;\n\" >> $I/plan/summary.pure.ts"
plant '3 package edge' 'init zone allows host (ARCH-003 rule)' "$AG" "node -e \"const fs=require('fs');const h=JSON.parse(fs.readFileSync('harness.config.json'));h.zoneGlobs.init.allow.push('host');fs.writeFileSync('harness.config.json',JSON.stringify(h,null,2)+'\n')\""
plant '3 package edge' 'init depends on host in dependencies (ARCH-003 rule)' "$AG" "node -e \"const fs=require('fs');const p=JSON.parse(fs.readFileSync('packages/init/package.json'));p.dependencies['@hancrafted/host']='*';fs.writeFileSync('packages/init/package.json',JSON.stringify(p,null,2)+'\n')\""
plant '3 package edge' 'init depends on markdown in dependencies (ARCH-003 rule)' "$AG" "node -e \"const fs=require('fs');const p=JSON.parse(fs.readFileSync('packages/init/package.json'));p.dependencies['@hancrafted/markdown']='*';fs.writeFileSync('packages/init/package.json',JSON.stringify(p,null,2)+'\n')\""

plant '1 builtin import outside host' 'init imports a Node builtin (oxlint)' "$LI" "printf \"import { readFileSync } from 'node:fs';\nexport const plantedRead = readFileSync;\n\" >> $I/detect/detect.impure.ts"
plant '1 builtin import outside host' 'init imports a Node builtin (gate)' "$G" "printf \"import { readFileSync } from 'node:fs';\nexport const plantedRead = readFileSync;\n\" >> $I/detect/detect.impure.ts"
plant '1 builtin import outside host' 'init imports a bare builtin specifier' "$LI" "printf \"import { spawnSync } from 'child_process';\nexport const plantedSpawn = spawnSync;\n\" >> $I/apply/apply-commands.impure.ts"
plant '2 no process global outside host' 'init sets process.exitCode' "$LI" "printf 'export const plantedExit = () => { process.exitCode = 1; };\n' >> $I/command/init-command.impure.ts"
plant '2 no process global outside host' 'init writes through console' "$LI" "printf 'export const plantedLog = () => console.log(1);\n' >> $I/command/init-command.impure.ts"
plant 'clack only in src/prompt' 'init imports @clack/prompts outside src/prompt' "$LI" "printf \"import { note } from '@clack/prompts';\nexport const plantedNote = note;\n\" >> $I/command/init-command.impure.ts"

plant '8 pure file reads no clock' 'Date.now in an init pure file (archgate)' "$AG" "printf 'export const plantedNow = () => Date.now();\n' >> $I/plan/summary.pure.ts"
plant 'HMOD-003 exported types in .types files' 'an exported interface in an init impure file' "$AG" "printf 'export interface PlantedShape { readonly planted: true }\n' >> $I/detect/detect.impure.ts"
plant 'HMOD-002 root files are entry points' 'a classified file at the init src root' "$AG" "printf 'export const planted = 1;\n' > $I/stray.pure.ts"
plant 'HMOD-002 files are classified' 'an unclassified file in an init module' "$AG" "printf 'export const planted = 1;\n' > $I/plan/helpers.ts"
plant '15 unused exports' 'an unused export in init' 'npx knip' "printf 'export const plantedUnused = 1;\n' >> $I/plan/summary.pure.ts"
plant '17 every command is registered' 'init dropped from the command table' "$TS" "sed -i '' \"/  init: ({ ports }) =>/d\" packages/cli/src/lib/compose.impure.ts"

plantswap 'U3c generated hooks' 'generated pre-commit without --from-hook' "$INIT" $IT/husky-template.pure.ts "verifyCommand('commit', '--from-hook')" "verifyCommand('commit')"
plantswap 'U3c generated hooks' 'generated pre-push without --from-hook' "$INIT" $IT/husky-template.pure.ts "verifyCommand('push', '--from-hook')" "verifyCommand('push')"
plantswap 'U3c generated hooks' 'generated pre-commit calls npm run' "$INIT" $IT/husky-template.pure.ts "\`\${verifyCommand('commit', '--from-hook')}\\n\`" "'npm run -s verify:commit\\n'"
plantswap 'U3c generated vitest' 'the unit config drops the test timeout scale' "$INIT" $IT/vitest-template.pure.ts 'testTimeout: Math.round(5_000 * timeoutScale),' 'testTimeout: 5_000,'
plantswap 'U3c generated vitest' 'the lane configs drop the hook timeout scale' "$INIT" $IT/vitest-template.pure.ts 'hookTimeout: Math.round(10_000 * timeoutScale),' 'hookTimeout: 10_000,'
plantswap 'U3c generated vitest' 'the lane configs drop the test timeout scale' "$INIT" $IT/vitest-template.pure.ts 'testTimeout: Math.round(30_000 * timeoutScale),' 'testTimeout: 30_000,'
plantswap 'U3c generated vitest' 'the scale module reads another variable' "$INIT" $IT/vitest-template.pure.ts 'env.${TIMEOUT_SCALE_VARIABLE}' 'env.TIMEOUT_SCALE'
plantswap 'U3c generated vitest' 'the scale is not capped' "$INIT" $IT/vitest-template.pure.ts 'return Math.min(scale, MAXIMUM_TIMEOUT_SCALE);' 'return scale;'
plantswap 'U3c generated vitest' 'the mutation runner config drops the scale' "$INIT" $IT/mutation-template.pure.ts 'testTimeout: Math.round(30_000 * timeoutScale)' 'testTimeout: 30_000'
plantswap 'U3c generated vitest' 'the scale module is not written' "$INIT" $IT/vitest.pure.ts "{ kind: 'writeFile', path: 'vitest.timeout-scale.ts', contents: vitestTimeoutScale(), overwrite: true }," ''
plantswap 'U3c generated scripts' 'the verify script calls the plan verify' "$INIT" $IT/verify.pure.ts "verify: verifyCommand('all')" "verify: 'hancrafted verify verify'"
plantswap 'U3c generated scripts' 'check:docs calls mh' "$INIT" $IT/markdown-harness-template.pure.ts "const runs = ['hancrafted markdown check'];" "const runs = ['mh check'];"
plantswap 'U3c generated scripts' 'test:mutation calls the old subcommand' "$INIT" $IT/mutation.pure.ts "'test:mutation': mutationCommand()" "'test:mutation': 'typescript-ai-harness mutation'"
plantswap 'U3c generated scripts' 'the claude allowlist names the old binary' "$INIT" $IT/claude-settings-template.pure.ts "'Bash(hancrafted verify*)'," "'Bash(typescript-ai-harness verify*)',"
plantswap 'U3c generated slots' 'slots default on in the seeded config' "$INIT" $IT/build-plan.pure.ts '"slots": "off",' '"slots": "on",'
plantswap 'U3c generated slots' 'the binary version pin is not seeded' "$INIT" $IT/build-plan.pure.ts '  "hancraftedVersion": ${JSON.stringify(version)}' '  "hancraftedVersionOff": ${JSON.stringify(version)}'
plantswap 'U3c generated CI' 'the archgate job setup drops the install step' "$INIT" $IT/github-ci-steps.pure.ts '    ...INSTALL_HANCRAFTED,
  ];' '  ];'
plantswap 'U3c generated CI' 'a CI job runs on windows-latest' "$INIT" $IT/github-ci-workflow.pure.ts "'runs-on: ubuntu-latest'," "'runs-on: windows-latest',"
plantswap 'U3c generated CI' 'the install step downloads the darwin asset' "$INIT" $IT/github-ci-steps.pure.ts "'hancrafted-linux-x64'" "'hancrafted-darwin-arm64'"
plantswap 'U3c generated CI' 'the CI runs the old harness package' "$INIT" $IT/github-ci-workflow.pure.ts "\`  run: \${verifyCommand('static')}\`" "'  run: npx typescript-ai-harness verify static'"
plantswap 'U3c skill scripts' 'the commit-msg hook is not written' "$INIT" $IT/skills.pure.ts "{ kind: 'writeFile', path: COMMIT_MSG_HOOK_FILE, contents: COMMIT_MSG_HOOK, overwrite: true }," ''
plantswap 'U3c skill scripts' 'the commit-msg hook body changes' "$INIT" $IT/skills-template.pure.ts '    exec sh "$root/$gate" "$1"' '    exec bash "$root/$gate" "$1"'
plantswap 'U3c skill scripts' 'core.commentChar is set whatever git strips' "$INIT" $IT/skills.pure.ts "commentString.startsWith('#')" 'true'
plantswap 'U3c skill scripts' 'drive setup declares no files' "$INIT" $IT/skills.pure.ts '...DRIVE_SETUP_COMMAND, writes: DRIVE_SETUP_WRITES' '...DRIVE_SETUP_COMMAND'
plantswap 'U3c skill scripts' 'the setup-husky script is run again' "$INIT" $IT/skills.pure.ts "      ...commentCharActions(ctx)," "      { kind: 'runCommand', command: 'sh', args: ['.agents/skills/commit/scripts/setup-husky'] },
      ...commentCharActions(ctx),"

plantswap 'U3c apply' 'a symlink replaces a directory' "$INIT" $I/apply/apply-files.impure.ts "if (fs.kindOf(link, false) === 'directory') throw new Error(\`\${action.path} is a directory\`);" ''
plantswap 'U3c apply' 'a hook is written without its mode' "$INIT" $I/apply/apply-files.impure.ts 'fs.write(target, action.contents, fileMode(action.path));' 'fs.write(target, action.contents);'
plantswap 'U3c apply' 'a seeded file is overwritten' "$INIT" $I/apply/apply-files.impure.ts 'if (!action.overwrite && exists(fs, target)) {' 'if (false && exists(fs, target)) {'
plantswap 'U3c apply' 'a dry run runs the installs' "$INIT" $I/apply/apply-commands.impure.ts 'if (!session.dryRun) await execute(session, '"'"'npm'"'"', ['"'"'install'"'"', '"'"'--save-dev'"'"', ...dev]);' 'await execute(session, '"'"'npm'"'"', ['"'"'install'"'"', '"'"'--save-dev'"'"', ...dev]);'
plantswap 'U3c apply' 'a failing command does not stop the apply' "$INIT" $I/apply/apply-commands.impure.ts 'if (result.code !== 0) throw' 'if (result.code === 12345) throw'
plantswap 'U3c render' 'a render writes into a folder that is not empty' "$INIT" $I/render/render.impure.ts 'if ((ports.fs.list(out)?.length ?? 0) > 0)' 'if (false)'
plantswap 'U3c render' 'a render reports no file a script writes' "$INIT" $I/render/report.pure.ts "action.kind === 'runCommand' ? (action.writes ?? [])" "action.kind === 'runCommand' ? ([] as string[])"
plantswap 'U3c render' 'a render applies commands for real' "$INIT" $I/render/render.impure.ts '{ ...ports, proc: recordOnly(ports.proc) }' 'ports'
plantswap 'U3c detect' 'the comment string is never read' "$INIT" $I/detect/detect.impure.ts "const named = await git(ports, cwd, ['config', '--get', 'core.commentString']);" "const named = undefined as string | undefined;"
plantswap 'U3c command' 'an existing toolchain does not stop init' "$INIT" $I/detect/guard.pure.ts 'if (facts.existing.length) {' 'if (false) {'
plantswap 'U3c command' 'init --yes asks the prompts' "$INIT" $I/command/init-command.impure.ts 'if (yes) return preset;' ''
plantswap 'U3c host' 'nodeFs.write drops the mode' "$HOST" $H/lib/node-fs.impure.ts 'writeFileSync(staging, text, mode === undefined ? undefined : { mode });' 'writeFileSync(staging, text);'
plantswap 'U3c host' 'memory fs forgets the mode' "$HOST" $H/lib/memory-fs.impure.ts "entries.set(path, mode === undefined ? { kind: 'file', text } : { kind: 'file', text, mode });" "entries.set(path, { kind: 'file', text });"

plant '12 assets only through the generated manifest' 'an init asset added without regenerating' "$GEN" "printf 'x\n' > packages/init/assets/agent-docs/extra.md"
plant '20 binary reads no asset from the source tree' 'the skills lock dropped from the embedded table (init --yes)' "$SMOKE" "sed -i '' \"/init\\/assets\\/skills-lock.json': asset[0-9]*,/d\" $TABLE"
plant '20 binary reads no asset from the source tree' 'an agent doc dropped from the embedded table (init --yes)' "$SMOKE" "sed -i '' \"/init\\/assets\\/agent-docs\\/domain.md': asset[0-9]*,/d\" $TABLE"

plantswap '13 parity-init renders the old CLI' 'an unallowlisted difference: .nvmrc changes' "$PARITY" $I/integrations/build-plan.pure.ts "contents: '24\\n'" "contents: '26\\n'"
plantswap '13 parity-init renders the old CLI' 'an unallowlisted difference: a script changes' "$PARITY" $IT/oxlint.pure.ts "lint: 'oxlint --type-aware .'" "lint: 'oxlint .'"
plantswap '13 parity-init renders the old CLI' 'an unallowlisted difference: a workflow is dropped' "$PARITY" $IT/registry.pure.ts '  githubCi,
  trivy,' '  githubCi,'
plantswap '13 parity-init renders the old CLI' 'an unallowlisted difference: a gitignore line' "$PARITY" $IT/vitest.pure.ts "lines: ['coverage/']" "lines: ['coverage/', 'planted/']"
plantswap '13 parity-init renders the old CLI' 'an allowlist entry no difference matches' "$PARITY" $ALLOW '[
  {' '[
  { "difference": "tree planted.txt: added", "reason": "stale" },
  {'
plantswap '13 parity-init renders the old CLI' 'an allowlist entry without a reason' "$PARITY" $ALLOW '"reason": "the allowlist names the hancrafted binary' '"reason": " ", "unused": "the allowlist names the hancrafted binary'
plantswap '13 parity-init renders the old CLI' 'the intended hook change reverted (entry goes stale)' "$PARITY" $IT/husky-template.pure.ts "withVerify: \`\${verifyCommand('push', '--from-hook')}\\n\`" "withVerify: 'npm run -s verify:push\\n'"
plantswap '13 parity-init renders the old CLI' 'the parity step renamed away in the build plan' 'npx vitest run --project cli repo-plans' harness.config.json '"parity-init"' '"parity-initx"'
plantswap 'U3c apply' 'the .npmrc block is written after the install' "$INIT" $I/apply/apply.impure.ts '  managedBlockStep(actions, session);
  appendStep(actions, session);
  await installStep(actions, session);' '  appendStep(actions, session);
  await installStep(actions, session);
  managedBlockStep(actions, session);'
plantswap '20 binary reads no asset from the source tree' 'the binary init writes no commit-msg hook' "$SMOKE" $IT/skills.pure.ts "{ kind: 'writeFile', path: COMMIT_MSG_HOOK_FILE, contents: COMMIT_MSG_HOOK, overwrite: true }," ''
plantswap '20 binary reads no asset from the source tree' 'the table embeds other bytes under one init asset' "$SMOKE" $TABLE "init/assets/agent-docs/domain.md' with" "init/assets/agent-docs/issue-tracker.md' with"
