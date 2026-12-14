#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u5h-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
  git clean -qfd packages scripts .archgate .audit >/dev/null
}

E=scripts/adopter-eval-environment.ts
A=scripts/adopter-eval.ts
R=packages/eval/evals/harness/promptfoo/run.ts
D=packages/eval/evals/harness/promptfoo/dirty-skill.pure.ts
scenario() { printf 'bash .audit/u5h-fix-scenarios.sh %s' "$1"; }
smoke='npm run -s smoke:adopter'
slow='npx vitest run --config vitest.slow.config.ts --project eval packages/eval/evals/harness/promptfoo/run.slow.test.ts -t "warns, naming|stays quiet when --ref"'
unit='npx vitest run --project tooling --project eval scripts/adopter-eval-environment.test.ts packages/eval/evals/harness/promptfoo/dirty-skill.pure.test.ts'

plantswap "1 every problem is reported" "a step that throws is rethrown, not recorded" "$(scenario silent_binary)" $A 'problems.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);' 'throw error;'
plantswap "1 every problem is reported" "setup continues after a failed npm ci" "$(scenario cold_offline)" $A 'if (!(await attempt(label, step))) return;' 'await attempt(label, step);'
plantswap "1 every problem is reported" "the command's stderr is left out of the problem" "$(scenario broken_binary)" scripts/adopter-eval-process.ts 'lines.push(`stderr: ${excerpt(result.stderr)}`)' 'lines.push("")'
plantswap "1 every problem is reported" "the warm-cache hint is dropped" "$(scenario cold_offline)" $A "the check needs a warm npm cache or the network" "the check failed"
plantswap "2 the scrub keeps node reachable" "the scrubbed PATH has no node folder" "$(scenario hostile_path)" $E 'return [nodeFolder, ...kept].join(delimiter);' 'return kept.join(delimiter);'
plantswap "2 the scrub stays load-bearing" "no folder is dropped for holding promptfoo" "$smoke" $E "folder !== '' && !holdsPromptfoo(folder)" "folder !== ''"
plantswap "3 git config is isolated" "the global git config is read" "$(scenario gitconfig)" $E "GIT_CONFIG_GLOBAL: '/dev/null'," "GIT_CONFIG_UNUSED: '/dev/null',"
plantswap "4 a stale folder is swept" "the age limit is never reached" "$(scenario interrupt)" $A 'const STALE_AFTER_MILLISECONDS = 30 * 60_000;' 'const STALE_AFTER_MILLISECONDS = 30 * 60_000 * 1_000_000;'
plantswap "4 a signal removes the folder" "no signal handler is registered" "$(scenario interrupt)" $A 'process.once(signal, ' "process.once('SIGUSR2', "
plantswap "4 a stale folder is swept" "the sweep keeps old folders and removes new ones" "$unit" $E 'mtimeMs > maxAgeMilliseconds' 'mtimeMs < maxAgeMilliseconds'
plantswap "5 a cold cache falls back to the network" "the fallback attempt is gone" "$(scenario cold_network)" $E "  { flag: '--prefer-offline', says: 'cold npm cache, network' }," ""
plantswap "6 eval warns about a dirty skill" "the warning is never issued" "$slow" $R '  await warnWhenDirty(surroundings, target, args);' ''
plantswap "6 eval warns about a dirty skill" "an explicit --ref still gets the warning" "$slow" $R "if (args.ref !== 'HEAD') return;" 'if (false) return;'
plantswap "6 eval warns about a dirty skill" "the warning does not say HEAD is graded" "$unit" $D 'eval grades the committed HEAD, not them' 'eval grades the work tree'
