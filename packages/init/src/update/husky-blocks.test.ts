import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome, ProcessRequest } from '@hancrafted/kernel';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { configFrom, configText, setupAt } from '../config/project-setup.testing.ts';
import { createUpdateCommand } from '../index.ts';
import { SILENT } from '../testing.ts';
import { canonical } from './canonical.pure.ts';
import { digester } from './digest.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Locator } from './part.types.ts';

const VERSION = '9.9.9';
const REAL = nodePorts(treeAssets(sourceTreeRoot()));
const PACKAGE_JSON = {
  name: 'adopter',
  private: true,
  type: 'module',
  devDependencies: { husky: '^9.1.7', 'lint-staged': '^16.0.0', typescript: '^5.9.0' },
  scripts: { prepare: 'husky' },
};
const OLD_VERIFY_PRE_COMMIT = 'hancrafted verify commit --from-hook\n';
const OLD_VERIFY_PRE_PUSH = 'hancrafted verify push --from-hook\n';
const OLD_TYPECHECK_PRE_PUSH = 'npx tsc --noEmit\n';
const OLD_LINT_STAGED_PRE_COMMIT =
  'hancrafted_status=$?; case $- in *e*) ;; *) [ "$hancrafted_status" -eq 0 ] || exit "$hancrafted_status" ;; esac\nif [ -x node_modules/.bin/lint-staged ]; then\n  node_modules/.bin/lint-staged || exit $?\nelse\n  echo "lint-staged is not installed, so this hook skips: node_modules/.bin/lint-staged" >&2\nfi\n';
const LINT_STAGED_CONFIG = '.lintstagedrc.json';
const OLD_EMPTY_CONFIG = '{}\n';
const LINT_STAGED_DEPENDENCY = 'json:package.json#/devDependencies/lint-staged';
const NO_LONGER_SHIPPED =
  'no longer shipped: lint-staged; if nothing else uses it, remove with `npm uninstall lint-staged`';

interface Answer {
  code: Outcome;
  out: string;
  commands: string[];
}

const checks = (hook: string): Locator => ({
  kind: 'block',
  path: relPath(`.husky/${hook}`),
  name: 'checks',
  comment: 'hash',
});

let root: string;
let withVerify: string;
let huskyOnly: string;
let counter = 0;

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], {
    cwd,
    encoding: 'utf8',
    env: Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
  });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
}

function commitAll(cwd: string, message: string): void {
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '--quiet', '-m', message);
}

async function update(cwd: string, argv: string[] = []): Promise<Answer> {
  const commands: string[] = [];
  const run = async (request: ProcessRequest) => {
    if (request.command === 'git') return REAL.proc.run(request);
    commands.push([request.command, ...request.args].join(' '));
    return SILENT;
  };
  let out = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (out += text), readStdin: async () => '' };
  const ports = { ...REAL, proc: { ...REAL.proc, run } };
  const code = await createUpdateCommand(ports, setupAt(ports, cwd, VERSION)).run(
    argv,
    io,
    placeAt(cwd as AbsolutePath),
  );
  return { code, out, commands };
}

async function adopter(name: string, integrations: string[]): Promise<string> {
  const cwd = join(root, name);
  mkdirSync(cwd, { recursive: true });
  git(cwd, 'init', '--quiet', '-b', 'main');
  const config = configText({ integrations, lintRules: [], hooks: ['pre-commit', 'pre-push'] });
  writeFileSync(join(cwd, 'package.json'), `${JSON.stringify(PACKAGE_JSON, null, 2)}\n`);
  writeFileSync(join(cwd, 'hancrafted.config.yaml'), config);
  commitAll(cwd, 'base');
  const adopted = await update(cwd, ['--adopt', '--force']);
  if (adopted.code !== 'succeeded') throw new Error(`adopt exited ${adopted.code}: ${adopted.out}`);
  commitAll(cwd, 'adopt');
  return cwd;
}

function copyOf(template: string): string {
  counter += 1;
  const cwd = join(root, `case-${counter}`);
  cpSync(template, cwd, { recursive: true });
  return cwd;
}

const hook = (cwd: string, name: string): string =>
  existsSync(join(cwd, '.husky', name)) ? readFileSync(join(cwd, '.husky', name), 'utf8') : '';

interface OldBlock {
  recorded: string;
  onDisk?: string;
}

function seedOldBlock(cwd: string, name: string, { recorded, onDisk = recorded }: OldBlock): void {
  const locator = checks(name);
  const block = `# harness:begin checks\n${onDisk}# harness:end checks\n`;
  const path = join(cwd, '.husky', name);
  mkdirSync(join(cwd, '.husky'), { recursive: true });
  const current = hook(cwd, name);
  const start = current.indexOf('# harness:begin checks\n');
  writeFileSync(path, start === -1 ? `${current}${block}` : `${current.slice(0, start)}${block}`);
  const manifestPath = join(cwd, '.hancrafted/manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { parts: Record<string, unknown> };
  const digest = digester(REAL.hash)(canonical(locator, recorded));
  manifest.parts[partKey(locator)] = { comment: 'hash', digest, policy: 'tool' };
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

const manifestPath = (cwd: string): string => join(cwd, '.hancrafted/manifest.json');

const recordedParts = (cwd: string): Record<string, unknown> =>
  (JSON.parse(readFileSync(manifestPath(cwd), 'utf8')) as { parts: Record<string, unknown> }).parts;

const lintStagedConfig = (cwd: string): string | undefined =>
  existsSync(join(cwd, LINT_STAGED_CONFIG)) ? readFileSync(join(cwd, LINT_STAGED_CONFIG), 'utf8') : undefined;

function seedOldEmptyConfig(cwd: string, onDisk = OLD_EMPTY_CONFIG): void {
  const locator: Locator = { kind: 'file', path: relPath(LINT_STAGED_CONFIG) };
  writeFileSync(join(cwd, LINT_STAGED_CONFIG), onDisk);
  const manifest = JSON.parse(readFileSync(manifestPath(cwd), 'utf8')) as { parts: Record<string, unknown> };
  manifest.parts[partKey(locator)] = {
    digest: digester(REAL.hash)(canonical(locator, OLD_EMPTY_CONFIG)),
    policy: 'tool',
  };
  manifest.parts[LINT_STAGED_DEPENDENCY] = manifest.parts['json:package.json#/devDependencies/husky'];
  writeFileSync(manifestPath(cwd), `${JSON.stringify(manifest, null, 2)}\n`);
}

function choose(cwd: string, integrations: string[]): void {
  const path = join(cwd, 'hancrafted.config.yaml');
  writeFileSync(
    path,
    configFrom(undefined).editConfig(readFileSync(path, 'utf8'), ['init', 'integrations'], integrations),
  );
}

beforeAll(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'husky-blocks-')));
  withVerify = await adopter('with-verify', ['husky', 'verify']);
  huskyOnly = await adopter('husky-only', ['husky']);
}, 60_000);

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('success cases', () => {
  describe('a repo whose husky blocks an older binary wrote', () => {
    it('replaces the old pre-commit and pre-push blocks with what this binary writes', async () => {
      // ARRANGE
      const cwd = copyOf(withVerify);
      const shipped = { preCommit: hook(withVerify, 'pre-commit'), prePush: hook(withVerify, 'pre-push') };
      seedOldBlock(cwd, 'pre-commit', { recorded: OLD_VERIFY_PRE_COMMIT });
      seedOldBlock(cwd, 'pre-push', { recorded: OLD_VERIFY_PRE_PUSH });
      commitAll(cwd, 'blocks an older binary wrote');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('replace block:.husky/pre-commit#checks');
      expect(outcome.out).toContain('replace block:.husky/pre-push#checks');
      expect(hook(cwd, 'pre-commit')).toBe(shipped.preCommit);
      expect(hook(cwd, 'pre-push')).toBe(shipped.prePush);
    });

    it('deletes the empty lint-staged config it shipped beside verify, reports the dependency, and settles', async () => {
      // ARRANGE
      const cwd = copyOf(withVerify);
      seedOldEmptyConfig(cwd);
      commitAll(cwd, 'the empty lint-staged config an older binary wrote');
      // ACT
      const outcome = await update(cwd);
      commitAll(cwd, 'update');
      const check = await update(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(`delete file:${LINT_STAGED_CONFIG}`);
      expect(outcome.out).toContain(NO_LONGER_SHIPPED);
      expect(lintStagedConfig(cwd)).toBeUndefined();
      expect(Object.keys(recordedParts(cwd))).not.toContain(LINT_STAGED_DEPENDENCY);
      expect(Object.keys(recordedParts(cwd))).not.toContain(`file:${LINT_STAGED_CONFIG}`);
      expect(check.code).toBe('succeeded');
    });

    it('deletes the lint-staged pre-commit block and the empty config without verify', async () => {
      // ARRANGE
      const cwd = copyOf(huskyOnly);
      seedOldEmptyConfig(cwd);
      seedOldBlock(cwd, 'pre-commit', { recorded: OLD_LINT_STAGED_PRE_COMMIT });
      commitAll(cwd, 'the lint-staged setup an older binary wrote');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('delete block:.husky/pre-commit#checks');
      expect(outcome.out).toContain(`delete file:${LINT_STAGED_CONFIG}`);
      expect(hook(cwd, 'pre-commit')).not.toContain('lint-staged');
      expect(lintStagedConfig(cwd)).toBeUndefined();
    });

    it('deletes the old typecheck block from pre-push when verify is not chosen', async () => {
      // ARRANGE
      const cwd = copyOf(huskyOnly);
      seedOldBlock(cwd, 'pre-push', { recorded: OLD_TYPECHECK_PRE_PUSH });
      commitAll(cwd, 'the typecheck block an older binary wrote');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('delete block:.husky/pre-push#checks');
      expect(hook(cwd, 'pre-push')).not.toContain(OLD_TYPECHECK_PRE_PUSH);
    });
  });
});

describe('failure cases', () => {
  describe('an old husky block the user edited', () => {
    it('is a conflict, and update writes nothing', async () => {
      // ARRANGE
      const cwd = copyOf(withVerify);
      seedOldBlock(cwd, 'pre-commit', {
        recorded: OLD_VERIFY_PRE_COMMIT,
        onDisk: 'hancrafted verify commit --from-hook --verbose\n',
      });
      const edited = hook(cwd, 'pre-commit');
      commitAll(cwd, 'the user edits the old block');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toMatch(/^conflict .*block:\.husky\/pre-commit#checks/m);
      expect(hook(cwd, 'pre-commit')).toBe(edited);
    });
  });

  describe('an empty lint-staged config the user since filled in', () => {
    it('is a conflict, and update deletes nothing', async () => {
      // ARRANGE
      const cwd = copyOf(withVerify);
      const edited = '{ "*.ts": "eslint --fix" }\n';
      seedOldEmptyConfig(cwd, edited);
      commitAll(cwd, 'the user fills in the empty lint-staged config');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toMatch(/^conflict .*file:\.lintstagedrc\.json/m);
      expect(lintStagedConfig(cwd)).toBe(edited);
    });
  });
});

describe('edge cases', () => {
  describe('an adopter whose empty lint-staged config update removed, who then chooses oxlint', () => {
    it('gets the lint-staged config and dependency back', async () => {
      // ARRANGE
      const cwd = copyOf(withVerify);
      seedOldEmptyConfig(cwd);
      commitAll(cwd, 'the empty lint-staged config an older binary wrote');
      await update(cwd);
      const packageJson = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as typeof PACKAGE_JSON;
      const { 'lint-staged': _uninstalled, ...kept } = packageJson.devDependencies;
      writeFileSync(
        join(cwd, 'package.json'),
        `${JSON.stringify({ ...packageJson, devDependencies: kept }, null, 2)}\n`,
      );
      choose(cwd, ['husky', 'verify', 'oxlint']);
      commitAll(cwd, 'npm uninstall lint-staged, then choose oxlint');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(lintStagedConfig(cwd)).toContain('oxlint --fix');
      expect(
        outcome.commands.some((command) => command.startsWith('npm install') && command.includes('lint-staged')),
      ).toBe(true);
      expect(Object.keys(recordedParts(cwd))).toContain(LINT_STAGED_DEPENDENCY);
    });
  });

  describe('the old typecheck block the user edited, with verify not chosen', () => {
    it('is a conflict, not a delete', async () => {
      // ARRANGE
      const cwd = copyOf(huskyOnly);
      seedOldBlock(cwd, 'pre-push', {
        recorded: OLD_TYPECHECK_PRE_PUSH,
        onDisk: 'npx tsc --noEmit -p tsconfig.app.json\n',
      });
      commitAll(cwd, 'the user edits the old typecheck block');
      const before = hook(cwd, 'pre-push');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toMatch(/^conflict .*block:\.husky\/pre-push#checks/m);
      expect(hook(cwd, 'pre-push')).toBe(before);
    });
  });
});
