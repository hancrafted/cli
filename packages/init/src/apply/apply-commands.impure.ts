import { ofKind } from '../plan/of-kind.pure.ts';
import type { Action } from '../plan/plan.types.ts';
import { describeAction } from '../plan/summary.pure.ts';
import { at } from './file-access.impure.ts';
import { normalizeLineEndings } from './line-endings.impure.ts';
import type { ApplyContext } from './session.types.ts';

async function execute(session: ApplyContext, command: string, args: readonly string[]): Promise<void> {
  if (session.interrupted()) throw new Error('interrupted');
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
  session.log('init   git repository');
  await execute(session, 'git', ['init', '--quiet', '-b', session.defaultBranch]);
}

export async function installStep(actions: Action[], session: ApplyContext): Promise<void> {
  const dev = [...new Set(ofKind(actions, 'installDeps').flatMap((action) => action.dev))];
  if (dev.length === 0) return;
  session.log(`install npm i -D ${dev.join(' ')}`);
  await execute(session, 'npm', ['install', '--save-dev', ...dev]);
}

export async function commandStep(actions: Action[], session: ApplyContext): Promise<void> {
  for (const action of actions) {
    if (action.kind === 'runCommand') {
      session.log(describeAction(action));
      await execute(session, action.command, action.args);
    } else if (action.kind === 'normalizeLineEndings') {
      session.log(describeAction(action));
      normalizeLineEndings(session.ports.fs, at(session, action.dir));
    }
  }
}
