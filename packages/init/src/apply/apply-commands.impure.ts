import { ofKind } from '../plan/of-kind.pure.ts';
import type { Action } from '../plan/plan.types.ts';
import { describeAction } from '../plan/summary.pure.ts';
import { at, readText } from './file-access.impure.ts';
import { withKeptScripts } from './kept-scripts.pure.ts';
import { foldersPresent, normalizeLineEndings } from './line-endings.impure.ts';
import { lockedSpecs } from './locked-specs.pure.ts';
import { lockedState } from './locked-state.impure.ts';
import type { ApplyContext } from './session.types.ts';
import { Stopped } from './stopped.pure.ts';

interface CommandRun {
  line: string;
  command: string;
  args: readonly string[];
}

async function execute(session: ApplyContext, { line, command, args }: CommandRun): Promise<void> {
  if (session.interrupted()) throw new Stopped();
  session.log(line);
  const { proc, machine } = session.ports;
  const environment = machine.baseEnvironment();
  const result = await proc.run({ command, args, cwd: session.cwd, environment, output: 'inherit' });
  if (result.code !== 0) throw new Error(`${command} ${args.join(' ')} exited with code ${result.code ?? 'null'}`);
}

async function isInsideGitWorkTree(session: ApplyContext): Promise<boolean> {
  const { proc, machine } = session.ports;
  const environment = machine.baseEnvironment();
  const args = ['rev-parse', '--is-inside-work-tree'];
  const result = await proc.run({ command: 'git', args, cwd: session.cwd, environment, output: 'capture' });
  return result.code === 0 && result.stdout.trim() === 'true';
}

export async function ensureGitRepoStep(session: ApplyContext): Promise<void> {
  if (await isInsideGitWorkTree(session)) return;
  await execute(session, {
    line: 'init   git repository',
    command: 'git',
    args: ['init', '--quiet', '-b', session.defaultBranch],
  });
}

const SAVE_RANGES = ['--save-exact=false', '--save-prefix=~'];

export async function installStep(actions: Action[], session: ApplyContext): Promise<void> {
  const planned = [...new Set(ofKind(actions, 'installDeps').flatMap((action) => action.dev))];
  if (planned.length === 0) return;
  const dev = lockedSpecs(planned, lockedState(session.ports.fs, session.cwd));
  if (dev.length === 0) return;
  await execute(session, {
    line: `install npm i -D ${dev.join(' ')}`,
    command: 'npm',
    args: ['install', '--save-dev', ...SAVE_RANGES, ...dev],
  });
}

async function runStep(session: ApplyContext, action: Extract<Action, { kind: 'runCommand' }>): Promise<void> {
  const { fs } = session.ports;
  const manifest = at(session, 'package.json');
  const before = readText(fs, manifest);
  await execute(session, { line: describeAction(action), command: action.command, args: action.args });
  const after = readText(fs, manifest);
  if (after === undefined) return;
  const kept = withKeptScripts(before, after, action.keepsScripts ?? []);
  if (kept !== after) fs.write(manifest, kept);
}

export async function commandStep(actions: Action[], session: ApplyContext): Promise<void> {
  const { fs } = session.ports;
  const present = ofKind(actions, 'normalizeLineEndings').map(
    (action) => [action.dir, foldersPresent(fs, session.cwd, action.dir)] as const,
  );
  for (const action of actions) {
    if (action.kind === 'runCommand') {
      await runStep(session, action);
    } else if (action.kind === 'normalizeLineEndings') {
      session.log(describeAction(action));
      normalizeLineEndings(fs, session.cwd, {
        skillsFolder: action.dir,
        preexisting: new Map(present).get(action.dir),
      });
    }
  }
}
