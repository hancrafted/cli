import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

interface Pin {
  readonly repository: string;
  readonly commit: string;
}

export const PARITY_PINS = {
  markdownHarness: { repository: 'hancrafted/markdown-harness', commit: 'a10f6760a31276a88a22d9f196bd8a5f7f995aa5' },
  typescriptAiHarness: {
    repository: 'hancrafted/typescript-ai-harness',
    commit: 'ab045d7b2ca4e5c0ff4ab38b04607851075399cf',
  },
  skills: { repository: 'hancrafted/skills', commit: '9f5baf4b862b04e9508ad9220a25b5e30d6b76b4' },
} as const satisfies Record<string, Pin>;

const MARKDOWN_CHECKOUTS = [
  { pin: PARITY_PINS.markdownHarness, runsBaselineCli: true },
  { pin: PARITY_PINS.typescriptAiHarness, runsBaselineCli: false },
  { pin: PARITY_PINS.skills, runsBaselineCli: false },
];

export function run(command: string, args: readonly string[], cwd: string): string {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} exited ${result.status}:\n${result.stderr}${result.stdout}`);
  }
  return result.stdout;
}

export const folderName = (pin: Pin): string => pin.repository.split('/')[1];

function headOf(folder: string): string {
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: folder, encoding: 'utf8' });
  return head.status === 0 ? head.stdout.trim() : 'no commit';
}

export function checkOut(pin: Pin, folder: string): string {
  if (existsSync(folder)) {
    const head = headOf(folder);
    const keep = 'remove it or pick another folder';
    if (head !== pin.commit)
      throw new Error(`${folder} holds ${head}, not ${pin.repository} at ${pin.commit}; ${keep}`);
    if (run('git', ['status', '--porcelain', '--untracked-files=no'], folder) !== '') {
      throw new Error(`${folder} holds changes to ${pin.repository} at ${pin.commit}; ${keep}`);
    }
    return `${folder} already at ${pin.commit}`;
  }
  mkdirSync(folder, { recursive: true });
  run('git', ['init', '-q'], folder);
  run('git', ['fetch', '-q', '--depth', '1', `https://github.com/${pin.repository}.git`, pin.commit], folder);
  run('git', ['-c', 'advice.detachedHead=false', 'checkout', '-q', '--detach', pin.commit], folder);
  if (headOf(folder) !== pin.commit) throw new Error(`${folder} checked out ${headOf(folder)}, not ${pin.commit}`);
  return `${folder} fetched at ${pin.commit}`;
}

export function installDependencies(folder: string): string {
  if (existsSync(join(folder, 'node_modules', '.package-lock.json'))) return `${folder} dependencies already installed`;
  run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], folder);
  return `${folder} dependencies installed`;
}

function main(): void {
  const destination = process.argv[2];
  if (destination === undefined) {
    console.error('usage: node scripts/parity-checkouts.ts <folder>');
    process.exitCode = 2;
    return;
  }
  const parent = resolve(destination);
  try {
    for (const { pin, runsBaselineCli } of MARKDOWN_CHECKOUTS) {
      const folder = join(parent, folderName(pin));
      console.log(`parity checkout: ${checkOut(pin, folder)}`);
      if (runsBaselineCli) console.log(`parity checkout: ${installDependencies(folder)}`);
    }
  } catch (error) {
    console.error(`parity checkout: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}

if (import.meta.main) main();
