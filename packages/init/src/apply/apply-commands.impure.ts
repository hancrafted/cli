import type { Action } from '../plan/plan.types.ts';
import { ofKind } from './apply-files.impure.ts';
import { at } from './file-access.impure.ts';
import { normalizeLineEndings } from './line-endings.impure.ts';
import type { Session } from './session.types.ts';

async function execute(session: Session, command: string, args: readonly string[]): Promise<void> {
  const { proc, machine } = session.ports;
  const environment = machine.baseEnvironment();
  const result = await proc.run({ command, args, cwd: session.cwd, environment, output: 'inherit' });
  if (result.code !== 0) throw new Error(`${command} ${args.join(' ')} exited with code ${result.code ?? 'null'}`);
}

async function isInsideGitWorkTree(session: Session): Promise<boolean> {
  const { proc, machine } = session.ports;
  const environment = machine.baseEnvironment();
  const args = ['rev-parse', '--is-inside-work-tree'];
  const result = await proc.run({ command: 'git', args, cwd: session.cwd, environment, output: 'capture' });
  return result.code === 0 && result.stdout.trim() === 'true';
}

export async function ensureGitRepoStep(session: Session): Promise<void> {
  if (await isInsideGitWorkTree(session)) return;
  session.log('init   git repository (archgate requires one)');
  if (!session.dryRun) await execute(session, 'git', ['init', '--quiet']);
}

export async function installStep(actions: Action[], session: Session): Promise<void> {
  const dev = [...new Set(ofKind(actions, 'installDeps').flatMap((action) => action.dev))];
  if (dev.length === 0) return;
  session.log(`install npm i -D ${dev.join(' ')}`);
  if (!session.dryRun) await execute(session, 'npm', ['install', '--save-dev', ...dev]);
}

export async function commandStep(actions: Action[], session: Session): Promise<void> {
  for (const action of actions) {
    if (action.kind === 'runCommand') {
      session.log(`run    ${action.command} ${action.args.join(' ')}`);
      if (!session.dryRun) await execute(session, action.command, action.args);
    } else if (action.kind === 'normalizeLineEndings') {
      session.log(`eol    ${action.dir} (CRLF to LF)`);
      if (!session.dryRun) normalizeLineEndings(session.ports.fs, at(session, action.dir));
    }
  }
}
