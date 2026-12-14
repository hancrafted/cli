#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
OUT=.audit/u3i-init-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q HEAD -- packages
  git clean -qfd packages >/dev/null
}

INIT='npx vitest run --project init'
INITHOST='npx vitest run --project init --project host'
I=packages/init/src
H=packages/host/src/lib

plantswap 'IQ3 each change prints once' 'U3i: apply logs every file write again' "$INIT" \
  $I/apply/apply-files.impure.ts '    ensureFolderOf(fs, target);
    fs.write(target, action.contents, fileMode(action.path));' '    session.log(`write  ${action.path}`);
    ensureFolderOf(fs, target);
    fs.write(target, action.contents, fileMode(action.path));'
plantswap 'IQ3 each change prints once' 'U3i: a notice prints again after the apply' "$INIT" \
  $I/command/init-command.impure.ts '  for (const message of notices) io.out(`warning: ${message}\n`);' '  for (const message of notices) io.out(`warning: ${message}\n`);
  for (const line of summarize(actions)) if (line.startsWith("warning:")) io.out(`${line}\n`);'
plantswap 'IQ3 each change prints once' 'U3i: a seeded file reads write? again' "$INIT" \
  $I/plan/summary.pure.ts "\`write  \${action.path}\${action.overwrite ? '' : ' (unless it exists)'}\`" "\`write\${action.overwrite ? ' ' : '?'} \${action.path}\`"
plantswap 'IQ10 labels through proc' 'U3i: a failed gh label create counts as created' "$INIT" \
  $I/apply/labels.impure.ts "return (await gh(context, args))?.code === 0;" "await gh(context, args);
  return true;"
plantswap 'IB6 compiler API tools' 'U3i: ts-node is not an API-dependent tool' "$INIT" \
  $I/detect/facts.pure.ts "  'ts-node',
" ''
plantswap 'IB6 compiler API tools' 'U3i: astro is not an API-dependent tool' "$INIT" \
  $I/detect/facts.pure.ts "  'astro',
" ''
plantswap 'IB7 archgate-only settings' 'U3i: the archgate agent is set without archgate' "$INIT" \
  $I/integrations/claude-settings.pure.ts '...(archgate ? ARCHGATE_AGENT : {}),' '...ARCHGATE_AGENT,'
plantswap 'IB7 archgate-only settings' 'U3i: the archgate plugin is enabled without archgate' "$INIT" \
  $I/integrations/claude-settings.pure.ts '...(archgate ? ARCHGATE_PLUGIN : {}),' '...ARCHGATE_PLUGIN,'
plantswap 'IB7 archgate-only settings' 'U3i: drive setup names the archgate agent type without archgate' "$INIT" \
  $I/integrations/skills.pure.ts "...(archgate ? ['--agent-type', 'archgate:developer'] : [])," "'--agent-type', 'archgate:developer',"
plantswap 'IB9 git init -b' 'U3i: git init forgets the default branch' "$INIT" \
  $I/apply/apply-commands.impure.ts "['init', '--quiet', '-b', session.defaultBranch]" "['init', '--quiet']"
plantswap 'D8 remote host message' 'U3i: the stop names the host class, not the host' "$INIT" \
  $I/detect/guard.pure.ts '${facts.remoteHost ?? facts.host}' '${facts.host}'
plantswap 'D8 remote host message' 'U3i: the remote host name is not read' "$INIT" \
  $I/detect/detect.impure.ts '    remoteHost: hostnameOf(remote),
' ''
plantswap 'D6 PATH note' 'U3i: the closing message omits the PATH note' "$INIT" \
  $I/command/closing.pure.ts "if (CALLS_THE_BINARY.some((id) => has({ answers }, id))) notes.push(BINARY_ON_PATH);" ''
plantswap 'D6 PATH note' 'U3i: mutation no longer counts as running the binary' "$INIT" \
  $I/plan/verify-command.pure.ts "['verify', 'mutation', 'markdown-harness']" "['verify', 'markdown-harness']"
plantswap 'npx archgate hint' 'U3i: the plugin hint drops npx' "$INIT" \
  $I/command/closing.pure.ts 'Run `npx archgate plugin install`' 'Run `archgate plugin install`'
plantswap 'init --help exits 0' 'U3i: --help is a usage error again' "$INIT" \
  $I/command/args.pure.ts "  if (argv.some((arg) => HELP.includes(arg))) return { kind: 'help' };
" ''
plantswap 'docsGlobs seed' 'U3i: harness.config.json has no docsGlobs' "$INIT" \
  $I/plan/build-plan.pure.ts '    docsGlobs: DOCS_GLOBS,
' ''
plantswap 'docsGlobs seed' 'U3i: docsGlobs takes the ADR folder in' "$INIT" \
  $I/plan/build-plan.pure.ts "const DOCS_GLOBS = ['*.md', 'docs/**/*.md'];" "const DOCS_GLOBS = ['*.md', 'docs/**/*.md', '.archgate/adrs/*.md'];"
plantswap 'SIGINT rolls back' 'U3i: apply never checks for an interrupt' "$INIT" \
  $I/apply/apply-commands.impure.ts "  if (session.interrupted()) throw new Error('interrupted');
" ''
plantswap 'SIGINT rolls back' 'U3i: init registers no interrupt handler' "$INIT" \
  $I/command/init-command.impure.ts '  const stop = ports.machine.onInterrupt((signal) => {
    interruptedBy ??= signal;
  });' '  const stop = () => undefined;'
plantswap 'SIGINT rolls back' 'U3i: the node host listens for no signal' "$INITHOST" \
  $H/node-machine.impure.ts '      for (const [signal, listener] of listeners) process.on(signal, listener);
' ''
plantswap 'SIGINT rolls back' 'U3i: the memory host fires no handler' "$INITHOST" \
  $H/memory-ports.impure.ts "interrupt: (signal = 'SIGINT') => interrupts.forEach((handler) => handler(signal))," 'interrupt: () => undefined,'
plantswap 'IB5 file links' 'U3i: a link to a file is a junction again' "$INITHOST" \
  $H/link-type.pure.ts "targetIsDirectory ? 'junction' : 'file'" "'junction'"
plantswap 'IB5 file links' 'U3i: a link to a directory is a file link' "$INITHOST" \
  $H/link-type.pure.ts "targetIsDirectory ? 'junction' : 'file'" "'file'"
plantswap 'IQ5 one ignore list' 'U3i: oxfmt ignores the archgate folder as oxlint does' "$INIT" \
  $I/integrations/ignores.pure.ts "export const ARCHGATE_TS = '.archgate/**/*.ts';" "export const ARCHGATE_TS = '.archgate/**';"
plantswap 'IQ8 github-ci' 'U3i: the static job stops reporting its build output' "$INIT" \
  $I/integrations/github-ci-workflow.pure.ts "      outputs: ['outputs:', '  build: \${{ steps.scripts.outputs.build }}']," ''
plantswap 'IQ8 github-ci' 'U3i: the nightly report no longer needs the mutation job' "$INIT" \
  $I/integrations/github-ci-nightly.pure.ts "\`needs: [\${mutation ? 'slow, mutation' : 'slow'}]\`" "'needs: [slow]'"
plantswap 'IQ2 has(input, id)' 'U3i: every integration counts as selected' "$INIT" \
  $I/plan/selection.pure.ts '  answers.integrations.includes(id);' '  answers.integrations.length >= 0 || id.length < 0;'
