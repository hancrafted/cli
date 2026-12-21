import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, AssetId, Assets, ExitCode, InterruptSignal, Io, ProcessRequest } from '@hancrafted/kernel';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createInitCommand, createUpdateCommand } from '../index.ts';
import {
  fakeInstalls,
  fakeSkillHash,
  fakeSkillText,
  gitTestEnvironment,
  withFakeHashes,
  withPinnedGitConfig,
} from '../testing.ts';
import { canonical } from './canonical.pure.ts';
import { digester } from './digest.pure.ts';
import { inject } from './inject.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import { parseManifest, serializeManifest } from './manifest.pure.ts';
import { skillFolderHash } from './skill-folder.pure.ts';
import type { Locator } from './part.types.ts';

interface Outcome {
  code: ExitCode;
  out: string;
  err: string;
  writes: string[];
  foreign: ProcessRequest[];
  order: string[];
}

interface Sinks {
  writes: string[];
  foreign: ProcessRequest[];
  order: string[];
}

interface Behaviour {
  failing?: string;
  npmrc?: { saveExact?: boolean };
  assets?: Assets;
  version?: string;
  variables?: Readonly<Record<string, string | undefined>>;
  onWrite?: (path: string, fire: (signal: InterruptSignal) => void) => void;
  failWrite?: (path: string) => boolean;
  failRemove?: (path: string) => boolean;
  firstOnPath?: string;
}

const VERSION = '9.9.9';

const CURRENT = treeAssets(sourceTreeRoot());

const GRADER_ASSET = 'packages/init/assets/grader-kit/graders/verdict.pure.ts.asset';

const GRADER_FILE = 'evals/harness/graders/verdict.pure.ts';

const SEED_ASSET = 'packages/adr/packs/rules.d.ts';

const SEED_FILE = '.archgate/rules.d.ts';

const LOCK_ASSET = 'packages/init/assets/skills-lock.json';

const HASH = nodePorts(CURRENT).hash;

const installable = (id: AssetId): string =>
  id === LOCK_ASSET ? withFakeHashes(CURRENT.text(id), HASH) : CURRENT.text(id);

function assetsWith(overrides: Readonly<Record<string, (text: string) => string>>): Assets {
  return {
    list: (prefix) => CURRENT.list(prefix),
    text: (id: AssetId) => (overrides[id] ?? ((text: string) => text))(installable(id)),
  };
}

const CURRENT_ASSETS: Assets = assetsWith({});

const assetsWithout = (dropped: string): Assets => ({
  list: (prefix) => CURRENT.list(prefix).filter((id) => id !== dropped),
  text: installable,
});

const cleanEnvironment = (): Record<string, string> => gitTestEnvironment(process.env);

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: cleanEnvironment() });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout;
}

function commitAll(cwd: string, message = 'commit'): void {
  git(cwd, 'add', '-A');
  git(
    cwd,
    '-c',
    'user.email=t@example.com',
    '-c',
    'user.name=t',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '--quiet',
    '-m',
    message,
  );
}

const SILENT = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

function portsFor(behaviour: Behaviour, { writes, foreign, order }: Sinks) {
  const real = nodePorts(behaviour.assets ?? CURRENT_ASSETS);
  const installs = fakeInstalls(real, { userConfig: behaviour.npmrc });
  const handlers: ((signal: InterruptSignal) => void)[] = [];
  const fire = (signal: InterruptSignal): void => handlers.forEach((handler) => handler(signal));
  const run = async (request: ProcessRequest) => {
    if (request.command === 'git') return real.proc.run(request);
    foreign.push(request);
    order.push(`run ${request.command}`);
    if (request.command === behaviour.failing) return { ...SILENT, code: 1 };
    return installs(request) ?? SILENT;
  };
  const write = (path: AbsolutePath, text: string, mode?: number): void => {
    if (behaviour.failWrite?.(path) === true) throw new Error(`disk refused ${path}`);
    writes.push(path);
    order.push(`write ${path}`);
    real.fs.write(path, text, mode);
    behaviour.onWrite?.(path, fire);
  };
  const onInterrupt = (handler: (signal: InterruptSignal) => void) => {
    handlers.push(handler);
    return () => undefined;
  };
  const remove = (path: AbsolutePath): void => {
    if (behaviour.failRemove?.(path) === true) throw new Error(`disk refused to remove ${path}`);
    real.fs.remove(path);
  };
  const pathFirst: Record<string, string> =
    behaviour.firstOnPath === undefined ? {} : { PATH: `${behaviour.firstOnPath}:${process.env.PATH}` };
  const baseEnvironment: typeof real.machine.baseEnvironment = (extra = {}, omit) =>
    real.machine.baseEnvironment({ ...pathFirst, ...extra }, omit);
  return withPinnedGitConfig({
    ...real,
    machine: {
      ...real.machine,
      baseEnvironment,
      onInterrupt,
      variables: behaviour.variables ?? real.machine.variables,
    },
    proc: { ...real.proc, run },
    fs: { ...real.fs, write, remove },
  });
}

type Factory = typeof createInitCommand | typeof createUpdateCommand;

async function drive(
  { command, cwd, argv }: { command: 'init' | 'update'; cwd: string; argv: string[] },
  behaviour: Behaviour,
): Promise<Outcome> {
  const writes: string[] = [];
  const foreign: ProcessRequest[] = [];
  const order: string[] = [];
  const ports = portsFor(behaviour, { writes, foreign, order });
  let out = '';
  let err = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (err += text), readStdin: async () => '' };
  const make: Factory = command === 'init' ? createInitCommand : createUpdateCommand;
  const code = await make(ports, { version: behaviour.version ?? VERSION }).run(argv, io, cwd as AbsolutePath);
  return { code, out, err, writes, foreign, order };
}

const runUpdate = (cwd: string, argv: string[] = [], behaviour: Behaviour = {}): Promise<Outcome> =>
  drive({ command: 'update', cwd, argv }, behaviour);

function makeTemplate(root: string, name: string, behaviour: Behaviour = {}): Promise<string> {
  const cwd = join(root, name);
  mkdirSync(cwd, { recursive: true });
  git(cwd, 'init', '--quiet', '-b', 'main');
  return drive({ command: 'init', cwd, argv: ['--yes'] }, behaviour).then(({ code, err }) => {
    if (code !== 0) throw new Error(`init exited ${code}: ${err}`);
    commitAll(cwd, 'init');
    return cwd;
  });
}

function makeRoot(): string {
  return realpathSync(mkdtempSync(join(tmpdir(), 'update-')));
}

function copyOf(template: string, root: string, name: string): string {
  const cwd = join(root, name);
  cpSync(template, cwd, { recursive: true, verbatimSymlinks: true });
  return cwd;
}

const removeRoot = (root: string): void => rmSync(root, { recursive: true, force: true });

const read = (cwd: string, relative: string): string => readFileSync(join(cwd, relative), 'utf8');

const write = (cwd: string, relative: string, text: string): void => {
  mkdirSync(join(cwd, relative, '..'), { recursive: true });
  writeFileSync(join(cwd, relative), text);
};

function snapshot(cwd: string, folder = ''): Record<string, string> {
  const found: Record<string, string> = {};
  for (const entry of readdirSync(join(cwd, folder), { withFileTypes: true })) {
    const relative = folder === '' ? entry.name : `${folder}/${entry.name}`;
    if (relative === '.git') continue;
    if (lstatSync(join(cwd, relative)).isSymbolicLink()) found[relative] = `-> ${readlinkSync(join(cwd, relative))}`;
    else if (entry.isDirectory()) Object.assign(found, snapshot(cwd, relative));
    else found[relative] = read(cwd, relative);
  }
  return found;
}

function recordAs(cwd: string, locator: Locator, text: string | undefined): void {
  const path = join(cwd, '.hancrafted/manifest.json');
  const manifest = parseManifest(readFileSync(path, 'utf8'), VERSION);
  const digest = digester(nodePorts(CURRENT_ASSETS).hash);
  const key = partKey(locator);
  const rest = Object.fromEntries(Object.entries(manifest.parts).filter(([name]) => name !== key));
  const entry =
    text === undefined ? {} : { [key]: { policy: 'tool' as const, digest: digest(canonical(locator, text)) } };
  writeFileSync(path, serializeManifest({ ...manifest, parts: { ...rest, ...entry } }));
}

const NEXT = '9.9.10';

const SELF_SIGNALLING_UPDATE = `
import { nodePorts, sourceTreeRoot, treeAssets } from ${JSON.stringify(pathToFileURL(join(sourceTreeRoot(), 'packages/host/src/index.ts')).href)};
import { createUpdateCommand } from ${JSON.stringify(pathToFileURL(join(sourceTreeRoot(), 'packages/init/src/index.ts')).href)};
const real = nodePorts(treeAssets(sourceTreeRoot()));
let sent = false;
const write = (path, text, mode) => {
  real.fs.write(path, text, mode);
  if (!sent) { sent = true; process.kill(process.pid, process.argv[1]); }
};
const run = (request) => request.command === 'git' ? real.proc.run(request) : Promise.resolve({ code: 0, stdout: '', stderr: '', milliseconds: 0 });
const ports = { ...real, fs: { ...real.fs, write }, proc: { ...real.proc, run } };
const io = { out: (text) => process.stdout.write(text), err: (text) => process.stderr.write(text), readStdin: async () => '' };
process.exitCode = await createUpdateCommand(ports, { version: '${NEXT}' }).run(['--force'], io, process.cwd());
`;

function updateSignalledAtFirstWrite(cwd: string, signal: InterruptSignal): { code: number | null; err: string } {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', SELF_SIGNALLING_UPDATE, signal], {
    cwd,
    encoding: 'utf8',
    env: cleanEnvironment(),
  });
  return { code: result.status, err: result.stderr };
}

const OLDER_SEED = assetsWith({ [SEED_ASSET]: (text) => `${text}declare const older: 1;\n` });

const PACK_ADR_ASSET = 'packages/adr/packs/adrs/HCODE-005-naming.md' as AssetId;

const PACK_ADR_FILE = '.archgate/adrs/HCODE-005-naming.md';

const OLDER_PACK = assetsWith({ [PACK_ADR_ASSET]: (text) => `${text}An older sentence.\n` });

const OLDER_BOTH = assetsWith({
  [GRADER_ASSET]: (text) => `${text}export const older = 1;\n`,
  [SEED_ASSET]: (text) => `${text}declare const older: 1;\n`,
});

function legacyHash(folder: string, locale?: string): string {
  const files = (dir: string, prefix: string): [string, Buffer][] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry): [string, Buffer][] => {
      if (entry.isDirectory()) {
        return ['.git', 'node_modules'].includes(entry.name)
          ? []
          : files(join(dir, entry.name), `${prefix}${entry.name}/`);
      }
      return entry.isFile() ? [[`${prefix}${entry.name}`, readFileSync(join(dir, entry.name))]] : [];
    });
  const hash = createHash('sha256');
  for (const [path, body] of files(folder, '').sort(([left], [right]) => left.localeCompare(right, locale))) {
    hash.update(path);
    hash.update(body);
  }
  return hash.digest('hex');
}

async function olderLockTemplate(): Promise<string> {
  const cwd = await makeTemplate(root, 'older-lock');
  const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, { computedHash: string }> };
  for (const [name, entry] of Object.entries(lock.skills)) {
    entry.computedHash = legacyHash(join(cwd, '.agents/skills', name));
  }
  const text = `${JSON.stringify({ ...lock, version: 1 }, null, 2)}\n`;
  const names = Object.keys(lock.skills);
  const nested = names.map((name) => ({ kind: 'skill' as const, name }));
  write(cwd, 'skills-lock.json', text);
  rewriteManifest(cwd, (parts) => {
    for (const name of names) {
      parts[`skill:${name}`] = { policy: 'tool', digest: digestOf(JSON.stringify(lock.skills[name])) };
    }
    parts['file:skills-lock.json'] = {
      policy: 'seed',
      digest: digestOf(canonical({ kind: 'file', path: relPath('skills-lock.json'), nested }, text)),
    };
  });
  commitAll(cwd, 'a version 1 lock an older binary seeded');
  return cwd;
}

let root: string;
let current: string;
let olderBoth: string;
let olderSeed: string;
let olderPack: string;
let withoutGrader: string;
let olderLock: string;
let cwd: string;
let counter = 0;

beforeAll(async () => {
  root = makeRoot();
  current = await makeTemplate(root, 'current');
  olderBoth = await makeTemplate(root, 'older-both', { assets: OLDER_BOTH });
  olderSeed = await makeTemplate(root, 'older-seed', { assets: OLDER_SEED });
  olderPack = await makeTemplate(root, 'older-pack', { assets: OLDER_PACK });
  withoutGrader = await makeTemplate(root, 'without-grader', { assets: assetsWithout(GRADER_ASSET) });
  olderLock = await olderLockTemplate();
}, 240_000);

afterAll(() => removeRoot(root), 120_000);

beforeEach(() => {
  counter += 1;
  cwd = copyOf(current, root, `case-${counter}`);
});

const useCopyOf = (template: string): void => {
  counter += 1;
  cwd = copyOf(template, root, `case-${counter}`);
};

const status = (): string => git(cwd, 'status', '--porcelain');

const OXLINT = '.oxlintrc.json';

const VERIFY_SCRIPT = relPath('package.json');

const GRADER_REPLACE = `replace file:${GRADER_FILE}`;

const VERSION_REPLACE = 'replace json:harness.config.json#/hancraftedVersion';

const SEED_OFFER = `offer file:${SEED_FILE}`;

const OLDER_SEED_LINE = '-declare const older: 1;';

const OLDER_GRADER_LINE = '-export const older = 1;';

const SUITE = 'evals/skills/example';

const SUITE_TEST = `${SUITE}/graders/code/echoes-the-message/grade.test.ts`;

const NEW_SUITE_FILES = [
  `${SUITE}/cases/example/proof/proof.json`,
  `${SUITE}/cases/example/proof/EX01.good.md`,
  `${SUITE}/cases/example/proof/EX01.bad.md`,
  `${SUITE}/graders/code/echoes-the-message/examples/says-the-message.md`,
  `${SUITE}/graders/code/echoes-the-message/examples/says-something-else.md`,
  `${SUITE}/graders/code/echoes-the-message/examples/says-the-message-in-capitals.md`,
];

const createdSuiteLines = (out: string): string[] =>
  out.split('\n').filter((line) => line.startsWith(`create file:${SUITE}/`) || line.startsWith('create file:skills/'));

function seedOlderSuite(cwd: string, test = `${read(cwd, SUITE_TEST)}export const older = 1;\n`): void {
  for (const path of NEW_SUITE_FILES) rmSync(join(cwd, path));
  write(cwd, SUITE_TEST, test);
  rewriteManifest(cwd, (parts) => {
    for (const path of NEW_SUITE_FILES) delete parts[`file:${path}`];
    parts[`file:${SUITE_TEST}`] = {
      policy: 'seed',
      digest: digestOf(canonical({ kind: 'file', path: relPath(SUITE_TEST) }, test)),
    };
  });
  commitAll(cwd, 'the example suite an older binary seeded');
}

interface PackageJson {
  devDependencies: Record<string, string>;
  scripts: Record<string, string>;
}

function editPackage(cwd: string, change: (manifest: PackageJson) => void): void {
  const manifest = JSON.parse(read(cwd, 'package.json')) as PackageJson;
  change(manifest);
  write(cwd, 'package.json', `${JSON.stringify(manifest, null, 2)}\n`);
}

function rewriteManifest(cwd: string, change: (parts: Record<string, unknown>) => void, dropLabels = false): void {
  const path = join(cwd, '.hancrafted/manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as { parts: Record<string, unknown>; labels?: unknown };
  change(manifest.parts);
  if (dropLabels) delete manifest.labels;
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
}

const digestOf = (text: string): string => digester(nodePorts(CURRENT_ASSETS).hash)(text);

const NPM_INSTALL = ['install', '--save-dev', '--save-exact=false', '--save-prefix=~'];

const PROMPTFOO_KEY = 'json:package.json#/devDependencies/promptfoo';

const DEV_DEPENDENCY_KEY = 'json:package.json#/devDependencies/';

function unrecordedPromptfoo(cwd: string, range: string): void {
  editPackage(cwd, ({ devDependencies }) => {
    devDependencies.promptfoo = range;
  });
  rewriteManifest(cwd, (parts) => {
    for (const key of Object.keys(parts)) if (key.startsWith(DEV_DEPENDENCY_KEY)) delete parts[key];
  });
  commitAll(cwd, 'the first init that wrote a manifest, which recorded no dev dependency');
}

function handInstalledPromptfoo(cwd: string): void {
  editPackage(cwd, ({ devDependencies }) => {
    devDependencies.promptfoo = '~0.127.0';
  });
  commitAll(cwd, 'promptfoo installed by hand');
}

const npmInstalls = (outcome: Outcome): string[][] =>
  outcome.foreign.filter(({ command }) => command === 'npm').map(({ args }) => [...args]);

const skillsInstalls = (outcome: Outcome): number =>
  outcome.foreign.filter(({ args }) => args.includes('experimental_install')).length;

const BY_HAND = 'export const byHand = 1;\n';
const SEED_BY_HAND = 'declare const byHand: 1;\n';
const IGNORED = 'coverage/';

const handWritten = (): void => {
  useCopyOf(current);
  rmSync(join(cwd, '.hancrafted'), { recursive: true });
  write(cwd, GRADER_FILE, BY_HAND);
  write(cwd, SEED_FILE, SEED_BY_HAND);
  rmSync(join(cwd, OXLINT));
  write(cwd, '.gitignore', read(cwd, '.gitignore').replace(`${IGNORED}\n`, ''));
  git(cwd, 'add', '-A');
  git(cwd, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '--amend', '--no-edit');
};

const allMatch = (): void => {
  useCopyOf(current);
  rmSync(join(cwd, '.hancrafted'), { recursive: true });
  git(cwd, 'add', '-A');
  git(cwd, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '--amend', '--no-edit');
};

const VITE_KEY = 'json:package.json#/devDependencies/vite';

const forgetVite = (cwd: string): void =>
  rewriteManifest(cwd, (parts) => {
    delete parts[VITE_KEY];
  });

function viteLockedOnlyAsPeer(cwd: string, version: string): void {
  editPackage(cwd, ({ devDependencies }) => {
    delete devDependencies.vite;
  });
  const lock = {
    name: 'adopter',
    lockfileVersion: 3,
    packages: { '': { name: 'adopter' }, 'node_modules/vite': { version, dev: true, peer: true } },
  };
  write(cwd, 'package-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
  commitAll(cwd, `vite ${version} locked only as the peer of vitest`);
}

function viteDeclared(cwd: string, range: string, version: string): void {
  editPackage(cwd, ({ devDependencies }) => {
    devDependencies.vite = range;
  });
  const lock = {
    name: 'adopter',
    lockfileVersion: 3,
    packages: { '': { name: 'adopter' }, 'node_modules/vite': { version, dev: true } },
  };
  write(cwd, 'package-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
  commitAll(cwd, `the adopter declares vite ${range}`);
}

function viteDeclaredIn(cwd: string, field: string, version: string): void {
  editPackage(cwd, (manifest) => {
    delete manifest.devDependencies.vite;
    Object.assign(manifest, { [field]: { vite: `^${version}` } });
  });
  const lock = {
    name: 'adopter',
    lockfileVersion: 3,
    packages: { '': { name: 'adopter' }, 'node_modules/vite': { version } },
  };
  write(cwd, 'package-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
  commitAll(cwd, `the adopter declares vite ${version} in ${field}`);
}

function typescriptDeclared(cwd: string, version: string): void {
  editPackage(cwd, ({ devDependencies }) => {
    devDependencies.typescript = `^${version}`;
  });
  const lock = {
    name: 'adopter',
    lockfileVersion: 3,
    packages: { '': { name: 'adopter' }, 'node_modules/typescript': { version, dev: true } },
  };
  write(cwd, 'package-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
  commitAll(cwd, `the adopter declares typescript ${version}`);
}

const VITE_RANGE_PLANNED = 'vite@^6.4.0';

const VITE_EFFECT = /effect npm install[^\n]* vite@/;

const VITE_KEPT =
  'keep   vite 5.4.0 (package-lock.json) is outside ^6.4.0 || ^7.0.0 || ^8.0.0, the range hancrafted ships; it is left as is. Run npm install -D "vite@^6.4.0 || ^7.0.0 || ^8.0.0" to move it.';

const UNION_DEV = 'husky';

const UNION_DEV_KEY = `json:package.json#/devDependencies/${UNION_DEV}`;

function toolScript(): string {
  const prefix = 'json:package.json#/scripts/';
  const tool = Object.entries(manifestOf(current).parts).find(
    ([name, recorded]) => name.startsWith(prefix) && recorded.policy === 'tool',
  );
  return (tool?.[0] ?? prefix).slice(prefix.length);
}

const manifestOf = (folder: string) => parseManifest(read(folder, '.hancrafted/manifest.json'), VERSION);

function recordIn(folder: string, key: string): unknown {
  const parts: Record<string, unknown> = manifestOf(folder).parts;
  return parts[key];
}

const PACK_CATALOG = 'packages/adr/packs/packs.json';

const SYNCED_SENTENCE = 'A sentence adr sync brought from the edited pack.\n';

const CONFIG_JSON = '.archgate/config.json';

const HANDED_OFF_PREFIXES = [
  'file:.archgate/adrs/',
  'file:.archgate/rules.d.ts',
  'file:.archgate/rule-context.testing.ts',
  `json:${CONFIG_JSON}#/domains/`,
  'link:.claude/rules/',
];

const PACK_PATH_PREFIXES = HANDED_OFF_PREFIXES.filter((prefix) => !prefix.startsWith('json:')).map((prefix) =>
  prefix.slice(prefix.indexOf(':') + 1),
);

const handedOffKeys = (folder: string): string[] =>
  Object.keys(manifestOf(folder).parts).filter((key) => HANDED_OFF_PREFIXES.some((prefix) => key.startsWith(prefix)));

const firstRulesLink = (folder: string): string =>
  Object.keys(snapshot(folder)).find((path) => path.startsWith('.claude/rules/')) ?? '';

function commitIfChanged(folder: string, message: string): void {
  if (git(folder, 'status', '--porcelain') !== '') commitAll(folder, message);
}

function holdPackSources(): void {
  write(cwd, PACK_CATALOG, '{}\n');
  commitAll(cwd, 'track the pack sources');
}

async function handedToAdrSync(): Promise<void> {
  holdPackSources();
  await runUpdate(cwd);
  commitIfChanged(cwd, 'hand the pack paths to adr sync');
}

function syncEditedPack(): void {
  write(cwd, PACK_ADR_FILE, `${read(cwd, PACK_ADR_FILE)}${SYNCED_SENTENCE}`);
  commitAll(cwd, 'adr sync after a pack edit');
}

function renameDomainPrefix(folder: string): void {
  const config = JSON.parse(read(folder, CONFIG_JSON)) as { domains: Record<string, string> };
  config.domains['harness-adr'] = 'HADX';
  write(folder, CONFIG_JSON, `${JSON.stringify(config, null, 2)}\n`);
}

function choosePacks(folder: string, packs: (chosen: string[]) => string[]): void {
  const config = JSON.parse(read(folder, 'harness.config.json')) as { adrPacks: string[] };
  write(folder, 'harness.config.json', `${JSON.stringify({ ...config, adrPacks: packs(config.adrPacks) }, null, 2)}\n`);
  commitAll(folder, 'choose the ADR packs');
}

const EVL_ADR_FILE = '.archgate/adrs/EVL-004-grader-contracts.md';

const EVL_LINK = '.claude/rules/evl-004-grader-contracts.md';

async function deliveredEvlThenDropped(folder: string): Promise<void> {
  choosePacks(folder, (chosen) => [...chosen, 'evl']);
  await runUpdate(folder);
  commitAll(folder, 'deliver the EVL pack');
  choosePacks(folder, (chosen) => chosen.filter((pack) => pack !== 'evl'));
}

const domainsIn = (folder: string): Record<string, string> =>
  (JSON.parse(read(folder, CONFIG_JSON)) as { domains: Record<string, string> }).domains;

const RETIRED_ADR_FILE = '.archgate/adrs/GEN-001-adr.md';

const RETIRED_LINK = '.claude/rules/gen-001-adr.md';

function stubGitFailingLsFiles(): string {
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const bin = join(root, `git-stub-${counter}`);
  mkdirSync(bin, { recursive: true });
  const script = `#!/bin/sh\nif [ "$1" = ls-files ]; then echo 'fatal: index file corrupt' >&2; exit 128; fi\nexec '${real}' "$@"\n`;
  writeFileSync(join(bin, 'git'), script);
  chmodSync(join(bin, 'git'), 0o755);
  return bin;
}

describe('success cases', () => {
  describe('a repo made by this binary', () => {
    it('writes nothing and runs no effect on a second run', async () => {
      // ARRANGE
      const inSync = /already at 9\.9\.9/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toMatch(inSync);
      expect(outcome.writes).toEqual([]);
      expect(outcome.foreign).toEqual([]);
    });

    it('exits 0 from --check with nothing written', async () => {
      // ARRANGE
      const args = ['--check'];
      // ACT
      const outcome = await runUpdate(cwd, args);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.writes).toEqual([]);
    });

    it('reads a CRLF checkout of a tool file as the same text, not an edit', async () => {
      // ARRANGE
      write(cwd, OXLINT, read(cwd, OXLINT).replaceAll('\n', '\r\n'));
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('a repo made by an older binary', () => {
    const makeOlder = (): void => {
      useCopyOf(olderBoth);
      write(cwd, 'legacy/old.txt', 'retired file\n');
      recordAs(cwd, { kind: 'file', path: relPath('legacy/old.txt') }, 'retired file\n');
      recordAs(cwd, { kind: 'file', path: relPath(OXLINT) }, undefined);
      rmSync(join(cwd, OXLINT));
      const manifest = JSON.parse(read(cwd, 'package.json')) as { scripts: Record<string, string> };
      manifest.scripts.verify = 'old verify';
      write(cwd, 'package.json', `${JSON.stringify(manifest, null, 2)}\n`);
      recordAs(cwd, { kind: 'json', path: VERIFY_SCRIPT, pointer: '/scripts/verify' }, '"old verify"');
      commitAll(cwd);
    };

    it('lists replace, create, delete and offer lines and writes none of the seed', async () => {
      // ARRANGE
      makeOlder();
      const seedBefore = read(cwd, SEED_FILE);
      const lines = [
        GRADER_REPLACE,
        VERSION_REPLACE,
        'create file:.oxlintrc.json',
        'delete file:legacy/old.txt',
        'replace json:package.json#/scripts/verify',
        SEED_OFFER,
        OLDER_SEED_LINE,
      ];
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(0);
      for (const line of lines) expect(outcome.out).toContain(line);
      expect(read(cwd, SEED_FILE)).toBe(seedBefore);
    });

    it('converges on a fresh render with the same manifest, then writes nothing', async () => {
      // ARRANGE
      makeOlder();
      const fresh = await makeTemplate(join(root, `fresh-${counter}`), 'older-both', { version: NEXT });
      // ACT
      const first = await runUpdate(cwd, ['--force'], { version: NEXT });
      commitAll(cwd);
      const second = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(first.code).toBe(0);
      expect(snapshot(cwd)).toEqual(snapshot(fresh));
      expect(readdirSync(cwd)).not.toContain('legacy');
      expect(second.code).toBe(0);
      expect(second.writes).toEqual([]);
    });

    it('exits 1 from --check on a clean tree with drift and writes nothing', async () => {
      // ARRANGE
      makeOlder();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--check'], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.writes).toEqual([]);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('exits 1 from --check on a dirty tree and writes nothing', async () => {
      // ARRANGE
      makeOlder();
      write(cwd, 'scratch.txt', 'uncommitted\n');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--check'], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(GRADER_REPLACE);
      expect(outcome.writes).toEqual([]);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('an ADR a pack shipped in an older binary', () => {
    it('is replaced with the ADR this binary ships', async () => {
      // ARRANGE
      useCopyOf(olderPack);
      const shipped = CURRENT.text(PACK_ADR_ASSET);
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(`replace file:${PACK_ADR_FILE}`);
      expect(read(cwd, PACK_ADR_FILE)).toBe(shipped);
    });
  });

  describe('a repo that holds the pack sources', () => {
    it('exits 0 from --check after adr sync rewrote a pack ADR, and update leaves the ADR', async () => {
      // ARRANGE
      await handedToAdrSync();
      syncEditedPack();
      const synced = read(cwd, PACK_ADR_FILE);
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(checked.code).toBe(0);
      expect(updated.code).toBe(0);
      expect(updated.writes).not.toContain(join(cwd, PACK_ADR_FILE));
      expect(read(cwd, PACK_ADR_FILE)).toBe(synced);
    });

    it('drops the records of the pack files, links and domains and writes nothing to them', async () => {
      // ARRANGE
      holdPackSources();
      const before = snapshot(cwd);
      const manifestPath = '.hancrafted/manifest.json';
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.writes).toEqual([join(cwd, manifestPath)]);
      expect(handedOffKeys(cwd)).toEqual([]);
      expect({ ...snapshot(cwd), [manifestPath]: '' }).toEqual({ ...before, [manifestPath]: '' });
    });

    it('drops the record of a pack ADR, a rules link and a domain that changed, with no conflict', async () => {
      // ARRANGE
      holdPackSources();
      write(cwd, PACK_ADR_FILE, `${read(cwd, PACK_ADR_FILE)}${SYNCED_SENTENCE}`);
      const link = firstRulesLink(cwd);
      rmSync(join(cwd, link));
      symlinkSync('../../.archgate/adrs/HCODE-005-naming.md', join(cwd, link));
      renameDomainPrefix(cwd);
      commitAll(cwd, 'adr sync after a pack edit');
      const before = snapshot(cwd);
      const noConflict = /0 conflict\(s\)/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toMatch(noConflict);
      expect(handedOffKeys(cwd)).toEqual([]);
      expect(snapshot(cwd)[PACK_ADR_FILE]).toBe(before[PACK_ADR_FILE]);
      expect(snapshot(cwd)[link]).toBe(before[link]);
      expect(snapshot(cwd)[CONFIG_JSON]).toBe(before[CONFIG_JSON]);
    });

    it('leaves a rules link adr sync repointed', async () => {
      // ARRANGE
      await handedToAdrSync();
      const link = firstRulesLink(cwd);
      rmSync(join(cwd, link));
      symlinkSync('../../.archgate/adrs/HCODE-005-naming.md', join(cwd, link));
      commitAll(cwd, 'adr sync repointed a link');
      const before = snapshot(cwd);
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd);
      // ASSERT
      expect(checked.code).toBe(0);
      expect(updated.code).toBe(0);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('drops the records of a pack the selection no longer holds, with no delete and no conflict', async () => {
      // ARRANGE
      await deliveredEvlThenDropped(cwd);
      holdPackSources();
      const before = snapshot(cwd);
      const noConflict = /0 conflict\(s\)/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toMatch(noConflict);
      expect(handedOffKeys(cwd)).toEqual([]);
      expect(snapshot(cwd)[EVL_ADR_FILE]).toBe(before[EVL_ADR_FILE]);
      expect(snapshot(cwd)[EVL_LINK]).toBe(before[EVL_LINK]);
      expect(snapshot(cwd)[CONFIG_JSON]).toBe(before[CONFIG_JSON]);
    });

    it('keeps a domain adr sync carries for a project ADR after its pack was dropped', async () => {
      // ARRANGE
      await deliveredEvlThenDropped(cwd);
      for (const path of Object.keys(snapshot(cwd)).filter((name) => /\/(EVL|evl)-00\d-/.test(name)))
        rmSync(join(cwd, path));
      write(cwd, '.archgate/adrs/EVL-099-own-eval-rule.md', '# Own eval rule\n');
      commitAll(cwd, 'adr sync dropped the pack, the project keeps an EVL ADR');
      holdPackSources();
      const carried = { 'harness-eval': 'EVL' };
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd);
      // ASSERT
      expect(checked.out).not.toContain(`json:${CONFIG_JSON}#/domains/harness-eval`);
      expect(updated.code).toBe(0);
      expect(domainsIn(cwd)).toMatchObject(carried);
      expect(handedOffKeys(cwd)).toEqual([]);
    });

    it('drops the records of a retired pack ADR and its link and leaves both to adr sync', async () => {
      // ARRANGE
      const text = '# A retired pack ADR\n';
      const target = '../../.archgate/adrs/GEN-001-adr.md';
      write(cwd, RETIRED_ADR_FILE, text);
      symlinkSync(target, join(cwd, RETIRED_LINK));
      recordAs(cwd, { kind: 'file', path: relPath(RETIRED_ADR_FILE) }, text);
      recordAs(cwd, { kind: 'link', path: relPath(RETIRED_LINK) }, target);
      commitAll(cwd, 'a pack ADR the packs have since retired');
      holdPackSources();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(recordIn(cwd, `file:${RETIRED_ADR_FILE}`)).toBeUndefined();
      expect(recordIn(cwd, `link:${RETIRED_LINK}`)).toBeUndefined();
      expect(snapshot(cwd)[RETIRED_ADR_FILE]).toBe(before[RETIRED_ADR_FILE]);
      expect(snapshot(cwd)[RETIRED_LINK]).toBe(before[RETIRED_LINK]);
    });

    it('leaves a domain prefix adr sync changed', async () => {
      // ARRANGE
      await handedToAdrSync();
      renameDomainPrefix(cwd);
      commitAll(cwd, 'adr sync changed a domain');
      const before = snapshot(cwd);
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd);
      // ASSERT
      expect(checked.code).toBe(0);
      expect(updated.code).toBe(0);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('drops the pack records and deletes no pack path after archgate left the integrations', async () => {
      // ARRANGE
      holdPackSources();
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      config.integrations = config.integrations.filter((id) => id !== 'archgate');
      write(cwd, 'harness.config.json', `${JSON.stringify(config, null, 2)}\n`);
      commitAll(cwd, 'drop archgate from the integrations');
      const packPaths = Object.entries(snapshot(cwd)).filter(([path]) =>
        PACK_PATH_PREFIXES.some((prefix) => path.startsWith(prefix)),
      );
      const domains = domainsIn(cwd);
      const noConflict = /0 conflict\(s\)/;
      // ACT
      const updated = await runUpdate(cwd);
      commitIfChanged(cwd, 'update without archgate');
      const checked = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(updated.code).toBe(0);
      expect(updated.out).toMatch(noConflict);
      expect(handedOffKeys(cwd)).toEqual([]);
      expect(packPaths).not.toEqual([]);
      for (const [path, text] of packPaths) expect(snapshot(cwd)[path]).toBe(text);
      expect(domainsIn(cwd)).toEqual(domains);
      expect(checked.code).toBe(0);
    });
  });

  describe('the docs check the drive skill extends', () => {
    it('ships check:docs with the learnings check the drive setup appends, so update keeps it', async () => {
      // ARRANGE
      const learnings =
        'hancrafted markdown check --root docs/agents/skill-home/learnings/drive ' +
        '--config .agents/skills/learnings/markdown-harness.config.yaml && ' +
        'node .agents/skills/learnings/scripts/learnings.ts check';
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      const scripts = (JSON.parse(read(cwd, 'package.json')) as { scripts: Record<string, string> }).scripts;
      expect(scripts['check:docs'].endsWith(` && ${learnings}`)).toBe(true);
      expect(outcome.code).toBe(0);
    });

    it('reads a script an older init recorded before the drive setup appended to it as ours, and replaces it', async () => {
      // ARRANGE
      const learnings =
        'hancrafted markdown check --root docs/agents/skill-home/learnings/drive ' +
        '--config .agents/skills/learnings/markdown-harness.config.yaml && ' +
        'node .agents/skills/learnings/scripts/learnings.ts check';
      const older = 'hancrafted markdown check';
      const manifest = JSON.parse(read(cwd, 'package.json')) as { scripts: Record<string, string> };
      write(
        cwd,
        'package.json',
        `${JSON.stringify({ ...manifest, scripts: { ...manifest.scripts, 'check:docs': `${older} && ${learnings}` } }, null, 2)}\n`,
      );
      rewriteManifest(cwd, (parts) => {
        parts['json:package.json#/scripts/check:docs'] = { policy: 'tool', digest: digestOf(JSON.stringify(older)) };
      });
      commitAll(cwd, 'an init from before check:docs shipped the learnings check');
      // ACT
      const outcome = await runUpdate(cwd);
      const again = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('replace json:package.json#/scripts/check:docs');
      expect(again.code).toBe(0);
    });

    it('still refuses a script the user changed after the drive setup appended to it', async () => {
      // ARRANGE
      const older = 'hancrafted markdown check';
      const manifest = JSON.parse(read(cwd, 'package.json')) as { scripts: Record<string, string> };
      write(
        cwd,
        'package.json',
        `${JSON.stringify({ ...manifest, scripts: { ...manifest.scripts, 'check:docs': `${older} && my-check` } }, null, 2)}\n`,
      );
      rewriteManifest(cwd, (parts) => {
        parts['json:package.json#/scripts/check:docs'] = { policy: 'tool', digest: digestOf(JSON.stringify(older)) };
      });
      commitAll(cwd, 'the user adds a check');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain('conflict edited json:package.json#/scripts/check:docs');
    });
  });

  describe('seeds', () => {
    it('shows an unedited seed with a changed template as an offer with its diff, and exits 0 on update and --check', async () => {
      // ARRANGE
      useCopyOf(olderSeed);
      const before = snapshot(cwd);
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd);
      // ASSERT
      expect(checked.code).toBe(0);
      expect(checked.out).toContain(SEED_OFFER);
      expect(updated.code).toBe(0);
      expect(updated.out).toContain(OLDER_SEED_LINE);
      expect(updated.writes).toEqual([]);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('writes the offered seed only under --force', async () => {
      // ARRANGE
      useCopyOf(olderSeed);
      const shipped = read(current, SEED_FILE);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, SEED_FILE)).toBe(shipped);
    });

    it('creates a seed that is missing and was never recorded', async () => {
      // ARRANGE
      rmSync(join(cwd, '.nvmrc'));
      recordAs(cwd, { kind: 'file', path: relPath('.nvmrc') }, undefined);
      commitAll(cwd);
      const shipped = '24\n';
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, '.nvmrc')).toBe(shipped);
    });
  });

  describe('an example eval suite an older binary seeded', () => {
    it('offers the changed grader test and creates none of the suite files the older binary did not seed', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const before = snapshot(cwd);
      const none: string[] = [];
      const upgrade = `Run hancrafted update --force=${SUITE_TEST} to upgrade the suite.`;
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd);
      // ASSERT
      expect(checked.code).toBe(0);
      expect(checked.out).toContain(`offer file:${SUITE_TEST}`);
      expect(checked.out).toContain(upgrade);
      expect(createdSuiteLines(checked.out)).toEqual(none);
      expect(updated.code).toBe(0);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('upgrades the whole suite to what this binary seeds under --force, then --check finds nothing', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const shipped = Object.fromEntries([SUITE_TEST, ...NEW_SUITE_FILES].map((path) => [path, read(current, path)]));
      // ACT
      const forced = await runUpdate(cwd, ['--force']);
      commitAll(cwd);
      const again = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(forced.code).toBe(0);
      expect(Object.fromEntries(Object.keys(shipped).map((path) => [path, read(cwd, path)]))).toEqual(shipped);
      expect(again.code).toBe(0);
      expect(again.writes).toEqual([]);
    });

    it('upgrades the suite when --force names the offered grader test', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const shipped = NEW_SUITE_FILES.map((path) => read(current, path));
      // ACT
      const forced = await runUpdate(cwd, [`--force=${SUITE_TEST}`]);
      // ASSERT
      expect(forced.code).toBe(0);
      expect(NEW_SUITE_FILES.map((path) => read(cwd, path))).toEqual(shipped);
    });

    it('upgrades the suite under --force when only the example skill markdown was edited', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const skill = 'skills/example/SKILL.md';
      const edited = `${read(cwd, skill)}Mine.\n`;
      write(cwd, skill, edited);
      commitAll(cwd, 'the adopter edits the example skill');
      const shipped = [SUITE_TEST, ...NEW_SUITE_FILES].map((path) => read(current, path));
      // ACT
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(forced.code).toBe(0);
      expect(read(cwd, skill)).toBe(edited);
      expect([SUITE_TEST, ...NEW_SUITE_FILES].map((path) => read(cwd, path))).toEqual(shipped);
    });
  });

  describe('a seeded skills-lock.json whose curated entry the user edited', () => {
    const editEntry = (): void => {
      useCopyOf(olderLock);
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, { ref: string }> };
      lock.skills['ask-matt'].ref = 'mine';
      write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
      commitAll(cwd);
    };

    it('refuses the edited entry as conflict edited and offers the changed seed, writing nothing', async () => {
      // ARRANGE
      editEntry();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain('conflict edited skill:ask-matt');
      expect(outcome.out).toContain('offer file:skills-lock.json');
      expect(outcome.out).toContain('    -  "version": 1,');
      expect(outcome.out).toContain('    +  "version": 2,');
      expect(snapshot(cwd)).toEqual(before);
    });

    it('keeps the edited entry under --keep=skills-lock.json and only offers the seed', async () => {
      // ARRANGE
      editEntry();
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=skills-lock.json']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as {
        version: number;
        skills: Record<string, { ref: string }>;
      };
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('offer file:skills-lock.json');
      expect(outcome.out).toContain('    -  "version": 1,');
      expect(outcome.out).toContain('    +  "version": 2,');
      expect(outcome.out).toMatch(/^ {7}"skills": \{$/m);
      expect(outcome.out).not.toContain('"ref": "mine"');
      expect(lock.skills['ask-matt'].ref).toBe('mine');
      expect(lock.version).toBe(1);
    });

    it('keeps the edited entry when --force takes the seed and --keep holds the entries', async () => {
      // ARRANGE
      editEntry();
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=skills-lock.json', '--force']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as {
        version: number;
        skills: Record<string, { ref: string }>;
      };
      expect(outcome.code).toBe(0);
      expect(lock.version).toBe(2);
      expect(lock.skills['ask-matt'].ref).toBe('mine');
    });

    it('keeps a deleted entry out when --force takes the seed and --keep holds the entries', async () => {
      // ARRANGE
      useCopyOf(olderLock);
      const before = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, unknown> };
      delete before.skills['ask-matt'];
      write(cwd, 'skills-lock.json', `${JSON.stringify(before, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=skills-lock.json', '--force']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { version: number; skills: Record<string, unknown> };
      expect(outcome.code).toBe(0);
      expect(lock.version).toBe(2);
      expect(Object.keys(lock.skills)).not.toContain('ask-matt');
    });

    it('puts the shipped entry back under --force and reinstalls the skills', async () => {
      // ARRANGE
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, { ref: string }> };
      const shipped = lock.skills['ask-matt'].ref;
      lock.skills['ask-matt'].ref = 'mine';
      write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      const after = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, { ref: string }> };
      expect(outcome.code).toBe(0);
      expect(after.skills['ask-matt'].ref).toBe(shipped);
      expect(outcome.foreign.some(({ args }) => args.includes('experimental_install'))).toBe(true);
    });

    it('refuses a curated entry the user deleted as conflict deleted, and --force brings it back', async () => {
      // ARRANGE
      const removed = 'ask-matt';
      const before = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, unknown> };
      delete before.skills[removed];
      write(cwd, 'skills-lock.json', `${JSON.stringify(before, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const refused = await runUpdate(cwd);
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { version: number; skills: Record<string, unknown> };
      expect(refused.code).toBe(1);
      expect(refused.out).toContain('conflict deleted skill:ask-matt');
      expect(forced.code).toBe(0);
      expect(Object.keys(lock.skills)).toContain(removed);
    });

    it('refuses an edited folder the reinstall a bare --force starts would put back, while the lock is version 1', async () => {
      // ARRANGE
      editEntry();
      write(cwd, '.agents/skills/cleanup/SKILL.md', 'my own words\n');
      commitAll(cwd, 'the user edits cleanup');
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out.match(/^conflict edited folder:.*$/gm)).toEqual([
        'conflict edited folder:.agents/skills/cleanup',
      ]);
      expect(status()).toBe('');
    });
  });

  describe('--keep', () => {
    it('keeps an edited tool file from then on, and --force=<path> takes it back', async () => {
      // ARRANGE
      const edited = '{}\n';
      const keptLine = 'kept file:.oxlintrc.json';
      write(cwd, OXLINT, edited);
      commitAll(cwd);
      // ACT
      const keeping = await runUpdate(cwd, [`--keep=${OXLINT}`]);
      commitAll(cwd);
      const later = await runUpdate(cwd);
      const forced = await runUpdate(cwd, [`--force=${OXLINT}`]);
      // ASSERT
      expect(keeping.code).toBe(0);
      expect(later.code).toBe(0);
      expect(later.out).toContain(keptLine);
      expect(later.writes).toEqual([]);
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
      expect(forced.code).toBe(0);
    });
  });

  describe('union and link parts', () => {
    const IGNORED = 'coverage/';

    const dropLine = (line: string): void => {
      write(cwd, '.gitignore', read(cwd, '.gitignore').replace(`${line}\n`, ''));
      commitAll(cwd);
    };

    it('leaves out a line of .gitignore the user removed and lists it as kept removed', async () => {
      // ARRANGE
      dropLine(IGNORED);
      const kept = `kept removed line:.gitignore#${IGNORED}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(kept);
      expect(outcome.out).toContain('update: already at 9.9.9');
      expect(read(cwd, '.gitignore').split('\n')).not.toContain(IGNORED);
    });

    it('reads union lines from the init commit when the manifest records none', async () => {
      // ARRANGE
      const path = join(cwd, '.hancrafted/manifest.json');
      const manifest = parseManifest(readFileSync(path, 'utf8'), VERSION);
      const owned = Object.entries(manifest.parts).filter(([, recorded]) => recorded.policy !== 'union');
      writeFileSync(path, serializeManifest({ ...manifest, parts: Object.fromEntries(owned) }));
      commitAll(cwd, 'a manifest from before union records');
      dropLine(IGNORED);
      const kept = `kept removed line:.gitignore#${IGNORED}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(kept);
      expect(read(cwd, '.gitignore').split('\n')).not.toContain(IGNORED);
    });

    it('adds back a removed line under --force=.gitignore', async () => {
      // ARRANGE
      dropLine(IGNORED);
      // ACT
      const outcome = await runUpdate(cwd, ['--force=.gitignore']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, '.gitignore').split('\n')).toContain(IGNORED);
    });

    it('adds a line the tool never wrote before', async () => {
      // ARRANGE
      recordAs(cwd, { kind: 'line', path: relPath('.gitignore'), line: IGNORED }, undefined);
      dropLine(IGNORED);
      const created = `create line:.gitignore#${IGNORED}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(created);
      expect(read(cwd, '.gitignore').split('\n')).toContain(IGNORED);
    });

    it('leaves out an allow-list entry the user removed from .claude/settings.json', async () => {
      // ARRANGE
      const settings = JSON.parse(read(cwd, '.claude/settings.json')) as { permissions: { allow: string[] } };
      const [removed, ...rest] = settings.permissions.allow;
      settings.permissions.allow = rest;
      write(cwd, '.claude/settings.json', `${JSON.stringify(settings, null, 2)}\n`);
      commitAll(cwd);
      const item = {
        kind: 'jsonItem',
        path: relPath('.claude/settings.json'),
        pointer: '/permissions/allow',
        item: removed,
      };
      const kept = `kept removed ${partKey(item as Locator)}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(kept);
      expect(read(cwd, '.claude/settings.json')).not.toContain(JSON.stringify(removed));
    });

    it('creates a rules link the user deleted and committed only under --force', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const target = snapshot(cwd)[link];
      rmSync(join(cwd, link));
      commitAll(cwd);
      // ACT
      const refused = await runUpdate(cwd);
      const forced = await runUpdate(cwd, [`--force=${link}`]);
      // ASSERT
      expect(refused.code).toBe(1);
      expect(forced.code).toBe(0);
      expect(snapshot(cwd)[link]).toBe(target);
    });
  });

  describe('a repo made before per-skill markdown configs', () => {
    const SKILL_CONFIG_FILE = 'skills/example/markdown-harness.config.yaml';
    const SKILL_CONFIG_LOCATOR: Locator = { kind: 'file', path: relPath(SKILL_CONFIG_FILE) };

    it('does not record the per-skill config in the manifest init writes', () => {
      // ARRANGE
      const manifest = parseManifest(read(current, '.hancrafted/manifest.json'), VERSION);
      // ACT
      const recorded = Object.keys(manifest.parts);
      // ASSERT
      expect(recorded).not.toContain(partKey(SKILL_CONFIG_LOCATOR));
    });

    it('does not create the config next to the old SKILL.md, and check:docs stays green', async () => {
      // ARRANGE
      rmSync(join(cwd, SKILL_CONFIG_FILE));
      recordAs(cwd, SKILL_CONFIG_LOCATOR, undefined);
      commitAll(cwd, 'pre-U6b');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.writes.filter((path) => path.endsWith('markdown-harness.config.yaml'))).toEqual([]);
      expect(readdirSync(join(cwd, 'skills/example'))).toEqual(['SKILL.md']);
    });

    it('leaves no orphan config in a renamed example folder', async () => {
      // ARRANGE
      rmSync(join(cwd, 'skills/example'), { recursive: true });
      recordAs(cwd, SKILL_CONFIG_LOCATOR, undefined);
      commitAll(cwd, 'example removed');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.writes.filter((path) => path.endsWith('markdown-harness.config.yaml'))).toEqual([]);
      expect(readdirSync(join(cwd, 'skills')).includes('example')).toBe(false);
    });
  });

  describe('a repo made before the manifest', () => {
    const legacy = (): void => {
      useCopyOf(olderBoth);
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      const config = relPath('harness.config.json');
      const without = ['integrations', 'oxlintRules', 'huskyHooks'].reduce<string | undefined>(
        (text, key) => inject({ kind: 'json', path: config, pointer: `/${key}` }, text, undefined),
        read(cwd, config),
      );
      write(cwd, config, without ?? '');
      git(cwd, 'add', '-A');
      git(cwd, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '--amend', '--no-edit');
    };

    it('replaces an unedited older file, infers the setup choices and records the manifest', async () => {
      // ARRANGE
      legacy();
      const wanted = JSON.parse(read(current, 'harness.config.json')) as Record<string, unknown>;
      const lines = [
        GRADER_REPLACE,
        SEED_OFFER,
        'bootstrap: no .hancrafted/manifest.json',
        'record .hancrafted/manifest.json',
      ];
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      for (const line of lines) expect(outcome.out).toContain(line);
      expect(outcome.out).toMatch(/inferred integrations: .*archgate/);
      const config = JSON.parse(read(cwd, 'harness.config.json')) as Record<string, unknown>;
      for (const key of ['integrations', 'oxlintRules', 'huskyHooks']) expect(config[key]).toEqual(wanted[key]);
      expect(read(cwd, GRADER_FILE)).toBe(read(current, GRADER_FILE));
      const recorded = (folder: string): string[] =>
        Object.entries(parseManifest(read(folder, '.hancrafted/manifest.json'), VERSION).parts)
          .filter(([key]) => !key.startsWith('skill:') && key !== `file:${SEED_FILE}`)
          .map(([key, entry]) =>
            key.includes('#/devDependencies/') && entry.policy === 'union'
              ? `${key} union`
              : `${key} ${JSON.stringify(entry)}`,
          );
      expect(recorded(cwd)).toEqual(recorded(current));
    });

    it('leaves an integration and a hook the tree never had out of the inferred choices', async () => {
      // ARRANGE
      legacy();
      rmSync(join(cwd, '.github'), { recursive: true });
      rmSync(join(cwd, '.husky/pre-push'));
      commitAll(cwd, 'drop ci and the push hook');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.out).toMatch(/inferred integrations: .*archgate/);
      expect(outcome.out).not.toMatch(/inferred integrations: .*github-ci/);
      expect(outcome.out).toContain('inferred huskyHooks: pre-commit\n');
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      expect(config.integrations).not.toContain('github-ci');
      expect(readdirSync(cwd)).not.toContain('.github');
    });

    it('reads a union line that was in the init commit and is gone now as removed by the user', async () => {
      // ARRANGE
      legacy();
      const line = 'coverage/';
      write(cwd, '.gitignore', read(cwd, '.gitignore').replace(`${line}\n`, ''));
      commitAll(cwd, 'drop a line');
      const kept = `kept removed line:.gitignore#${line}`;
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(kept);
      expect(read(cwd, '.gitignore').split('\n')).not.toContain(line);
    });

    it('writes nothing on the second run', async () => {
      // ARRANGE
      legacy();
      await runUpdate(cwd);
      commitAll(cwd, 'update');
      // ACT
      const second = await runUpdate(cwd);
      // ASSERT
      expect(second.code).toBe(0);
      expect(second.out).toMatch(/already at 9\.9\.9/);
      expect(second.writes).toEqual([]);
    });

    it('refuses a file the user edited after init and changes nothing', async () => {
      // ARRANGE
      legacy();
      write(cwd, OXLINT, `${read(cwd, OXLINT)}\n`.replace('{', '{ "x": 1,'));
      commitAll(cwd, 'user edit');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`conflict edited file:${OXLINT}`);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('takes the init commit as the base, not a later one', async () => {
      // ARRANGE
      legacy();
      write(cwd, GRADER_FILE, `${read(cwd, GRADER_FILE)}export const edited = 1;\n`);
      write(cwd, 'harness.config.json', `${read(cwd, 'harness.config.json').replace('{', '{\n  "note": 1,')}`);
      commitAll(cwd, 'user edit');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`conflict edited file:${GRADER_FILE}`);
    });

    it('does not trust the text of a file the user added by hand after init', async () => {
      // ARRANGE
      useCopyOf(withoutGrader);
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      write(cwd, GRADER_FILE, 'export const byHand = 1;\n');
      commitAll(cwd, 'a hand fix');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`conflict unknown file:${GRADER_FILE}`);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('reads every differing tool file as unknown when there is no git history', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      rmSync(join(cwd, '.git'), { recursive: true });
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`conflict unknown file:${GRADER_FILE}`);
      expect(outcome.out).not.toContain(GRADER_REPLACE);
    });
  });

  describe('setup choices', () => {
    it('retires the files of an integration the user dropped from harness.config.json', async () => {
      // ARRANGE
      const workflow = '.github/workflows/security.yml';
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      config.integrations = config.integrations.filter((id) => id !== 'trivy');
      write(cwd, 'harness.config.json', `${JSON.stringify(config, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(snapshot(cwd)[workflow]).toBeUndefined();
    });

    it('delivers the EVL pack ADRs, links and domain when the user adds evl to adrPacks', async () => {
      // ARRANGE
      const adr = 'EVL-004-grader-contracts';
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { adrPacks: string[] };
      config.adrPacks = [...config.adrPacks, 'evl'];
      write(cwd, 'harness.config.json', `${JSON.stringify(config, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, `.archgate/adrs/${adr}.md`)).toBe(CURRENT.text(`packages/adr/packs/adrs/${adr}.md` as AssetId));
      expect(readlinkSync(join(cwd, `.claude/rules/${adr.toLowerCase()}.md`))).toContain(`${adr}.md`);
      const domains = (JSON.parse(read(cwd, '.archgate/config.json')) as { domains: Record<string, string> }).domains;
      expect(domains['harness-eval']).toBe('EVL');
      expect((await runUpdate(cwd, ['--check'])).code).toBe(0);
    });
  });

  describe('ciBinary', () => {
    const CI = '.github/workflows/ci.yml';

    const declare = (ciBinary: unknown): void => {
      const config = JSON.parse(read(cwd, 'harness.config.json')) as Record<string, unknown>;
      write(cwd, 'harness.config.json', `${JSON.stringify({ ...config, ciBinary }, null, 2)}\n`);
      commitAll(cwd);
    };

    it('replaces the tool-owned ci.yml with the build-from-source workflow, then converges', async () => {
      // ARRANGE
      const before = read(cwd, CI);
      declare({ command: 'npm run -s build:bin:linux-x64', path: 'dist/hancrafted-linux-x64' });
      // ACT
      const check = await runUpdate(cwd, ['--check']);
      const first = await runUpdate(cwd);
      commitAll(cwd);
      const second = await runUpdate(cwd);
      const checkAfter = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(before).toContain('releases/download');
      expect(check.code).toBe(1);
      expect(first.code).toBe(0);
      expect(read(cwd, CI)).toContain('oven-sh/setup-bun@');
      expect(read(cwd, CI)).not.toContain('releases/download');
      expect(second.code).toBe(0);
      expect(second.writes).toEqual([]);
      expect(checkAfter.code).toBe(0);
    });

    it('goes back to the release download when ciBinary is removed', async () => {
      // ARRANGE
      declare({ command: 'npm run b', path: 'dist/tool' });
      await runUpdate(cwd);
      commitAll(cwd);
      declare(undefined);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, CI)).toContain('releases/download');
      expect(read(cwd, CI)).not.toContain('setup-bun');
    });
  });

  describe('a dev dependency an older init wrote without a record', () => {
    it('reads promptfoo at the range the older init wrote as the tool part, then converges with no conflict', async () => {
      // ARRANGE
      unrecordedPromptfoo(cwd, '~0.127.0');
      const promptfooConflict = /^conflict \S+ json:package\.json#\/devDependencies\/promptfoo$/m;
      // ACT
      const outcome = await runUpdate(cwd);
      commitIfChanged(cwd, 'update');
      const again = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toMatch(promptfooConflict);
      expect(again.code).toBe(0);
    });
  });

  describe('dev dependencies', () => {
    const olderFallow = (): void => {
      editPackage(cwd, ({ devDependencies }) => {
        devDependencies.fallow = '~3.50.0';
      });
      rewriteManifest(cwd, (parts) => {
        parts['json:package.json#/devDependencies/fallow'] = {
          policy: 'tool',
          digest: digestOf('"~3.50.0"'),
        };
      });
      commitAll(cwd, 'an older fallow');
    };

    it('installs the shipped range of a tool dev dependency the older binary wrote, then converges', async () => {
      // ARRANGE
      olderFallow();
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('replace json:package.json#/devDependencies/fallow');
      expect(outcome.out).toContain('effect npm install --save-dev fallow@~3.51.0');
      expect(npmInstalls(outcome)).toEqual([[...NPM_INSTALL, 'fallow@~3.51.0']]);
      expect(JSON.parse(read(cwd, 'package.json')).devDependencies.fallow).toBe('~3.51.0');
      expect(again.out).toContain('already at 9.9.9');
      expect(again.foreign).toEqual([]);
      expect(again.writes).toEqual([]);
    });

    it('keeps the shipped range when the user npm config saves exact versions, and converges', async () => {
      // ARRANGE
      olderFallow();
      const exact = { npmrc: { saveExact: true } };
      // ACT
      const outcome = await runUpdate(cwd, [], exact);
      commitAll(cwd);
      const again = await runUpdate(cwd, ['--check'], exact);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(JSON.parse(read(cwd, 'package.json')).devDependencies.fallow).toBe('~3.51.0');
      expect(again.code).toBe(0);
    });

    it('saves the shipped range at init when the user npm config saves exact versions', async () => {
      // ARRANGE
      const exact = { npmrc: { saveExact: true } };
      // ACT
      const made = await makeTemplate(join(root, `exact-${counter}`), 'made', exact);
      const check = await runUpdate(made, ['--check'], exact);
      // ASSERT
      expect(JSON.parse(read(made, 'package.json')).devDependencies.fallow).toBe('~3.51.0');
      expect(check.code).toBe(0);
    });

    it('runs npm after the files and before the manifest', async () => {
      // ARRANGE
      olderFallow();
      // ACT
      const { order } = await runUpdate(cwd);
      // ASSERT
      const npm = order.indexOf('run npm');
      expect(npm).toBeGreaterThan(-1);
      expect(order.slice(0, npm).some((event) => event.startsWith('write '))).toBe(false);
      expect(order.slice(npm + 1).filter((event) => event.startsWith('write '))).toHaveLength(1);
      expect(order.at(-1)).toMatch(/write .*manifest\.json$/);
    });

    it('lists the effect under --check, exits 1 and runs nothing', async () => {
      // ARRANGE
      olderFallow();
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain('effect npm install --save-dev fallow@~3.51.0');
      expect(outcome.out).toMatch(/update: \d+ change\(s\), 1 effect\(s\), 0 conflict\(s\)/);
      expect(outcome.foreign).toEqual([]);
      expect(outcome.writes).toEqual([]);
    });

    it('adds a loose dev dependency the tool never recorded at the version npm picks, never replaces it', async () => {
      // ARRANGE
      editPackage(cwd, ({ devDependencies }) => {
        delete devDependencies.husky;
      });
      rewriteManifest(cwd, (parts) => {
        delete parts['json:package.json#/devDependencies/husky'];
      });
      commitAll(cwd, 'husky never recorded');
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      editPackage(cwd, ({ devDependencies }) => {
        devDependencies.husky = '~8.0.0';
      });
      commitAll(cwd, 'the user picks husky 8');
      const again = await runUpdate(cwd);
      // ASSERT
      expect(npmInstalls(outcome)).toEqual([[...NPM_INSTALL, 'husky@latest']]);
      expect(again.code).toBe(0);
      expect(again.foreign).toEqual([]);
      expect(JSON.parse(read(cwd, 'package.json')).devDependencies.husky).toBe('~8.0.0');
    });

    it('leaves a loose dev dependency the user removed out and reports it as kept removed', async () => {
      // ARRANGE
      editPackage(cwd, ({ devDependencies }) => {
        delete devDependencies.husky;
      });
      commitAll(cwd, 'the user drops husky');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('kept removed json:package.json#/devDependencies/husky');
      expect(outcome.foreign).toEqual([]);
    });

    it('keeps the TypeScript init installed as shipped once node_modules holds it, so --check stays at 0', async () => {
      // ARRANGE
      write(cwd, 'node_modules/typescript/package.json', '{ "version": "7.0.2" }\n');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toContain('no longer shipped');
    });

    it('leaves a newer TypeScript the user picked and installs nothing', async () => {
      // ARRANGE
      const newer = '~8.1.0';
      editPackage(cwd, ({ devDependencies }) => {
        devDependencies.typescript = newer;
      });
      commitAll(cwd, 'the user moves to TypeScript 8');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.foreign).toEqual([]);
      expect(outcome.out).not.toContain('no longer shipped');
      expect(JSON.parse(read(cwd, 'package.json')).devDependencies.typescript).toBe(newer);
    });

    it('reports a dev dependency the binary no longer ships and does not uninstall it', async () => {
      // ARRANGE
      editPackage(cwd, ({ devDependencies }) => {
        devDependencies['leftover-tool'] = '~1.0.0';
      });
      rewriteManifest(cwd, (parts) => {
        parts['json:package.json#/devDependencies/leftover-tool'] = {
          policy: 'tool',
          digest: digestOf('"~1.0.0"'),
        };
      });
      commitAll(cwd, 'a retired dev dependency');
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(
        'no longer shipped: leftover-tool; if nothing else uses it, remove with `npm uninstall leftover-tool`',
      );
      expect(outcome.foreign).toEqual([]);
      expect(JSON.parse(read(cwd, 'package.json')).devDependencies['leftover-tool']).toBe('~1.0.0');
      expect(again.out).toContain('already at 9.9.9');
      expect(again.out).not.toContain('no longer shipped');
    });

    it('installs vite at the version package-lock.json locks, never a newer one', async () => {
      // ARRANGE
      forgetVite(cwd);
      viteLockedOnlyAsPeer(cwd, '8.0.0');
      const lockBefore = read(cwd, 'package-lock.json');
      const expected = [[...NPM_INSTALL, 'vite@8.0.0']];
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(npmInstalls(outcome)).toEqual(expected);
      expect(JSON.parse(read(cwd, 'package.json')).devDependencies.vite).toBe('~8.0.0');
      expect(read(cwd, 'package-lock.json')).toBe(lockBefore);
    });

    it('prints the locked vite in the effect line under --check, never the range', async () => {
      // ARRANGE
      forgetVite(cwd);
      viteLockedOnlyAsPeer(cwd, '8.0.0');
      const expected = 'effect npm install --save-dev vite@8.0.0';
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.out).toContain(expected);
      expect(outcome.out).not.toContain(VITE_RANGE_PLANNED);
    });

    it('installs vite at the locked version when --adopt takes a hand-made tree', async () => {
      // ARRANGE
      handWritten();
      viteLockedOnlyAsPeer(cwd, '8.0.0');
      const expected = [[...NPM_INSTALL, 'vite@8.0.0']];
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      // ASSERT
      expect(npmInstalls(outcome)).toEqual(expected);
    });
  });

  describe('skills', () => {
    type LockEntry = Record<string, string>;

    const lockOf = (): { skills: Record<string, LockEntry> } =>
      JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, LockEntry> };

    const installedAs = (name: string, entry: LockEntry): LockEntry => {
      const pinned = { ...entry, computedHash: fakeSkillHash(name, entry, HASH) };
      rmSync(join(cwd, `.agents/skills/${name}`), { recursive: true, force: true });
      write(cwd, `.agents/skills/${name}/SKILL.md`, fakeSkillText(name, pinned));
      return pinned;
    };

    const olderEntry = (name: string): void => {
      const lock = lockOf();
      lock.skills[name] = installedAs(name, { ...lock.skills[name], ref: 'older-ref', commit: 'older-ref' });
      write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
      rewriteManifest(cwd, (parts) => {
        const key = `skill:${name}`;
        parts[key] = { policy: 'tool', digest: digestOf(JSON.stringify(lock.skills[name])) };
      });
      commitAll(cwd, `an older ${name}`);
    };

    const userSkill = (name: string): void => {
      const lock = lockOf();
      lock.skills[name] = installedAs(name, {
        source: 'me/my-skills',
        ref: 'main',
        sourceType: 'github',
        skillPath: `skills/${name}/SKILL.md`,
      });
      write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
      commitAll(cwd, `the user installs ${name}`);
    };

    const MY_EDIT = 'my own words\n';

    const editFolder = (name: string): void => {
      write(cwd, `.agents/skills/${name}/SKILL.md`, MY_EDIT);
      commitAll(cwd, `the user edits ${name}`);
    };

    const missingFolder = (name: string): void => {
      rmSync(join(cwd, `.agents/skills/${name}`), { recursive: true });
      commitAll(cwd, `${name} folder gone`);
    };

    it('rewrites a changed entry, reinstalls it without --force and converges', async () => {
      // ARRANGE
      olderEntry('ask-matt');
      const shipped = (JSON.parse(read(current, 'skills-lock.json')) as { skills: Record<string, LockEntry> }).skills[
        'ask-matt'
      ];
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('replace skill:ask-matt');
      expect(outcome.out).toContain('effect skills experimental_install\n');
      expect(skillsInstalls(outcome)).toBe(1);
      expect(outcome.foreign.find(({ args }) => args.includes('experimental_install'))?.args).not.toContain('--force');
      expect(lockOf().skills['ask-matt']).toEqual(shipped);
      expect(read(cwd, '.agents/skills/ask-matt/SKILL.md')).toBe(fakeSkillText('ask-matt', shipped));
      expect(again.code).toBe(0);
      expect(again.foreign).toEqual([]);
    });

    it('records no tree for a skill in the manifest', async () => {
      // ARRANGE
      olderEntry('ask-matt');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      const manifest = JSON.parse(read(cwd, '.hancrafted/manifest.json')) as { parts: Record<string, object> };
      const skills = Object.entries(manifest.parts).filter(([key]) => key.startsWith('skill:'));
      expect(outcome.code).toBe(0);
      expect(skills.length).toBeGreaterThan(1);
      for (const [, recorded] of skills) expect(Object.keys(recorded).sort()).toEqual(['digest', 'policy']);
    });

    it('leaves an edited skill folder alone when no install is due', async () => {
      // ARRANGE
      editFolder('cleanup');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('already at 9.9.9');
      expect(outcome.foreign).toEqual([]);
    });

    it('exits 1 under --check when only an effect is due, and runs it nowhere', async () => {
      // ARRANGE
      missingFolder('ask-matt');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain('update: 0 change(s), 1 effect(s), 0 conflict(s)');
      expect(outcome.foreign).toEqual([]);
    });

    it('reinstalls a missing shipped skill folder without --force, and touches no other folder', async () => {
      // ARRANGE
      missingFolder('ask-matt');
      const cleanup = read(cwd, '.agents/skills/cleanup/SKILL.md');
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(skillsInstalls(outcome)).toBe(1);
      expect(outcome.foreign.find(({ args }) => args.includes('experimental_install'))?.args).not.toContain('--force');
      expect(read(cwd, '.agents/skills/ask-matt/SKILL.md')).toBe(
        fakeSkillText('ask-matt', lockOf().skills['ask-matt']),
      );
      expect(read(cwd, '.agents/skills/cleanup/SKILL.md')).toBe(cleanup);
      expect(again.out).toContain('already at 9.9.9');
    });

    it('takes an edited folder back under --force=<folder>', async () => {
      // ARRANGE
      missingFolder('ask-matt');
      editFolder('cleanup');
      // ACT
      const outcome = await runUpdate(cwd, ['--force=.agents/skills/cleanup']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(skillsInstalls(outcome)).toBe(1);
      expect(read(cwd, '.agents/skills/cleanup/SKILL.md')).toBe(fakeSkillText('cleanup', lockOf().skills.cleanup));
    });

    it('removes a retired skill entry and its folder, and drops its record', async () => {
      // ARRANGE
      const lock = lockOf();
      lock.skills.gone = installedAs('gone', {
        source: 'x/y',
        ref: 'r',
        commit: 'r',
        sourceType: 'github',
        skillPath: 'skills/gone/SKILL.md',
      });
      write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
      mkdirSync(join(cwd, '.claude/skills'), { recursive: true });
      symlinkSync('../../.agents/skills/gone', join(cwd, '.claude/skills/gone'));
      rewriteManifest(cwd, (parts) => {
        parts['skill:gone'] = { policy: 'tool', digest: digestOf(JSON.stringify(lock.skills.gone)) };
      });
      commitAll(cwd, 'a skill the binary no longer ships');
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('delete skill:gone');
      expect(outcome.out).toContain('effect remove .agents/skills/gone');
      expect(Object.keys(lockOf().skills)).not.toContain('gone');
      expect(readdirSync(join(cwd, '.agents/skills'))).not.toContain('gone');
      expect(readdirSync(join(cwd, '.claude/skills'))).not.toContain('gone');
      expect(again.out).toContain('already at 9.9.9');
    });

    it('leaves a skill folder the install does not restore as it was, its CRLF and its mode kept', async () => {
      // ARRANGE
      const script = 'echo one\r\necho two\r\n';
      const lock = lockOf();
      const entry = { source: 'me/my-skills', ref: 'main', sourceType: 'github' };
      const skill = fakeSkillText('mine', entry);
      const files = [
        ['SKILL.md', Buffer.from(skill)],
        ['run.sh', Buffer.from(script)],
      ] as const;
      lock.skills.mine = { ...entry, computedHash: skillFolderHash(files, (data) => HASH.sha256(data)) };
      write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
      write(cwd, '.agents/skills/mine/SKILL.md', skill);
      write(cwd, '.agents/skills/mine/run.sh', script);
      chmodSync(join(cwd, '.agents/skills/mine/run.sh'), 0o755);
      commitAll(cwd, 'the user installs a skill with a CRLF script');
      missingFolder('ask-matt');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(skillsInstalls(outcome)).toBe(1);
      expect(read(cwd, '.agents/skills/mine/run.sh')).toBe(script);
      expect(lstatSync(join(cwd, '.agents/skills/mine/run.sh')).mode & 0o777).toBe(0o755);
    });

    describe('a skill folder the user edited, when an install is due', () => {
      const refusedKeeping = async (name: string, argv: string[] = []): Promise<Outcome> => {
        const before = snapshot(cwd);
        const outcome = await runUpdate(cwd, argv);
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain(`conflict edited folder:.agents/skills/${name}`);
        expect(read(cwd, `.agents/skills/${name}/SKILL.md`)).toBe(MY_EDIT);
        expect(snapshot(cwd)).toEqual(before);
        expect(outcome.foreign).toEqual([]);
        return outcome;
      };

      it('refuses a user-owned skill the install would put back', async () => {
        // ARRANGE
        userSkill('mine');
        editFolder('mine');
        missingFolder('ask-matt');
        // ACT
        const outcome = await refusedKeeping('mine');
        // ASSERT
        expect(outcome.out).toContain('--force=.agents/skills/mine');
      });

      describe('a user skill whose lock key is not its folder name', () => {
        const KEY = 'Deploy Helper';

        const FOLDER = '.agents/skills/deploy-helper';

        const deployHelper = (): void => {
          const lock = lockOf();
          lock.skills[KEY] = { source: 'me/my-skills', ref: 'main', sourceType: 'github', computedHash: 'pinned' };
          write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
          write(cwd, `${FOLDER}/SKILL.md`, MY_EDIT);
          symlinkSync('../../.agents/skills/deploy-helper', join(cwd, '.claude/skills/deploy-helper'));
          commitAll(cwd, 'the user installs Deploy Helper and edits it');
          missingFolder('ask-matt');
        };

        it('refuses it at the folder skills@1.9.1 installs it in', async () => {
          // ARRANGE
          deployHelper();
          // ACT
          const outcome = await refusedKeeping('deploy-helper');
          // ASSERT
          expect(outcome.out).toContain(`--force=${FOLDER}`);
        });

        it('takes it under --force=<that folder>, and the install restores it there', async () => {
          // ARRANGE
          deployHelper();
          // ACT
          const outcome = await runUpdate(cwd, [`--force=${FOLDER}`]);
          // ASSERT
          expect(outcome.code).toBe(0);
          expect(outcome.err).not.toContain('which update does not ship');
          expect(read(cwd, `${FOLDER}/SKILL.md`)).toBe(fakeSkillText(KEY, lockOf().skills[KEY]));
          expect(readdirSync(join(cwd, '.agents/skills'))).not.toContain(KEY);
        });
      });

      it('refuses a curated skill the install would put back while it restores another, missing one', async () => {
        // ARRANGE
        editFolder('cleanup');
        missingFolder('ask-matt');
        // ACT
        const outcome = await refusedKeeping('cleanup');
        // ASSERT
        expect(outcome.err).toContain('nothing was changed');
      });

      it('refuses it when a changed entry is reinstalled and the manifest records no tree', async () => {
        // ARRANGE
        editFolder('cleanup');
        olderEntry('ask-matt');
        // ACT
        const outcome = await refusedKeeping('cleanup');
        // ASSERT
        expect(outcome.out).toContain('replace skill:ask-matt');
      });

      it('refuses it under a bare --force, which takes no folder', async () => {
        // ARRANGE
        editFolder('cleanup');
        olderEntry('ask-matt');
        // ACT
        const outcome = await refusedKeeping('cleanup', ['--force']);
        // ASSERT
        expect(outcome.out).toContain('--force=.agents/skills/cleanup');
        expect(outcome.err).toContain('a skill folder needs the --force=<folder> its line names');
        expect(outcome.err).not.toContain('run update --force to take them');
      });

      it('refuses a retired skill whose folder the user edited', async () => {
        // ARRANGE
        const lock = lockOf();
        lock.skills.gone = installedAs('gone', { source: 'x/y', ref: 'r', commit: 'r', sourceType: 'github' });
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        rewriteManifest(cwd, (parts) => {
          parts['skill:gone'] = { policy: 'tool', digest: digestOf(JSON.stringify(lock.skills.gone)) };
        });
        commitAll(cwd, 'a skill the binary no longer ships');
        editFolder('gone');
        // ACT
        const outcome = await refusedKeeping('gone');
        // ASSERT
        expect(outcome.out).toContain('delete skill:gone');
      });

      it('refuses a folder the user made at the name of a skill update now ships', async () => {
        // ARRANGE
        const lock = lockOf();
        delete lock.skills['ask-matt'];
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        rewriteManifest(cwd, (parts) => {
          delete parts['skill:ask-matt'];
        });
        commitAll(cwd, 'a binary that did not ship ask-matt yet');
        editFolder('ask-matt');
        // ACT
        const outcome = await refusedKeeping('ask-matt');
        // ASSERT
        expect(outcome.out).toContain('create skill:ask-matt');
      });

      it('exits 1 under --check and names the folder', async () => {
        // ARRANGE
        editFolder('cleanup');
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd, ['--check']);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain('conflict edited folder:.agents/skills/cleanup');
      });

      it('refuses a folder whose SKILL.md is a link out of it, which the installer reads as present', async () => {
        // ARRANGE
        write(cwd, 'docs/mine/cleanup.md', MY_EDIT);
        rmSync(join(cwd, '.agents/skills/cleanup/SKILL.md'));
        symlinkSync('../../../docs/mine/cleanup.md', join(cwd, '.agents/skills/cleanup/SKILL.md'));
        write(cwd, '.agents/skills/cleanup/NOTES.md', 'my notes\n');
        commitAll(cwd, 'the user keeps cleanup elsewhere');
        olderEntry('ask-matt');
        const before = snapshot(cwd);
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain('conflict edited folder:.agents/skills/cleanup');
        expect(snapshot(cwd)).toEqual(before);
      });
    });

    describe('a skill folder that lost its SKILL.md', () => {
      it('refuses it when it still holds a file of the user, which the restore would delete', async () => {
        // ARRANGE
        rmSync(join(cwd, '.agents/skills/cleanup/SKILL.md'));
        write(cwd, '.agents/skills/cleanup/NOTES.md', MY_EDIT);
        commitAll(cwd, 'the user keeps notes where cleanup was');
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain('conflict edited folder:.agents/skills/cleanup');
        expect(read(cwd, '.agents/skills/cleanup/NOTES.md')).toBe(MY_EDIT);
      });
    });

    describe('a folder the user made where the installer puts a link', () => {
      const MY_COPY = '.claude/skills/ask-matt';

      const ownCopy = (): void => {
        rmSync(join(cwd, MY_COPY), { recursive: true, force: true });
        write(cwd, `${MY_COPY}/SKILL.md`, MY_EDIT);
        commitAll(cwd, 'the user keeps a copy of ask-matt of their own');
      };

      it('refuses it when the install restores that skill, and names --force=<folder>', async () => {
        // ARRANGE
        ownCopy();
        missingFolder('ask-matt');
        const before = snapshot(cwd);
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain(`conflict edited folder:${MY_COPY}`);
        expect(outcome.out).toContain(`--force=${MY_COPY}`);
        expect(snapshot(cwd)).toEqual(before);
        expect(outcome.foreign).toEqual([]);
      });

      it('refuses it when a changed entry reinstalls that skill', async () => {
        // ARRANGE
        ownCopy();
        olderEntry('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain(`conflict edited folder:${MY_COPY}`);
        expect(read(cwd, `${MY_COPY}/SKILL.md`)).toBe(MY_EDIT);
      });

      it('takes it under --force=<folder>', async () => {
        // ARRANGE
        ownCopy();
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd, [`--force=${MY_COPY}`]);
        // ASSERT
        expect(outcome.code).toBe(0);
        expect(outcome.err).not.toContain('which update does not ship');
        expect(lstatSync(join(cwd, MY_COPY)).isSymbolicLink()).toBe(true);
      });

      describe('a link the user pointed at a folder of their own', () => {
        const ownLink = (): string => {
          const own = join(cwd, 'mine/ask-matt');
          write(cwd, 'mine/ask-matt/SKILL.md', MY_EDIT);
          rmSync(join(cwd, MY_COPY), { recursive: true, force: true });
          symlinkSync('../../mine/ask-matt', join(cwd, MY_COPY));
          commitAll(cwd, 'the user points ask-matt at a folder of their own');
          missingFolder('ask-matt');
          return own;
        };

        it('refuses it when the install restores that skill, and keeps the link', async () => {
          // ARRANGE
          ownLink();
          const before = snapshot(cwd);
          // ACT
          const outcome = await runUpdate(cwd);
          // ASSERT
          expect(outcome.code).toBe(1);
          expect(outcome.out).toContain(`conflict edited folder:${MY_COPY}`);
          expect(outcome.out).toContain(`--force=${MY_COPY}`);
          expect(snapshot(cwd)).toEqual(before);
          expect(outcome.foreign).toEqual([]);
        });

        it('takes it under --force=<link>, and leaves the folder it pointed at', async () => {
          // ARRANGE
          const own = ownLink();
          // ACT
          const outcome = await runUpdate(cwd, [`--force=${MY_COPY}`]);
          // ASSERT
          expect(outcome.code).toBe(0);
          expect(readlinkSync(join(cwd, MY_COPY))).toBe('../../.agents/skills/ask-matt');
          expect(readFileSync(join(own, 'SKILL.md'), 'utf8')).toBe(MY_EDIT);
        });
      });

      it('leaves it alone when the install does not restore that skill', async () => {
        // ARRANGE
        rmSync(join(cwd, '.claude/skills/cleanup'));
        write(cwd, '.claude/skills/cleanup/SKILL.md', MY_EDIT);
        commitAll(cwd, 'the user keeps a copy of cleanup of their own');
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(0);
        expect(skillsInstalls(outcome)).toBe(1);
        expect(read(cwd, '.claude/skills/cleanup/SKILL.md')).toBe(MY_EDIT);
      });
    });

    describe('a curated skill the user removed', () => {
      const uninstall = (name: string): void => {
        const lock = lockOf();
        delete lock.skills[name];
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        rmSync(join(cwd, `.agents/skills/${name}`), { recursive: true });
        rmSync(join(cwd, `.claude/skills/${name}`));
        commitAll(cwd, `the user uninstalls ${name}`);
      };

      it('runs no install once the removal is kept, and stays converged', async () => {
        // ARRANGE
        uninstall('cleanup');
        // ACT
        const kept = await runUpdate(cwd, ['--keep=skills-lock.json']);
        commitAll(cwd);
        const check = await runUpdate(cwd, ['--check']);
        const again = await runUpdate(cwd);
        // ASSERT
        expect(kept.code).toBe(0);
        expect(kept.out).not.toContain('effect skills');
        expect(check.code).toBe(0);
        expect(again.code).toBe(0);
        expect(again.foreign).toEqual([]);
        expect(readdirSync(join(cwd, '.agents/skills'))).not.toContain('cleanup');
      });
    });

    describe('a skill the lock installs from node_modules', () => {
      const synced = (name: string, folder: (path: string) => void): void => {
        const lock = lockOf();
        const entry = { source: `pkg-${name}`, sourceType: 'node_modules', skillPath: 'SKILL.md' };
        lock.skills[name] = { ...entry, computedHash: fakeSkillHash(name, entry, HASH) };
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        folder(join(cwd, `.agents/skills/${name}`));
        commitAll(cwd, `the user syncs ${name} from node_modules`);
      };

      it('refuses an edited real folder the sync would replace', async () => {
        // ARRANGE
        synced('vendored', (path) => write(path, 'SKILL.md', MY_EDIT));
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain('conflict edited folder:.agents/skills/vendored');
        expect(read(cwd, '.agents/skills/vendored/SKILL.md')).toBe(MY_EDIT);
      });

      it('runs the install when the folder is a link into node_modules', async () => {
        // ARRANGE
        write(cwd, 'node_modules/pkg-vendored/SKILL.md', 'vendored\n');
        synced('vendored', (path) => symlinkSync('../../node_modules/pkg-vendored', path));
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(0);
        expect(skillsInstalls(outcome)).toBe(1);
        expect(read(cwd, '.agents/skills/vendored/SKILL.md')).toBe('vendored\n');
      });
    });

    describe('a version 1 skills-lock.json', () => {
      const editedUnderVersion1 = (): void => {
        useCopyOf(olderLock);
        editFolder('cleanup');
        missingFolder('ask-matt');
      };

      it.each([[[]], [['--keep=skills-lock.json']], [['--force']]])(
        'refuses only the folder the user edited, read by the legacy hash, under %j',
        async (argv) => {
          // ARRANGE
          editedUnderVersion1();
          const before = snapshot(cwd);
          // ACT
          const outcome = await runUpdate(cwd, argv);
          // ASSERT
          expect(outcome.code).toBe(1);
          expect(outcome.out.match(/^conflict .*$/gm)).toEqual(['conflict edited folder:.agents/skills/cleanup']);
          expect(read(cwd, '.agents/skills/cleanup/SKILL.md')).toBe(MY_EDIT);
          expect(snapshot(cwd)).toEqual(before);
          expect(outcome.foreign).toEqual([]);
        },
      );

      it('leaves a user skill folder that matches its legacy hash alone while it restores a missing one', async () => {
        // ARRANGE
        useCopyOf(olderLock);
        const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, object> };
        write(cwd, '.agents/skills/mine/SKILL.md', MY_EDIT);
        write(cwd, '.agents/skills/mine/notes.md', 'notes\n');
        lock.skills.mine = {
          source: 'me/my-skills',
          ref: 'main',
          sourceType: 'github',
          computedHash: legacyHash(join(cwd, '.agents/skills/mine')),
        };
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        commitAll(cwd, 'the user installs a skill of their own under the version 1 lock');
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(0);
        expect(skillsInstalls(outcome)).toBe(1);
        expect(read(cwd, '.agents/skills/mine/SKILL.md')).toBe(MY_EDIT);
        expect(read(cwd, '.agents/skills/mine/notes.md')).toBe('notes\n');
      });

      describe('a real folder the user keeps at .claude/skills', () => {
        const AGENT_COPY = '.claude/skills/cleanup';

        const agentCopyUnderVersion1 = (): void => {
          useCopyOf(olderLock);
          rmSync(join(cwd, AGENT_COPY), { recursive: true, force: true });
          cpSync(join(cwd, '.agents/skills/cleanup'), join(cwd, AGENT_COPY), { recursive: true });
          write(cwd, `${AGENT_COPY}/SKILL.md`, MY_EDIT);
          commitAll(cwd, 'the user keeps an edited copy of cleanup at .claude/skills');
          missingFolder('ask-matt');
        };

        const refusing = [
          [[]],
          [['--check']],
          [['--force=.agents/skills/cleanup']],
          [['--force', '--keep=skills-lock.json']],
        ];

        it.each(refusing)(
          'refuses it as an edited folder under %j, since the install puts a link there',
          async (argv) => {
            // ARRANGE
            agentCopyUnderVersion1();
            const before = snapshot(cwd);
            // ACT
            const outcome = await runUpdate(cwd, argv);
            // ASSERT
            expect(outcome.code).toBe(1);
            expect(outcome.out.match(/^conflict .*$/gm)).toEqual([`conflict edited folder:${AGENT_COPY}`]);
            expect(snapshot(cwd)).toEqual(before);
            expect(outcome.foreign).toEqual([]);
          },
        );

        it.each([[['--force']], [['--keep=skills-lock.json']]])(
          'leaves it as it was under %j, since the install does not restore cleanup',
          async (argv) => {
            // ARRANGE
            agentCopyUnderVersion1();
            // ACT
            const outcome = await runUpdate(cwd, argv);
            // ASSERT
            expect(outcome.code).toBe(0);
            expect(skillsInstalls(outcome)).toBe(1);
            expect(lstatSync(join(cwd, AGENT_COPY)).isDirectory()).toBe(true);
            expect(read(cwd, `${AGENT_COPY}/SKILL.md`)).toBe(MY_EDIT);
          },
        );
      });

      it('leaves a CRLF file in a folder a bare --force does not restore, though its entry is rewritten', async () => {
        // ARRANGE
        useCopyOf(olderLock);
        const crlf = read(cwd, '.agents/skills/cleanup/SKILL.md').replaceAll('\n', '\r\n');
        write(cwd, '.agents/skills/cleanup/SKILL.md', crlf);
        const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, object> };
        lock.skills.cleanup = { ...lock.skills.cleanup, computedHash: legacyHash(join(cwd, '.agents/skills/cleanup')) };
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        rewriteManifest(cwd, (parts) => {
          parts['skill:cleanup'] = { policy: 'tool', digest: digestOf(JSON.stringify(lock.skills.cleanup)) };
        });
        commitAll(cwd, 'cleanup checked out with CRLF under the version 1 lock');
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd, ['--force']);
        // ASSERT
        expect(outcome.code).toBe(0);
        expect(outcome.out).toContain('replace skill:cleanup');
        expect(read(cwd, '.agents/skills/cleanup/SKILL.md')).toBe(crlf);
      });

      describe('a user skill whose legacy hash was sorted in Swedish', () => {
        const swedishSkill = (): void => {
          useCopyOf(olderLock);
          const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, object> };
          for (const [name, text] of [
            ['SKILL.md', MY_EDIT],
            ['å.md', 'one\n'],
            ['aa.md', 'two\n'],
            ['z.md', 'three\n'],
          ]) {
            write(cwd, `.agents/skills/mine/${name}`, text);
          }
          lock.skills.mine = {
            source: 'me/my-skills',
            ref: 'main',
            sourceType: 'github',
            computedHash: legacyHash(join(cwd, '.agents/skills/mine'), 'sv-SE'),
          };
          write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
          commitAll(cwd, 'the user installs a skill under LANG=sv_SE');
          missingFolder('ask-matt');
        };

        it('reads the folder as installed when update runs in the same locale', async () => {
          // ARRANGE
          swedishSkill();
          const variables = { ...process.env, LC_ALL: undefined, LC_MESSAGES: undefined, LANG: 'sv_SE.UTF-8' };
          // ACT
          const outcome = await runUpdate(cwd, ['--check'], { variables });
          // ASSERT
          expect(outcome.out).not.toMatch(/^conflict /m);
        });

        it('refuses the folder as edited when update runs in another locale', async () => {
          // ARRANGE
          swedishSkill();
          const variables = { ...process.env, LC_ALL: 'C', LANG: 'sv_SE.UTF-8' };
          // ACT
          const outcome = await runUpdate(cwd, ['--check'], { variables });
          // ASSERT
          expect(outcome.out.match(/^conflict .*$/gm)).toEqual(['conflict edited folder:.agents/skills/mine']);
        });
      });

      it('takes the edited folder under --force=<folder>, migrates the lock and converges', async () => {
        // ARRANGE
        editedUnderVersion1();
        // ACT
        const outcome = await runUpdate(cwd, ['--force=.agents/skills/cleanup']);
        commitAll(cwd);
        const again = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(0);
        expect(read(cwd, '.agents/skills/cleanup/SKILL.md')).toBe(fakeSkillText('cleanup', lockOf().skills.cleanup));
        expect((JSON.parse(read(cwd, 'skills-lock.json')) as { version: number }).version).toBe(2);
        expect(again.code).toBe(0);
        expect(again.foreign).toEqual([]);
      });
    });
  });

  describe('tracker labels', () => {
    const labelsRecord = (): unknown =>
      (JSON.parse(read(cwd, '.hancrafted/manifest.json')) as { labels?: unknown }).labels;

    const ghCalls = (outcome: Outcome): number => outcome.foreign.filter(({ command }) => command === 'gh').length;

    it('records the labels as not created when gh fails, warns under --check, and retries on a later update', async () => {
      // ARRANGE
      rewriteManifest(cwd, () => undefined, true);
      commitAll(cwd, 'a manifest from before the label digest');
      // ACT
      const failed = await runUpdate(cwd, [], { failing: 'gh' });
      commitAll(cwd);
      const check = await runUpdate(cwd, ['--check'], { failing: 'gh' });
      const retried = await runUpdate(cwd);
      commitAll(cwd);
      const settled = await runUpdate(cwd);
      // ASSERT
      expect(failed.code).toBe(0);
      expect(failed.out).toContain('warning: Could not create the issue-tracker labels');
      expect(check.code).toBe(0);
      expect(check.out).toContain('warning: the tracker labels are not created yet');
      expect(ghCalls(check)).toBe(0);
      expect(retried.code).toBe(0);
      expect(ghCalls(retried)).toBeGreaterThan(0);
      expect(labelsRecord()).toMatch(/^sha256:/);
      expect(settled.out).toContain('already at 9.9.9');
      expect(settled.foreign).toEqual([]);
    });

    it('keeps retrying while gh fails and writes nothing', async () => {
      // ARRANGE
      rewriteManifest(cwd, () => undefined, true);
      commitAll(cwd, 'a manifest from before the label digest');
      await runUpdate(cwd, [], { failing: 'gh' });
      commitAll(cwd);
      // ACT
      const again = await runUpdate(cwd, [], { failing: 'gh' });
      // ASSERT
      expect(again.code).toBe(0);
      expect(ghCalls(again)).toBeGreaterThan(0);
      expect(again.writes).toEqual([]);
      expect(status()).toBe('');
    });

    const pendingLabels = async (): Promise<void> => {
      rewriteManifest(cwd, () => undefined, true);
      commitAll(cwd, 'a manifest from before the label digest');
      await runUpdate(cwd, [], { failing: 'gh' });
      commitAll(cwd);
    };

    it('does not retry the labels on a dirty tree, writes nothing and says why', async () => {
      // ARRANGE
      await pendingLabels();
      write(cwd, 'notes.txt', 'work in progress\n');
      const before = read(cwd, '.hancrafted/manifest.json');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(ghCalls(outcome)).toBe(0);
      expect(outcome.writes).toEqual([]);
      expect(outcome.out).toContain('the tracker labels were not retried: the working tree has uncommitted changes');
      expect(read(cwd, '.hancrafted/manifest.json')).toBe(before);
    });

    it('puts the manifest back when a signal lands while the retried labels are recorded', async () => {
      // ARRANGE
      await pendingLabels();
      const before = read(cwd, '.hancrafted/manifest.json');
      const signalAtManifest = (path: string, fire: (signal: InterruptSignal) => void): void => {
        if (path.endsWith('.hancrafted/manifest.json')) fire('SIGINT');
      };
      // ACT
      const outcome = await runUpdate(cwd, [], { onWrite: signalAtManifest });
      // ASSERT
      expect(outcome.code).toBe(130);
      expect(read(cwd, '.hancrafted/manifest.json')).toBe(before);
      expect(status()).toBe('');
    });

    it('ensures the labels when the manifest records none, once', async () => {
      // ARRANGE
      rewriteManifest(cwd, () => undefined, true);
      commitAll(cwd, 'a manifest from before the label digest');
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('effect labels ensure (gh)');
      expect(outcome.foreign.some(({ command, args }) => command === 'gh' && args[0] === 'label')).toBe(true);
      expect(again.out).toContain('already at 9.9.9');
      expect(again.foreign).toEqual([]);
    });
  });

  describe('setup choices from before the nightly split', () => {
    const beforeSplit = (): void => {
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      config.integrations = config.integrations.filter((id) => !['nightly', 'dependabot', 'eval-manual'].includes(id));
      write(cwd, 'harness.config.json', `${JSON.stringify(config, null, 2)}\n`);
      commitAll(cwd, 'saved choices from before the split');
    };

    it('adds nightly to the saved choices and keeps nightly.yml instead of retiring it', async () => {
      // ARRANGE
      beforeSplit();
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('migrated integrations: added nightly');
      expect(outcome.out).not.toContain('delete file:.github/workflows/nightly.yml');
      expect(read(cwd, '.github/workflows/nightly.yml')).toBe(read(current, '.github/workflows/nightly.yml'));
      const saved = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      expect(saved.integrations).toContain('nightly');
      expect(saved.integrations.indexOf('nightly')).toBe(saved.integrations.indexOf('github-ci') + 1);
      expect(again.out).toContain('already at 9.9.9');
      expect(again.out).not.toContain('migrated');
    });

    it('does not add nightly back when the user deleted the nightly.yml the tool wrote', async () => {
      // ARRANGE
      beforeSplit();
      rmSync(join(cwd, '.github/workflows/nightly.yml'));
      commitAll(cwd, 'the user drops nightly');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toContain('migrated');
      expect(readdirSync(join(cwd, '.github/workflows'))).not.toContain('nightly.yml');
      const saved = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      expect(saved.integrations).not.toContain('nightly');
    });

    it('does not add nightly when the tree never held a nightly.yml the tool wrote', async () => {
      // ARRANGE
      beforeSplit();
      rmSync(join(cwd, '.github/workflows/nightly.yml'));
      rewriteManifest(cwd, (parts) => {
        delete parts['file:.github/workflows/nightly.yml'];
      });
      commitAll(cwd, 'no nightly workflow');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.out).not.toContain('migrated');
      expect((JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] }).integrations).not.toContain(
        'nightly',
      );
    });
  });

  describe('--adopt, a bare run', () => {
    it('reports every part as match, differs or missing, and records nothing', async () => {
      // ARRANGE
      handWritten();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toMatch(/^match file:/m);
      expect(outcome.out).toContain(
        `differs file:${GRADER_FILE}; answer with --keep=${GRADER_FILE} or --force=${GRADER_FILE}`,
      );
      expect(outcome.out).toContain(`differs file:${SEED_FILE}; a seed, left as yours and not recorded`);
      expect(outcome.out).toContain(`missing file:${OXLINT}; created, unless --keep=${OXLINT} holds its file`);
      expect(outcome.out).toContain(`missing line:.gitignore#${IGNORED}; created`);
      expect(outcome.out).toContain('-export const byHand = 1;');
      expect(outcome.out).toMatch(/adopt: \d+ match, 2 differs, 2 missing; 1 to answer/);
      expect(outcome.err).toContain('nothing was recorded');
      expect(snapshot(cwd)).toEqual(before);
      expect(outcome.writes).toEqual([]);
      expect(outcome.foreign).toEqual([]);
    });
  });

  describe('--adopt, a bare run on a tree that matches what the binary writes', () => {
    it('reports nothing to answer, records nothing, and names the run that records', async () => {
      // ARRANGE
      allMatch();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toMatch(/adopt: \d+ match, 0 differs, 0 missing; 0 to answer/);
      expect(outcome.out).not.toMatch(/^(differs|missing) /m);
      expect(outcome.err).toContain('no part needs an answer');
      expect(outcome.err).toContain('update --adopt --force');
      expect(snapshot(cwd)).toEqual(before);
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('--adopt with nothing to answer', () => {
    it('records the manifest from a named --force that takes no part, so the report is what tells it apart', async () => {
      // ARRANGE
      handWritten();
      write(cwd, GRADER_FILE, read(current, GRADER_FILE));
      commitAll(cwd, 'the grader back to the shipped text');
      const report = await runUpdate(cwd, ['--adopt']);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt', '--force=.none']);
      // ASSERT
      expect(report.out).toMatch(/; 0 to answer$/m);
      expect(outcome.code).toBe(0);
      expect(outcome.writes).toContain(join(cwd, '.hancrafted/manifest.json'));
      expect(read(cwd, SEED_FILE)).toBe(SEED_BY_HAND);
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
    });
  });

  describe('--adopt, a dev dependency at the range the user chose', () => {
    it("records it, so a later removal reads as the user's and is not installed again", async () => {
      // ARRANGE
      handWritten();
      editPackage(cwd, (manifest) => {
        manifest.devDependencies[UNION_DEV] = '^1.2.3';
      });
      commitAll(cwd, "a range of the user's own");
      await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      commitAll(cwd, 'adopt');
      const recorded = recordIn(cwd, UNION_DEV_KEY);
      editPackage(cwd, (manifest) => {
        delete manifest.devDependencies[UNION_DEV];
      });
      commitAll(cwd, 'the user removes it');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(recorded).toMatchObject({ policy: 'union' });
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(`kept removed ${UNION_DEV_KEY}`);
      expect(npmInstalls(outcome)).toEqual([]);
    });

    it('records it on the next plain update when an earlier adopt left it out', async () => {
      // ARRANGE
      handWritten();
      editPackage(cwd, (manifest) => {
        manifest.devDependencies[UNION_DEV] = '^1.2.3';
      });
      commitAll(cwd, "a range of the user's own");
      await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      rewriteManifest(cwd, (parts) => {
        delete parts[UNION_DEV_KEY];
      });
      commitAll(cwd, 'an adopt from before the fix');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('record .hancrafted/manifest.json');
      expect(recordIn(cwd, UNION_DEV_KEY)).toMatchObject({ policy: 'union' });
      expect(read(cwd, 'package.json')).toContain('"^1.2.3"');
    });
  });

  describe('--adopt, a missing tool part under a path --keep names', () => {
    it('says so in the report, and the recording run keeps it out and records it as kept', async () => {
      // ARRANGE
      handWritten();
      const script = toolScript();
      const pkg = JSON.parse(read(cwd, 'package.json')) as { scripts: Record<string, string> };
      delete pkg.scripts[script];
      write(cwd, 'package.json', `${JSON.stringify(pkg, null, 2)}\n`);
      commitAll(cwd, 'drop a script');
      const key = `json:package.json#/scripts/${script}`;
      // ACT
      const report = await runUpdate(cwd, ['--adopt']);
      const outcome = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE},package.json`]);
      // ASSERT
      expect(report.out).toContain(`missing ${key}; created, unless --keep=package.json holds its file`);
      expect(outcome.code).toBe(0);
      expect(JSON.parse(read(cwd, 'package.json')).scripts[script]).toBeUndefined();
      expect(recordIn(cwd, key)).toEqual({ policy: 'kept' });
    });
  });

  describe('--adopt, a hand-written skill folder', () => {
    it('says in the report the folder conflict the write run refuses', async () => {
      // ARRANGE
      handWritten();
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, unknown> };
      const name = Object.keys(lock.skills)[0] ?? '';
      rmSync(join(cwd, 'skills-lock.json'));
      write(cwd, `.agents/skills/${name}/SKILL.md`, '# my own skill\n');
      commitAll(cwd, 'a hand-written skill');
      // ACT
      const report = await runUpdate(cwd, ['--adopt']);
      const refused = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      // ASSERT
      const folder = /^conflict edited folder:(\S+)$/m.exec(refused.out)?.[1] ?? '';
      expect(refused.code).toBe(1);
      expect(folder).not.toBe('');
      expect(report.out).toContain(`skill:${name}; conflict edited folder:${folder}; answer with --force=${folder}`);
    });
  });

  describe('--adopt with --keep', () => {
    it('keeps the hand-written file, creates what is missing, records the manifest and converges', async () => {
      // ARRANGE
      handWritten();
      // ACT
      const first = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      commitAll(cwd, 'adopt');
      const check = await runUpdate(cwd, ['--check']);
      const second = await runUpdate(cwd);
      // ASSERT
      expect(first.code).toBe(0);
      expect(read(cwd, GRADER_FILE)).toBe(BY_HAND);
      expect(read(cwd, SEED_FILE)).toBe(SEED_BY_HAND);
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
      expect(read(cwd, '.gitignore').split('\n')).toContain(IGNORED);
      const parts: Record<string, unknown> = manifestOf(cwd).parts;
      expect(parts[`file:${GRADER_FILE}`]).toEqual({ policy: 'kept' });
      expect(parts[`file:${OXLINT}`]).toMatchObject({ policy: 'tool' });
      expect(parts[`file:${SEED_FILE}`]).toBeUndefined();
      expect(check.code).toBe(0);
      expect(check.out).toContain('update: already at 9.9.9');
      expect(second.code).toBe(0);
      expect(second.writes).toEqual([]);
    });
  });

  describe('--adopt with --force', () => {
    it('takes the shipped text of every differing tool file, never a seed, and converges', async () => {
      // ARRANGE
      handWritten();
      // ACT
      const first = await runUpdate(cwd, ['--adopt', '--force']);
      commitAll(cwd, 'adopt');
      const check = await runUpdate(cwd, ['--check']);
      const second = await runUpdate(cwd);
      // ASSERT
      expect(first.code).toBe(0);
      expect(read(cwd, GRADER_FILE)).toBe(read(current, GRADER_FILE));
      expect(read(cwd, SEED_FILE)).toBe(SEED_BY_HAND);
      const parts: Record<string, unknown> = manifestOf(cwd).parts;
      expect(parts[`file:${GRADER_FILE}`]).toMatchObject({ policy: 'tool' });
      expect(check.code).toBe(0);
      expect(second.writes).toEqual([]);
    });
  });

  describe('the update after an adopt', () => {
    it('reads a union line the user removes as kept removed, from the manifest and not from git', async () => {
      // ARRANGE
      handWritten();
      await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      commitAll(cwd, 'adopt');
      write(cwd, '.gitignore', read(cwd, '.gitignore').replace(`${IGNORED}\n`, ''));
      commitAll(cwd, 'drop a line');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(`kept removed line:.gitignore#${IGNORED}`);
    });

    it('replaces an older tool file the adopt recorded, as any update does', async () => {
      // ARRANGE
      handWritten();
      await runUpdate(cwd, ['--adopt', '--force'], { assets: OLDER_BOTH });
      commitAll(cwd, 'adopt');
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(GRADER_REPLACE);
      expect(read(cwd, GRADER_FILE)).toBe(read(current, GRADER_FILE));
    });
  });
});

describe('failure cases', () => {
  describe('an invalid ciBinary', () => {
    it.each([
      ['a path through ..', { command: 'npm run b', path: '../outside' }],
      ['a path holding an expression', { command: 'npm run b', path: 'dist/${{ env.X }}' }],
      ['a path with a glob character', { command: 'npm run b', path: 'dist/*' }],
      ['a path ending in a dot', { command: 'npm run b', path: 'dist/.' }],
      ['a command holding an expression', { command: 'echo ${{ github.head_ref }}', path: 'dist/tool' }],
    ])('stops with exit 2 naming the key and writes nothing for %s', async (_what, escaping) => {
      // ARRANGE
      const config = JSON.parse(read(cwd, 'harness.config.json')) as Record<string, unknown>;
      write(cwd, 'harness.config.json', `${JSON.stringify({ ...config, ciBinary: escaping }, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toContain('"ciBinary"');
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('an ADR a pack shipped that the user edited', () => {
    it('refuses it as edited and leaves every file untouched', async () => {
      // ARRANGE
      write(cwd, PACK_ADR_FILE, `${read(cwd, PACK_ADR_FILE)}A project rule.\n`);
      commitAll(cwd);
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`conflict edited file:${PACK_ADR_FILE}`);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('a domain prefix the user changed in a repo without the pack sources', () => {
    it('is a conflict and is left alone', async () => {
      // ARRANGE
      renameDomainPrefix(cwd);
      commitAll(cwd);
      const conflict = `conflict edited json:${CONFIG_JSON}#/domains/harness-adr`;
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(conflict);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('a tool file the user edited', () => {
    it('refuses with every file untouched, prints the diff, and refuses the same way again', async () => {
      // ARRANGE
      write(cwd, OXLINT, '{}\n');
      commitAll(cwd);
      const before = snapshot(cwd);
      const conflict = 'conflict edited file:.oxlintrc.json';
      // ACT
      const first = await runUpdate(cwd, [], { version: NEXT });
      const second = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(first.code).toBe(1);
      expect(first.out).toContain(conflict);
      expect(first.out).toContain('+++');
      expect(snapshot(cwd)).toEqual(before);
      expect(second.code).toBe(1);
      expect(second.out).toBe(first.out);
      expect(first.writes).toEqual([]);
    });

    it('applies none of the safe changes beside the conflict', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      write(cwd, OXLINT, '{}\n');
      commitAll(cwd);
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.out).toContain(GRADER_REPLACE);
      expect(outcome.code).toBe(1);
      expect(snapshot(cwd)).toEqual(before);
      expect(read(cwd, GRADER_FILE)).toContain(OLDER_GRADER_LINE.slice(1));
    });

    it('stays refused for a path --force=<path> does not name', async () => {
      // ARRANGE
      write(cwd, OXLINT, '{}\n');
      write(cwd, GRADER_FILE, 'mine\n');
      commitAll(cwd);
      const unnamed = `conflict edited file:${GRADER_FILE}`;
      // ACT
      const outcome = await runUpdate(cwd, [`--force=${OXLINT}`]);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(unnamed);
      expect(outcome.writes).toEqual([]);
    });

    it('replaces it under --force', async () => {
      // ARRANGE
      write(cwd, OXLINT, '{}\n');
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
    });
  });

  describe('a seed the user edited', () => {
    it('is never written, not even under --force', async () => {
      // ARRANGE
      useCopyOf(olderSeed);
      const edited = `${read(cwd, SEED_FILE)}declare const mine: 2;\n`;
      write(cwd, SEED_FILE, edited);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, SEED_FILE)).toBe(edited);
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('an incomplete example suite upgrade', () => {
    it('keeps both offers when only one of two replacements is requested', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const config = `${SUITE}/promptfooconfig.yaml`;
      const oldConfig = 'description: older example\n';
      write(cwd, config, oldConfig);
      rewriteManifest(cwd, (parts) => {
        parts[`file:${config}`] = {
          policy: 'seed',
          digest: digestOf(canonical({ kind: 'file', path: relPath(config) }, oldConfig)),
        };
      });
      commitAll(cwd, 'the older suite also has an older promptfoo config');
      const before = snapshot(cwd);

      // ACT
      const partial = await runUpdate(cwd, [`--force=${SUITE_TEST}`]);

      // ASSERT
      expect(partial.code).toBe(0);
      expect(partial.out).toContain(`offer file:${SUITE_TEST}`);
      expect(partial.out).toContain(`offer file:${config}`);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('does not add examples to an existing unrecorded grader test', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      rewriteManifest(cwd, (parts) => {
        for (const key of Object.keys(parts)) if (key.startsWith(`file:${SUITE}/`)) delete parts[key];
      });
      commitAll(cwd, 'the example suite predates its records');
      const previous = read(cwd, SUITE_TEST);
      const missing: string[] = [];

      // ACT
      const forced = await runUpdate(cwd, ['--force']);
      const after = snapshot(cwd);

      // ASSERT
      expect(forced.code).toBe(0);
      expect(read(cwd, SUITE_TEST)).toBe(previous);
      expect(NEW_SUITE_FILES.filter((file) => Object.hasOwn(after, file))).toEqual(missing);
    });
  });

  describe('an older example eval suite the user deleted', () => {
    it('is not recreated, not even under --force, and a second --check finds nothing', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      rmSync(join(cwd, 'skills/example'), { recursive: true });
      rmSync(join(cwd, SUITE), { recursive: true });
      commitAll(cwd, 'the adopter deletes the example');
      const none: string[] = [];
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const forced = await runUpdate(cwd, ['--force']);
      const again = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(createdSuiteLines(checked.out)).toEqual(none);
      expect(checked.code).toBe(0);
      expect(forced.code).toBe(0);
      expect(readdirSync(join(cwd, 'evals/skills'))).toEqual(none);
      expect(readdirSync(join(cwd, 'skills'))).toEqual(none);
      expect(again.code).toBe(0);
    });
  });

  describe('an older example eval suite whose grader test the user edited', () => {
    it('keeps the edit and seeds no half of the newer suite, not even under --force', async () => {
      // ARRANGE
      const edited = 'export const mine = 2;\n';
      seedOlderSuite(cwd);
      write(cwd, SUITE_TEST, edited);
      commitAll(cwd, 'the adopter edits the grader test');
      const before = snapshot(cwd);
      // ACT
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(forced.code).toBe(0);
      expect(read(cwd, SUITE_TEST)).toBe(edited);
      expect(snapshot(cwd)).toEqual(before);
      expect(forced.out).toContain('Update the suite manually.');
    });
  });

  describe('an older example eval suite whose case the user edited', () => {
    it('replaces no grader test whose examples it holds back, not even under --force', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const olderTest = read(cwd, SUITE_TEST);
      const casePath = `${SUITE}/cases/example/example.json`;
      write(cwd, casePath, '[]\n');
      commitAll(cwd, 'the adopter edits the case');
      const before = snapshot(cwd);
      // ACT
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(forced.code).toBe(0);
      expect(read(cwd, SUITE_TEST)).toBe(olderTest);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('an older example eval suite in a repo that opts into the EVL pack', () => {
    it('warns that EVL-004 fails on the suite until it is upgraded, and says how', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { adrPacks: string[] };
      write(
        cwd,
        'harness.config.json',
        `${JSON.stringify({ ...config, adrPacks: [...config.adrPacks, 'evl'] }, null, 2)}\n`,
      );
      commitAll(cwd, 'the adopter opts into EVL');
      const warning = `warning: Kept ${SUITE} unchanged and deferred 6 new files. Run hancrafted update --force=${SUITE_TEST} to upgrade the suite. Check the grader examples against EVL-004.`;
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(checked.out).toContain(warning);
    });
  });

  describe('a tool file the user deleted', () => {
    it('is a conflict until --force names it', async () => {
      // ARRANGE
      rmSync(join(cwd, OXLINT));
      commitAll(cwd);
      const conflict = 'conflict deleted file:.oxlintrc.json';
      // ACT
      const refused = await runUpdate(cwd);
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(refused.code).toBe(1);
      expect(refused.out).toContain(conflict);
      expect(forced.code).toBe(0);
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
    });
  });

  describe('a retired tool file the user edited', () => {
    it('is a conflict, and --force deletes it', async () => {
      // ARRANGE
      write(cwd, 'legacy/old.txt', 'mine\n');
      recordAs(cwd, { kind: 'file', path: relPath('legacy/old.txt') }, 'retired file\n');
      commitAll(cwd);
      const conflict = 'conflict edited file:legacy/old.txt';
      // ACT
      const refused = await runUpdate(cwd);
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(refused.code).toBe(1);
      expect(refused.out).toContain(conflict);
      expect(forced.code).toBe(0);
      expect(snapshot(cwd)['legacy/old.txt']).toBeUndefined();
    });
  });

  describe('a link the user replaced by a file', () => {
    it('is a conflict and is left alone', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      rmSync(join(cwd, link));
      writeFileSync(join(cwd, link), 'a real file\n');
      commitAll(cwd);
      const conflict = `conflict edited link:${link}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(conflict);
      expect(read(cwd, link)).toBe('a real file\n');
    });

    it('is replaced by the link under --force=<path>', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const target = snapshot(cwd)[link];
      rmSync(join(cwd, link));
      writeFileSync(join(cwd, link), 'a real file\n');
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, [`--force=${link}`]);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(snapshot(cwd)[link]).toBe(target);
    });
  });

  describe('a dirty tree', () => {
    it('refuses to write and changes nothing', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      write(cwd, 'scratch.txt', 'uncommitted\n');
      const before = snapshot(cwd);
      const message = /uncommitted changes/;
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.err).toMatch(message);
      expect(snapshot(cwd)).toEqual(before);
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('a stopped run', () => {
    it('is put back by an interrupt after the file writes, and the rerun converges', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      const stopOnFirstWrite = (_path: string, fire: (signal: 'SIGINT') => void): void => fire('SIGINT');
      // ACT
      const stopped = await runUpdate(cwd, ['--force'], { version: NEXT, onWrite: stopOnFirstWrite });
      const restored = snapshot(cwd);
      const rerun = await runUpdate(cwd, ['--force'], { version: NEXT });
      commitAll(cwd);
      const again = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(stopped.code).toBe(130);
      expect(restored).toEqual(before);
      expect(status()).toBe('');
      expect(rerun.code).toBe(0);
      expect(again.writes).toEqual([]);
    });

    it.each([
      ['SIGINT', 130],
      ['SIGTERM', 143],
    ] as const)('is put back by a real %s that lands during the writes, with exit %i', (signal, exit) => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      const message = `update: stopped by ${signal}. The project is back as it was before update.`;
      // ACT
      const outcome = updateSignalledAtFirstWrite(cwd, signal);
      // ASSERT
      expect(outcome.err).toContain(message);
      expect(outcome.code).toBe(exit);
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });

    it('writes the manifest last, so a run killed before it reads its files as in sync next time', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const manifest = join(cwd, '.hancrafted/manifest.json');
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.writes.length).toBeGreaterThan(1);
      expect(outcome.writes.at(-1)).toBe(manifest);
      expect(outcome.writes.filter((path) => path === manifest)).toHaveLength(1);
    });

    it('is put back when the manifest cannot be written, with exit 3', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      let refused = false;
      const refuseManifest = (path: string): boolean => {
        const first = path.endsWith('.hancrafted/manifest.json') && !refused;
        refused = refused || first;
        return first;
      };
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT, failWrite: refuseManifest });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });
  });

  describe('a signal that lands with a write failure', () => {
    it('stays a stop with the write cause named, and puts the project back', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      const stopOnFirstWrite = (_path: string, fire: (signal: 'SIGINT') => void): void => fire('SIGINT');
      const refuseManifest = (path: string): boolean => path.endsWith('.hancrafted/manifest.json');
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], {
        version: NEXT,
        onWrite: stopOnFirstWrite,
        failWrite: refuseManifest,
      });
      // ASSERT
      expect(outcome.code).toBe(130);
      expect(outcome.err).toMatch(/stopped by SIGINT; disk refused .*manifest\.json\./);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('a stopped run whose put-back meets a read-only folder', () => {
    const refuseManifestOnce = (): ((path: string) => boolean) => {
      let refused = false;
      return (path) => {
        const first = path.endsWith('.hancrafted/manifest.json') && !refused;
        refused = refused || first;
        return first;
      };
    };

    it('skips the files whose bytes never changed, so a read-only folder does not stop the put-back', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      const folder = join(cwd, '.hancrafted');
      chmodSync(folder, 0o555);
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT }).finally(() => chmodSync(folder, 0o755));
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(outcome.err).toContain('The project is back as it was before update.');
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });

    it('writes back no file whose bytes the run never changed', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const manifest = join(cwd, '.hancrafted/manifest.json');
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT, failWrite: refuseManifestOnce() });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(outcome.writes).not.toContain(manifest);
      expect(status()).toBe('');
    });

    it('goes on past a file it cannot write back, and git puts that file back', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      let configWrites = 0;
      const refuseManifest = refuseManifestOnce();
      const refuse = (path: string): boolean => {
        if (path.endsWith('/harness.config.json')) configWrites += 1;
        return refuseManifest(path) || (path.endsWith('/harness.config.json') && configWrites > 1);
      };
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT, failWrite: refuse });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });

    it('names each path it could not put back', async () => {
      // ARRANGE
      useCopyOf(withoutGrader);
      const stuck = (path: string): boolean => path.endsWith('/graders') || path.endsWith(`/${GRADER_FILE}`);
      // ACT
      const outcome = await runUpdate(cwd, [], { failWrite: refuseManifestOnce(), failRemove: stuck });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(outcome.err).toContain('Putting the project back failed too');
      expect(outcome.err).toContain(GRADER_FILE);
    });
  });

  describe('a repo update cannot read', () => {
    it('exits 2 when harness.config.json is missing and points to init', async () => {
      // ARRANGE
      rmSync(join(cwd, 'harness.config.json'));
      const pointer = /hancrafted init/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toMatch(pointer);
    });

    it('exits 2 when the manifest was written by a newer hancrafted', async () => {
      // ARRANGE
      const manifest = read(cwd, '.hancrafted/manifest.json').replace('"writer": "9.9.9"', '"writer": "99.0.0"');
      write(cwd, '.hancrafted/manifest.json', manifest);
      const message = /last updated by hancrafted 99\.0\.0/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toMatch(message);
    });
  });

  describe('a git index update cannot read', () => {
    it('exits 3 and writes nothing when git ls-files fails in the working tree', async () => {
      // ARRANGE
      const firstOnPath = stubGitFailingLsFiles();
      const before = snapshot(cwd);
      const named = 'git ls-files';
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { firstOnPath });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(outcome.err).toContain(named);
      expect(outcome.writes).toEqual([]);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('a manifest written by a newer hancrafted', () => {
    const newerManifest = (): void => {
      const manifest = read(cwd, '.hancrafted/manifest.json').replace('"writer": "9.9.9"', '"writer": "99.0.0"');
      write(cwd, '.hancrafted/manifest.json', manifest);
    };

    it('is named before an integration in harness.config.json this binary does not know', async () => {
      // ARRANGE
      newerManifest();
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      write(
        cwd,
        'harness.config.json',
        `${JSON.stringify({ ...config, integrations: [...config.integrations, 'from-the-future'] }, null, 2)}\n`,
      );
      const message = /last updated by hancrafted 99\.0\.0/;
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toMatch(message);
    });

    it('is named before a missing harness.config.json', async () => {
      // ARRANGE
      newerManifest();
      rmSync(join(cwd, 'harness.config.json'));
      const message = /last updated by hancrafted 99\.0\.0/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toMatch(message);
    });
  });

  describe('an effect that fails', () => {
    it('puts the project back and exits 3 when npm fails', async () => {
      // ARRANGE
      editPackage(cwd, ({ devDependencies }) => {
        devDependencies.fallow = '~3.50.0';
      });
      rewriteManifest(cwd, (parts) => {
        parts['json:package.json#/devDependencies/fallow'] = { policy: 'tool', digest: digestOf('"~3.50.0"') };
      });
      commitAll(cwd, 'an older fallow');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, [], { failing: 'npm' });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(outcome.err).toContain('back as it was');
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });
  });

  describe('a dev dependency an older init wrote without a record, at a range the user changed', () => {
    it('refuses promptfoo "^0.127.0" as conflict unknown and runs no npm', async () => {
      // ARRANGE
      unrecordedPromptfoo(cwd, '^0.127.0');
      const conflict = `conflict unknown ${PROMPTFOO_KEY}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(conflict);
      expect(outcome.foreign).toEqual([]);
    });
  });

  describe('a hand-installed promptfoo at the range an older init wrote without a record', () => {
    const PROMPTFOO_CONFLICT = `conflict unknown ${PROMPTFOO_KEY}`;

    const PROMPTFOO_REPLACE = `replace ${PROMPTFOO_KEY}`;

    it('refuses it when a manifest that records dev dependencies has no eval record, as eval is newly enabled', async () => {
      // ARRANGE
      rewriteManifest(cwd, (parts) => {
        for (const key of Object.keys(parts)) if (/evals\/|scripts\/eval|promptfoo/.test(key)) delete parts[key];
      });
      handInstalledPromptfoo(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(PROMPTFOO_CONFLICT);
      expect(outcome.foreign).toEqual([]);
    });

    it('refuses it when the manifest records no dev dependency and the user kept every package.json part', async () => {
      // ARRANGE
      editPackage(cwd, ({ scripts }) => {
        scripts.eval = 'node my-eval.js';
      });
      unrecordedPromptfoo(cwd, '~0.127.0');
      rewriteManifest(cwd, (parts) => {
        for (const [key, recorded] of Object.entries(parts)) {
          if (key.startsWith('json:package.json#') && (recorded as { policy: string }).policy === 'tool') {
            parts[key] = { policy: 'kept' };
          }
        }
      });
      commitAll(cwd, 'a legacy --keep=package.json run');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(PROMPTFOO_CONFLICT);
      expect(outcome.foreign).toEqual([]);
    });

    it('asks --adopt for an answer, since an adopt takes no base', async () => {
      // ARRANGE
      handWritten();
      handInstalledPromptfoo(cwd);
      const differs = `differs ${PROMPTFOO_KEY}; answer with --keep=package.json or --force=package.json`;
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(differs);
    });

    it('reads it as unknown in a repo with no manifest and no git history', async () => {
      // ARRANGE
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      rmSync(join(cwd, '.git'), { recursive: true });
      editPackage(cwd, ({ devDependencies }) => {
        devDependencies.promptfoo = '~0.127.0';
      });
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(PROMPTFOO_CONFLICT);
      expect(outcome.out).not.toContain(PROMPTFOO_REPLACE);
    });

    it('reads it as unknown in a repo with no manifest whose init commit held no dev dependency', async () => {
      // ARRANGE
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      editPackage(cwd, (manifest) => {
        manifest.devDependencies = {};
      });
      git(cwd, 'add', '-A');
      git(cwd, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '--amend', '--no-edit');
      handInstalledPromptfoo(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(PROMPTFOO_CONFLICT);
      expect(outcome.out).not.toContain(PROMPTFOO_REPLACE);
    });
  });

  describe('a dev dependency the user changed', () => {
    it('refuses as conflict edited and runs no npm', async () => {
      // ARRANGE
      editPackage(cwd, ({ devDependencies }) => {
        devDependencies.fallow = '^3.60.0';
      });
      commitAll(cwd, 'the user moves fallow');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain('conflict edited json:package.json#/devDependencies/fallow');
      expect(outcome.foreign).toEqual([]);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('is kept by --keep=package.json', async () => {
      // ARRANGE
      editPackage(cwd, ({ devDependencies }) => {
        devDependencies.fallow = '^3.60.0';
      });
      commitAll(cwd, 'the user moves fallow');
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=package.json']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(JSON.parse(read(cwd, 'package.json')).devDependencies.fallow).toBe('^3.60.0');
    });
  });

  describe('a declared dev dependency outside the shipped range', () => {
    it('keeps the vite package.json declares, runs no npm for it and says how to move it', async () => {
      // ARRANGE
      viteDeclared(cwd, '^5.4.0', '5.4.0');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(npmInstalls(outcome)).toEqual([]);
      expect(outcome.out).toContain(VITE_KEPT);
      expect(JSON.parse(read(cwd, 'package.json')).devDependencies.vite).toBe('^5.4.0');
    });

    it('says how to move it under --check and still exits 0 when nothing else is due', async () => {
      // ARRANGE
      viteDeclared(cwd, '^5.4.0', '5.4.0');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(VITE_KEPT);
      expect(outcome.out).toContain('update: already at');
    });
  });

  describe('a dev dependency the root declares in another field', () => {
    it('installs no vite that dependencies declare inside the range, and plans no effect for it', async () => {
      // ARRANGE
      forgetVite(cwd);
      viteDeclaredIn(cwd, 'dependencies', '8.0.0');
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(checked.out).not.toMatch(VITE_EFFECT);
      expect(outcome.code).toBe(0);
      expect(npmInstalls(outcome)).toEqual([]);
      expect(JSON.parse(read(cwd, 'package.json')).devDependencies.vite).toBeUndefined();
    });
  });

  describe('a declared typescript outside the shipped one', () => {
    it('prints no keep note for a typescript 8 the root declares, since a present typescript is left', async () => {
      // ARRANGE
      typescriptDeclared(cwd, '8.0.1');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toContain('keep   typescript');
      expect(npmInstalls(outcome)).toEqual([]);
    });

    it('prints no keep note for a typescript 5 the root declares', async () => {
      // ARRANGE
      typescriptDeclared(cwd, '5.9.3');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.out).not.toContain('keep   typescript');
    });
  });

  describe('a JSON value the user changed to another type', () => {
    const reshape = (path: string, change: (document: Record<string, unknown>) => void): void => {
      const document = JSON.parse(read(cwd, path)) as Record<string, unknown>;
      change(document);
      write(cwd, path, `${JSON.stringify(document, null, 2)}\n`);
      commitAll(cwd, 'the user reshapes a value');
    };

    it.each([
      ['package.json', 'engines', (document: Record<string, unknown>) => void (document.engines = 'node >= 18')],
      [
        '.claude/settings.json',
        'permissions',
        (document: Record<string, unknown>) => void (document.permissions = 'ask'),
      ],
      [
        '.claude/settings.json',
        'permissions.allow',
        (document: Record<string, unknown>) =>
          void ((document.permissions as Record<string, unknown>).allow = 'Bash(make *)'),
      ],
      [
        '.claude/settings.json',
        'permissions.allow',
        (document: Record<string, unknown>) =>
          void ((document.permissions as Record<string, unknown>).allow = { mine: 1 }),
      ],
    ])('keeps %s %s as the user wrote it, with and without --force', async (path, _, change) => {
      // ARRANGE
      reshape(path, change);
      const before = snapshot(cwd);
      // ACT
      await runUpdate(cwd);
      const plain = snapshot(cwd);
      await runUpdate(cwd, ['--force']);
      // ASSERT
      expect({ plain, forced: snapshot(cwd) }).toEqual({ plain: before, forced: before });
    });

    it.each([
      [
        'package.json',
        'json:package.json#/engines/',
        (document: Record<string, unknown>) => void (document.engines = 'node >= 18'),
      ],
      [
        '.claude/settings.json',
        'jsonItem:.claude/settings.json#/permissions/allow=',
        (document: Record<string, unknown>) =>
          void ((document.permissions as Record<string, unknown>).allow = 'Bash(make *)'),
      ],
    ])('keeps a value in %s whose parts the manifest never recorded, under --force', async (path, recorded, change) => {
      // ARRANGE
      rewriteManifest(cwd, (parts) => {
        for (const key of Object.keys(parts)) if (key.startsWith(recorded)) delete parts[key];
      });
      reshape(path, change);
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(snapshot(cwd)).toEqual(before);
    });

    it.each([
      [[], 'plain'],
      [['--force'], 'bare force'],
      [['--force=package.json'], 'named force'],
      [['--check'], 'check'],
    ])(
      'refuses package.json engines as a string as conflict reshaped, naming the file and the value (%j, %s)',
      async (argv) => {
        // ARRANGE
        reshape('package.json', (document) => void (document.engines = 'node >= 18'));
        const before = snapshot(cwd);
        const conflict = 'conflict reshaped json:package.json#/engines/node';
        const shown =
          'package.json: /engines holds "node >= 18", not an object; update writes below it only into an object';
        // ACT
        const outcome = await runUpdate(cwd, argv);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain(conflict);
        expect(outcome.out).toContain(shown);
        expect(snapshot(cwd)).toEqual(before);
      },
    );

    it('refuses a permissions allow-list turned into a string under --force=<path>, naming the value', async () => {
      // ARRANGE
      reshape('.claude/settings.json', (document) => {
        (document.permissions as Record<string, unknown>).allow = 'Bash(make *)';
      });
      const before = snapshot(cwd);
      const shown =
        '.claude/settings.json: /permissions/allow holds "Bash(make *)", not a list; update adds items only to a list';
      const refusal = /no --force takes a value of another type or a file that is not JSON\. Edit it back first;/;
      // ACT
      const outcome = await runUpdate(cwd, ['--force=.claude/settings.json']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toMatch(/^conflict reshaped jsonItem:\.claude\/settings\.json#\/permissions\/allow=/m);
      expect(outcome.out).toContain(shown);
      expect(outcome.err).toMatch(refusal);
      expect(snapshot(cwd)).toEqual(before);
    });

    it.each([
      ['[]\n', 'package.json: the root holds [], not an object; update writes below it only into an object'],
      ['"mine"\n', 'package.json: the root holds "mine", not an object; update writes below it only into an object'],
      ['null\n', 'package.json: the root holds null, not an object; update writes below it only into an object'],
      ['5\n', 'package.json: the root holds 5, not an object; update writes below it only into an object'],
      ['{ "name": \n', 'package.json is not valid JSON; update writes into it only once it parses'],
    ])('refuses a package.json of %j as conflict reshaped in every mode', async (text, shown) => {
      // ARRANGE
      write(cwd, 'package.json', text);
      commitAll(cwd, 'the user rewrites package.json');
      const before = snapshot(cwd);
      const modes = [[], ['--force'], ['--force=package.json'], ['--check']];
      // ACT
      const outcomes = [];
      for (const argv of modes) outcomes.push(await runUpdate(cwd, argv));
      // ASSERT
      for (const outcome of outcomes) {
        expect(outcome.code).toBe(1);
        expect(outcome.out).toMatch(/^conflict reshaped json:package\.json#\/engines\/node$/m);
        expect(outcome.out).not.toMatch(/^conflict (?!reshaped)/m);
        expect(outcome.out).toContain(shown);
        expect(outcome.foreign).toEqual([]);
      }
      expect(snapshot(cwd)).toEqual(before);
    });

    it('refuses a skills-lock.json that is not valid JSON as conflict reshaped under --force', async () => {
      // ARRANGE
      write(cwd, 'skills-lock.json', '{ "skills": \n');
      commitAll(cwd, 'the user breaks skills-lock.json');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toMatch(/^conflict reshaped skill:cleanup$/m);
      expect(outcome.out).toContain('skills-lock.json is not valid JSON; update writes into it only once it parses');
      expect(snapshot(cwd)).toEqual(before);
    });

    it.each([
      ['.claude/settings.json', /^conflict reshaped json(Item)?:\.claude\/settings\.json#/m],
      ['skills-lock.json', /^conflict reshaped skill:cleanup$/m],
    ])('refuses a %s of null as conflict reshaped in every mode', async (path, conflict) => {
      // ARRANGE
      write(cwd, path, 'null\n');
      commitAll(cwd, `the user empties ${path}`);
      const before = snapshot(cwd);
      const shown = `${path}: the root holds null, not an object; update writes below it only into an object`;
      const modes = [[], ['--force'], [`--force=${path}`], ['--check']];
      // ACT
      const outcomes = [];
      for (const argv of modes) outcomes.push(await runUpdate(cwd, argv));
      // ASSERT
      for (const outcome of outcomes) {
        expect(outcome.code).toBe(1);
        expect(outcome.out).toMatch(conflict);
        expect(outcome.out).toContain(shown);
      }
      expect(snapshot(cwd)).toEqual(before);
    });

    it('holds a package.json of null under --keep=package.json and exits 0', async () => {
      // ARRANGE
      const held = 'null\n';
      write(cwd, 'package.json', held);
      commitAll(cwd, 'the user empties package.json');
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=package.json']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toMatch(/^conflict /m);
      expect(read(cwd, 'package.json')).toBe(held);
    });

    it('takes no reshaped value once --keep holds the file', async () => {
      // ARRANGE
      reshape('package.json', (document) => void (document.engines = 'node >= 18'));
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=package.json']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toMatch(/^conflict /m);
      expect(JSON.parse(read(cwd, 'package.json')).engines).toBe('node >= 18');
    });
  });

  describe('--adopt, a differing tool file nothing takes', () => {
    it('refuses a differing tool file it does not name, and changes nothing', async () => {
      // ARRANGE
      handWritten();
      write(cwd, OXLINT, '{}\n');
      commitAll(cwd, 'a second hand-written file');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`conflict unknown file:${OXLINT}`);
      expect(snapshot(cwd)).toEqual(before);
      expect(outcome.writes).toEqual([]);
    });

    it('refuses a differing tool file the named --force does not take', async () => {
      // ARRANGE
      handWritten();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt', `--force=${OXLINT}`]);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`conflict unknown file:${GRADER_FILE}`);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('--adopt, a write run a signal stops', () => {
    it('puts the tree back with no manifest, and the rerun records it', async () => {
      // ARRANGE
      handWritten();
      const before = snapshot(cwd);
      const stopOnFirstWrite = (_path: string, fire: (signal: 'SIGINT') => void): void => fire('SIGINT');
      // ACT
      const stopped = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`], { onWrite: stopOnFirstWrite });
      const restored = snapshot(cwd);
      const left = status();
      const rerun = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      // ASSERT
      expect(stopped.code).toBe(130);
      expect(restored).toEqual(before);
      expect(left).toBe('');
      expect(rerun.code).toBe(0);
      expect(recordIn(cwd, `file:${GRADER_FILE}`)).toEqual({ policy: 'kept' });
    });
  });

  describe('--adopt, a write run on a dirty tree', () => {
    it('refuses to write on a dirty tree', async () => {
      // ARRANGE
      handWritten();
      write(cwd, 'scratch.txt', 'uncommitted\n');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt', '--force']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.err).toMatch(/uncommitted changes/);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('a refused --adopt', () => {
    it('exits 2 when the repo already has a manifest, and points to update', async () => {
      // ARRANGE
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt', '--force']);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toContain('already has');
      expect(snapshot(cwd)).toEqual(before);
    });

    it('exits 2 beside --check, a usage error', async () => {
      // ARRANGE
      const argv = ['--adopt', '--check'];
      // ACT
      const outcome = await runUpdate(cwd, argv);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toContain('usage: hancrafted update');
    });

    it('exits 2 in a folder with no harness.config.json', async () => {
      // ARRANGE
      rmSync(join(cwd, 'harness.config.json'));
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      commitAll(cwd, 'no config');
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toContain('harness.config.json is missing');
    });
  });
});

describe('edge cases', () => {
  describe('a pack catalog that is not committed', () => {
    it('does not make the repo hold the pack sources, so an edited pack ADR is still a conflict', async () => {
      // ARRANGE
      syncEditedPack();
      write(cwd, PACK_CATALOG, '{}\n');
      const conflict = `conflict edited file:${PACK_ADR_FILE}`;
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(conflict);
    });
  });

  describe('init in a repo that holds the pack sources', () => {
    it('leaves the pack ADRs and rules links to adr sync', async () => {
      // ARRANGE
      counter += 1;
      cwd = join(root, `case-${counter}`);
      mkdirSync(cwd, { recursive: true });
      git(cwd, 'init', '--quiet', '-b', 'main');
      holdPackSources();
      // ACT
      const outcome = await drive({ command: 'init', cwd, argv: ['--yes'] }, {});
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(snapshot(cwd)[PACK_ADR_FILE]).toBeUndefined();
      expect(firstRulesLink(cwd)).toBe('');
    });
  });

  describe('init where git cannot read the index', () => {
    it('exits 3 and writes nothing', async () => {
      // ARRANGE
      counter += 1;
      cwd = join(root, `case-${counter}`);
      mkdirSync(cwd, { recursive: true });
      git(cwd, 'init', '--quiet', '-b', 'main');
      const firstOnPath = stubGitFailingLsFiles();
      const named = 'git ls-files';
      // ACT
      const outcome = await drive({ command: 'init', cwd, argv: ['--yes'] }, { firstOnPath });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(outcome.err).toContain(named);
      expect(snapshot(cwd)).toEqual({});
    });
  });

  describe('a dev dependency locked only for another package', () => {
    it('installs the vite range over a vite outside it that package.json does not declare, with no note', async () => {
      // ARRANGE
      forgetVite(cwd);
      viteLockedOnlyAsPeer(cwd, '5.4.0');
      const expected = [[...NPM_INSTALL, 'vite@^6.4.0 || ^7.0.0 || ^8.0.0']];
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(npmInstalls(outcome)).toEqual(expected);
      expect(outcome.out).not.toContain('keep   vite');
    });
  });

  describe('the command line', () => {
    it('prints help and exits 0', async () => {
      // ARRANGE
      const usage = 'usage: hancrafted update';
      // ACT
      const outcome = await runUpdate(cwd, ['--help']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(usage);
    });

    it.each([['--nope'], ['--check', '--keep=.oxlintrc.json'], ['--check', '--force'], ['--keep'], ['--force=']])(
      'exits 2 on %s',
      async (...argv) => {
        // ARRANGE
        const before = snapshot(cwd);
        // ACT
        const outcome = await runUpdate(cwd, argv);
        // ASSERT
        expect(outcome.code).toBe(2);
        expect(snapshot(cwd)).toEqual(before);
      },
    );

    it('warns when --force names a path update does not ship, and goes on', async () => {
      // ARRANGE
      const path = 'no/such/file.txt';
      // ACT
      const outcome = await runUpdate(cwd, [`--force=${path}`]);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.err).toBe(`update: warning: --force names ${path}, which update does not ship\n`);
    });

    it('exits 2 when --keep names a path that is not a tool part', async () => {
      // ARRANGE
      const path = 'no/such/file.txt';
      // ACT
      const outcome = await runUpdate(cwd, [`--keep=${path}`]);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toContain(path);
    });
  });

  describe('a link git checked out as a file', () => {
    it('reads a file holding the link target as the link, as git writes it with core.symlinks=false', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const target = readlinkSync(join(cwd, link));
      rmSync(join(cwd, link));
      writeFileSync(join(cwd, link), target);
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toContain(link);
    });
  });

  describe('a rules link whose ADR is itself a link', () => {
    it('reads the rules link by its own target, so it stays in sync', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const adr = join(cwd, link, '..', readlinkSync(join(cwd, link)));
      writeFileSync(join(cwd, 'adr-elsewhere.md'), readFileSync(adr, 'utf8'));
      rmSync(adr);
      symlinkSync(join(cwd, 'adr-elsewhere.md'), adr);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toContain(`link:${link}`);
    });
  });

  describe('a link the user pointed elsewhere', () => {
    it('is a conflict, not a replace', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      rmSync(join(cwd, link));
      symlinkSync('../../README-elsewhere.md', join(cwd, link));
      writeFileSync(join(cwd, 'README-elsewhere.md'), 'x\n');
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(readFileSync(join(cwd, 'README-elsewhere.md'), 'utf8')).toBe('x\n');
    });
  });

  describe('--adopt, a bare run on unusual trees', () => {
    it('runs on a dirty tree, as --check does', async () => {
      // ARRANGE
      handWritten();
      write(cwd, 'scratch.txt', 'uncommitted\n');
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`differs file:${GRADER_FILE}`);
      expect(outcome.err).not.toMatch(/uncommitted changes/);
    });

    it('never reads the hand-written init commit as shipped text', async () => {
      // ARRANGE
      handWritten();
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.out).not.toContain('bootstrap:');
      expect(outcome.out).not.toContain(`replace file:${GRADER_FILE}`);
      expect(read(cwd, GRADER_FILE)).toBe(BY_HAND);
    });
  });
});
