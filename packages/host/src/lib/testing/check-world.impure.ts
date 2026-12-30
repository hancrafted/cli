import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AbsolutePath, PreparedCommit } from '@hancrafted/kernel';
import type { CheckWorkshopSettings } from '../check-workshop/check-workshop.types.ts';
import { hostCheckWorkshop } from '../check-workshop/check-workshop.impure.ts';
import { nodeMachine } from '../node-machine.impure.ts';
import { nodePorts } from '../node-ports.impure.ts';
import type { ChangePorts, CheckWorld } from './check-world.types.ts';
import { madeUpRepository, temporaryFolder, writeFiles } from './made-up-repository.impure.ts';

const SECURITY = '/usr/bin/security';

const LONG_PATH_CHARACTERS = 960;

const PLANTED = { NPM_TOKEN: 'planted', GH_TOKEN: 'planted', A_NAME_THAT_NO_LIST_KNOWS: 'planted' };

const PROJECT = {
  'package.json': JSON.stringify({ name: 'tiny', private: true, type: 'module', scripts: { test: 'node --test' } }),
  'add.js': 'export const add = (a, b) => a + b;\n',
  'add.test.js': `import test from 'node:test';
import assert from 'node:assert';
import { add } from './add.js';
test('adds', () => assert.equal(add(1, 2), 3));
`,
};

function longPathBelow(folder: string): string {
  const missing = LONG_PATH_CHARACTERS - folder.length;
  const names = Array.from({ length: Math.ceil(missing / 100) }, () => 'd'.repeat(99));
  return join(folder, names.join('/')).slice(0, LONG_PATH_CHARACTERS);
}

function madeUpKeychain(home: string): string {
  const file = join(home, 'Library/Keychains/login.keychain-db');
  const env = nodeMachine().baseEnvironment({ HOME: home });
  mkdirSync(dirname(file), { recursive: true });
  execFileSync(SECURITY, ['create-keychain', '-p', 'fake', file], { env, stdio: 'ignore' });
  return file;
}

function removeKeychain(home: string, keychain: string): void {
  const env = nodeMachine().baseEnvironment({ HOME: home });
  execFileSync(SECURITY, ['delete-keychain', keychain], { env, stdio: 'ignore' });
}

function portsNoting(folders: AbsolutePath[], home: string): ReturnType<typeof nodePorts> {
  const node = nodePorts();
  const makeTemporaryDirectory = (prefix: string): AbsolutePath => {
    const folder = node.fs.makeTemporaryDirectory(prefix);
    folders.push(folder);
    return folder;
  };
  const machine = nodeMachine({ ...process.env, ...PLANTED, HOME: home });
  return { ...node, fs: { ...node.fs, makeTemporaryDirectory }, machine };
}

function madeUpPlaces(
  root: string,
): Pick<CheckWorld, 'root' | 'home' | 'repository' | 'other' | 'keychain' | 'longFile'> {
  const home = join(root, 'home');
  const other = join(home, 'Developer/other');
  const deep = longPathBelow(other);
  writeFiles(other, { 'secret.txt': 'made up\n' });
  writeFiles(deep, { f: 'made up\n' });
  const repository = madeUpRepository(join(root, 'source'), PROJECT);
  return { root, home, other, repository, keychain: madeUpKeychain(home), longFile: join(deep, 'f') };
}

export function openCheckWorld(change: ChangePorts = (ports) => ports): CheckWorld {
  const places = madeUpPlaces(temporaryFolder('check-world-'));
  const { root, home, repository, keychain } = places;
  const folders: AbsolutePath[] = [];
  const ports = change(portsNoting(folders, home));
  const opened: PreparedCommit[] = [];
  const closePrepared = async (): Promise<void> => {
    for (const prepared of opened.splice(0)) await prepared.close();
  };
  return {
    ...places,
    folders,
    closePrepared,
    async prepare(commands: readonly string[] = [], settings: CheckWorkshopSettings = {}) {
      const prepared = await hostCheckWorkshop(ports, settings).prepare({ repository, commit: 'HEAD' }, commands);
      opened.push(prepared);
      return prepared;
    },
    program(name: string, text: string) {
      const file = join(root, name);
      writeFileSync(file, text, { mode: 0o755 });
      return file;
    },
    async close() {
      await closePrepared();
      removeKeychain(home, keychain);
      rmSync(root, { recursive: true, force: true });
    },
  };
}
