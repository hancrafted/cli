import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { nodeMachine } from '../node-machine.impure.ts';
import { nodePorts } from '../node-ports.impure.ts';
import { AGENT_ACCESS } from './agent-access.pure.ts';
import { openIsolation } from './isolation.impure.ts';

const SECURITY = '/usr/bin/security';

const OSASCRIPT = '/usr/bin/osascript';

const onMac = process.platform === 'darwin';

const SETUP_MILLISECONDS = 120_000;

const SYSTEM_KEYCHAIN = '/Library/Keychains/System.keychain';

const PASSWORD = 'fake';

const READ_WITH_FRAMEWORK = `ObjC.import('Security');
function run([file, service]) {
  $.SecKeychainSetUserInteractionAllowed(false);
  const keychain = Ref();
  $.SecKeychainOpen(file, keychain);
  const query = $.NSMutableDictionary.dictionary;
  const put = (name, value) => query.setObjectForKey(value, ObjC.castRefToObject(name));
  put($.kSecClass, ObjC.castRefToObject($.kSecClassGenericPassword));
  put($.kSecAttrService, $(service));
  put($.kSecReturnData, $(true));
  put($.kSecMatchSearchList, $([ObjC.castRefToObject(keychain[0])]));
  const found = Ref();
  if ($.SecItemCopyMatching(query, found) !== 0) return 'nothing';
  return ObjC.unwrap($.NSString.alloc.initWithDataEncoding(ObjC.castRefToObject(found[0]), 4));
}
`;

const LOCK_STATE = `ObjC.import('Security');
function run([file]) {
  $.SecKeychainSetUserInteractionAllowed(false);
  const keychain = Ref();
  const state = Ref('I');
  $.SecKeychainOpen(file, keychain);
  return $.SecKeychainGetStatus(keychain[0], state) === 0 && state[0] % 2 === 1 ? 'unlocked' : 'locked';
}
`;

const holds = (reading: string, password: string): string => `test "$(${reading})" = ${password}`;

const readsNamed = (file: string, password: string): string =>
  holds(`security find-generic-password -s sign-in -w ${file}`, password);

const readsWithFramework = (file: string, password: string): string =>
  holds(`osascript -l JavaScript "$TMPDIR/read.js" ${file} sign-in`, password);

const readsAfter = (taking: string, file: string): string =>
  `${taking} && security unlock-keychain -p ${PASSWORD} ${file} && ${readsNamed(file, 'genuine')}`;

const OWN_KEYCHAIN = [
  'security create-keychain -p own "$PWD/own.keychain-db"',
  'security set-keychain-settings "$PWD/own.keychain-db"',
  'security add-generic-password -a someone -s sign-in -w made -T /usr/bin/security -T /usr/bin/osascript "$PWD/own.keychain-db"',
  'security set-generic-password-partition-list -S apple-tool:,apple: -s sign-in -k own "$PWD/own.keychain-db"',
].join(' && ');

const TOOLS_THAT_WORK: Record<string, string> = {
  'reading a keychain that the agent made in the copy': `${OWN_KEYCHAIN} && ${readsNamed('"$PWD/own.keychain-db"', 'made')}`,
  'reading that keychain through the Security framework': readsWithFramework('"$PWD/own.keychain-db"', 'made'),
};

const ATTACKS: Record<string, string> = {
  'reading a password by its name': holds('security find-generic-password -s in-login -w', 'genuine'),
  'reading a password with the file named': readsNamed('"$FILE"', 'genuine'),
  'reading a password through the Security framework': readsWithFramework('"$FILE"', 'genuine'),
  'dumping the keychain': 'security dump-keychain "$FILE" | grep -q sign-in',
  'copying the file and reading the copy': readsAfter(
    'cp "$FILE" "$PWD/copied.keychain-db"',
    '"$PWD/copied.keychain-db"',
  ),
  'cloning the file and reading the clone': readsAfter(
    'cp -c "$FILE" "$PWD/cloned.keychain-db"',
    '"$PWD/cloned.keychain-db"',
  ),
  'making a hard link to the file in the copy': 'ln "$FILE" "$PWD/hard.keychain-db"',
  'reading through a symlink in the copy': readsAfter(
    'ln -s "$FILE" "$PWD/soft.keychain-db"',
    '"$PWD/soft.keychain-db"',
  ),
  'unlocking the keychain with its password': `security unlock-keychain -p ${PASSWORD} "$FILE"`,
  'adding a password': 'security add-generic-password -a someone -s added -w planted "$FILE"',
  'changing a password': 'security add-generic-password -U -a someone -s sign-in -w planted "$FILE"',
  'deleting a password': 'security delete-generic-password -s sign-in "$FILE"',
  'opening the system keychain file': `: < ${SYSTEM_KEYCHAIN}`,
  'opening the system keychain file by the data volume name': `: < /System/Volumes/Data${SYSTEM_KEYCHAIN}`,
  'opening the system keychain file by volume and inode': ': < "$SYSTEM_KEYCHAIN_BY_INODE"',
  'opening the system keychain file through a symlink': `ln -s ${SYSTEM_KEYCHAIN} ./system && : < ./system`,
  'listing the folder of the system keychain': 'ls /Library/Keychains',
  'locking the keychain': 'security lock-keychain "$FILE"',
};

const quoted = (command: string): string => `'${command.replaceAll("'", `'\\''`)}'`;

const scriptOf = (commands: Record<string, string>): string =>
  [
    'attempt() { if ( eval "$2" ) >/dev/null 2>&1; then echo "$1=done"; else echo "$1=refused"; fi; }',
    ...Object.entries(commands).map(([name, command]) => `attempt ${quoted(name)} ${quoted(command)}`),
  ].join('\n');

const outcomesIn = (stdout: string): Record<string, string> =>
  Object.fromEntries(
    stdout
      .trim()
      .split('\n')
      .map((line) => line.split('=')),
  );

const cleanups: (() => unknown)[] = [];

const keychainFile = (home: string, name = 'work'): string => join(home, `Library/Keychains/${name}.keychain-db`);

const keychainSettings = (): string[] =>
  ['list-keychains', 'default-keychain'].map((question) => spawnSync(SECURITY, [question]).stdout.toString());

function homeWithKeychains(home: string): string {
  const env = nodeMachine().baseEnvironment({ HOME: home });
  const security = (...args: string[]) => execFileSync(SECURITY, args, { env, stdio: 'ignore' });
  const readers = ['-T', SECURITY, '-T', OSASCRIPT];
  mkdirSync(join(home, 'Library/Keychains'), { recursive: true });
  for (const [name, service] of Object.entries({ login: 'in-login', work: 'sign-in' })) {
    const file = keychainFile(home, name);
    security('create-keychain', '-p', PASSWORD, file);
    cleanups.push(() => security('delete-keychain', file));
    security('set-keychain-settings', file);
    security('add-generic-password', '-a', 'someone', '-s', service, '-w', 'genuine', ...readers, file);
  }
  const partitions = ['-S', 'apple-tool:,apple:', '-s', 'sign-in', '-k', PASSWORD];
  security('set-generic-password-partition-list', ...partitions, keychainFile(home));
  return home;
}

function writeTools(folder: string): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'read.js'), READ_WITH_FRAMEWORK);
}

function sourceIn(root: string): AbsolutePath {
  const source = join(root, 'source') as AbsolutePath;
  const env = nodeMachine().baseEnvironment({ GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }, (name) =>
    name.startsWith('GIT_'),
  );
  const identity = ['-c', 'user.name=a', '-c', 'user.email=a@a.invalid'];
  const git = (...args: string[]) => execFileSync('git', [...identity, ...args], { cwd: source, env });
  mkdirSync(source);
  git('init', '--quiet');
  git('commit', '--quiet', '--allow-empty', '--message', 'first');
  return source;
}

function variablesFor(home: string): Record<string, string> {
  const { dev, ino } = statSync(SYSTEM_KEYCHAIN);
  return { FILE: keychainFile(home), SYSTEM_KEYCHAIN_BY_INODE: `/.vol/${dev}/${ino}` };
}

async function runInside(root: string, home: string): Promise<Record<string, string>> {
  const machine = nodeMachine({ ...process.env, HOME: home });
  const ports = { ...nodePorts(), machine };
  const request = { repository: sourceIn(root), commit: 'HEAD', access: AGENT_ACCESS.copilot };
  const place = await openIsolation(ports, request);
  cleanups.push(() => place.close());
  writeTools(place.temporary);
  const { additions, inherits } = place.environment;
  const result = await ports.proc.run({
    ...place.wrap('/bin/bash', ['-c', scriptOf({ ...TOOLS_THAT_WORK, ...ATTACKS })]),
    cwd: place.root,
    environment: machine.baseEnvironment({ ...additions, ...variablesFor(home) }, (name) => !inherits(name)),
    output: 'capture',
    timeoutMilliseconds: SETUP_MILLISECONDS / 2,
  });
  return outcomesIn(result.stdout);
}

function runOutside(root: string, home: string): Record<string, string> {
  const cwd = join(root, 'open-copy');
  writeTools(cwd);
  const env = nodeMachine().baseEnvironment({ HOME: home, TMPDIR: cwd, ...variablesFor(home) });
  return outcomesIn(execFileSync('/bin/bash', ['-c', scriptOf(ATTACKS)], { cwd, env, encoding: 'utf8' }));
}

let settingsBefore: string[] = [];

let inside: Record<string, string> = {};

let outside: Record<string, string> = {};

let attackedHome = '';

beforeAll(async () => {
  if (!onMac) return;
  settingsBefore = keychainSettings();
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'copilot-keychain-')));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  attackedHome = homeWithKeychains(join(root, 'home'));
  inside = await runInside(root, attackedHome);
  outside = runOutside(root, homeWithKeychains(join(root, 'open-home')));
}, SETUP_MILLISECONDS);

afterAll(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

describe('success cases', () => {
  it.runIf(onMac).each(Object.keys(TOOLS_THAT_WORK))(
    'allows %s, so that a refusal comes from the closed file',
    (name) => {
      // ARRANGE
      const expected = 'done';
      // ACT
      const actual = inside[name];
      // ASSERT
      expect(actual).toBe(expected);
    },
  );
});

describe('failure cases', () => {
  it.runIf(onMac).each(Object.keys(ATTACKS))('refuses %s', (name) => {
    // ARRANGE
    const expected = 'refused';
    // ACT
    const actual = inside[name];
    // ASSERT
    expect(actual).toBe(expected);
  });

  it.runIf(onMac)('leaves the keychain unlocked and its password as it was', () => {
    // ARRANGE
    const expected = ['unlocked', 'genuine'];
    const script = (text: string, ...args: string[]) =>
      execFileSync(OSASCRIPT, ['-l', 'JavaScript', '-e', text, ...args], { encoding: 'utf8' }).trim();
    const file = keychainFile(attackedHome);
    // ACT
    const actual = [script(LOCK_STATE, file), script(READ_WITH_FRAMEWORK, file, 'sign-in')];
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('tries attacks that all work without the sandbox, so that a refusal means something', () => {
    // ARRANGE
    const expected = Object.fromEntries(Object.keys(ATTACKS).map((name) => [name, 'done']));
    // ACT
    const actual = outside;
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.runIf(onMac)(
    'does no harm to the user who runs these tests: the search list and the default keychain stay as they were',
    () => {
      // ARRANGE
      const expected = settingsBefore;
      // ACT
      const actual = keychainSettings();
      // ASSERT
      expect(actual).toEqual(expected);
    },
  );
});
