import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Action } from '../plan/plan.types.ts';
import { apply } from './apply.impure.ts';

let cwd: AbsolutePath;

let calls: ProcessRequest[];

let insideWorkTree: boolean;

let logged: string[];

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-target-')) as AbsolutePath;
  calls = [];
  insideWorkTree = false;
  logged = [];
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const ports = () => {
  const real = nodePorts();
  return {
    ...real,
    proc: {
      ...real.proc,
      run: async (request: ProcessRequest) => {
        calls.push(request);
        const inside = insideWorkTree && request.args[0] === 'rev-parse';
        return { code: 0, stdout: inside ? 'true\n' : '', stderr: '', milliseconds: 0 };
      },
    },
  };
};

const runIn = async (folder: AbsolutePath, actions: Action[]): Promise<void> => {
  const log = (message: string): void => void logged.push(message);
  await apply(actions, { ports: ports(), cwd: folder, defaultBranch: 'trunk', interrupted: () => false, log });
};

const run = (actions: Action[]): Promise<void> => runIn(cwd, actions);

const NPM_INSTALL = ['install', '--save-dev', '--save-exact=false', '--save-prefix=~'];

const VITE_RANGE_SPEC = 'vite@^6.4.0 || ^7.0.0 || ^8.0.0';

const installs = (...dev: string[]): Action[] => [{ kind: 'installDeps', dev }];

const npmCalls = (): string[][] => calls.filter((call) => call.command === 'npm').map(({ args }) => [...args]);

const lockAt = (versions: Readonly<Record<string, string>>): void => {
  const packages = Object.fromEntries(
    Object.entries(versions).map(([path, version]) => [path, { version, dev: true }]),
  );
  const lock = { name: 'adopter', lockfileVersion: 3, packages: { '': { name: 'adopter' }, ...packages } };
  writeFileSync(abs('package-lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
};

const lockWith = (versions: Readonly<Record<string, string>>): void =>
  lockAt(Object.fromEntries(Object.entries(versions).map(([name, version]) => [`node_modules/${name}`, version])));

const COVERAGE_RANGE_SPEC = '@vitest/coverage-v8@>=5.1.2 <5.2.0';

const VITEST_RANGE_SPEC = 'vitest@>=5.1.2 <5.2.0';

function workspace(patterns: readonly string[] | { packages: readonly string[] }, memberPath: string): AbsolutePath {
  writeFileSync(abs('package.json'), `${JSON.stringify({ name: 'root', private: true, workspaces: patterns })}\n`);
  mkdirSync(abs(memberPath), { recursive: true });
  writeFileSync(abs(`${memberPath}/package.json`), `${JSON.stringify({ name: 'member', version: '1.0.0' })}\n`);
  return abs(memberPath) as AbsolutePath;
}

const declaring = (field: string, versions: Readonly<Record<string, string>>): void => {
  const document = { name: 'adopter', version: '1.0.0', [field]: versions };
  writeFileSync(abs('package.json'), `${JSON.stringify(document, null, 2)}\n`);
};

const gitInits = (): ProcessRequest[] => calls.filter((call) => call.command === 'git' && call.args[0] === 'init');

const abs = (relative: string): string => join(cwd, relative);

describe('success cases', () => {
  describe('apply — symlink', () => {
    const linkAction: Action = {
      kind: 'symlink',
      path: '.claude/rules/GEN-001.md',
      target: '../../.archgate/adrs/GEN-001.md',
    };

    const seedCanonical = (): void => {
      mkdirSync(abs('.archgate/adrs'), { recursive: true });
      writeFileSync(abs('.archgate/adrs/GEN-001.md'), '# canonical');
    };

    it('creates a REAL relative symlink, not a copied file', async () => {
      // ARRANGE
      seedCanonical();
      // ACT
      await run([linkAction]);
      // ASSERT
      const link = abs('.claude/rules/GEN-001.md');
      expect(lstatSync(link).isSymbolicLink()).toBe(true);
      expect(readlinkSync(link)).toBe('../../.archgate/adrs/GEN-001.md');
      expect(readFileSync(link, 'utf8')).toBe('# canonical');
    });

    it('keeps a regular file at the link path and stops, as adr sync does', async () => {
      // ARRANGE
      seedCanonical();
      mkdirSync(abs('.claude/rules'), { recursive: true });
      writeFileSync(abs('.claude/rules/GEN-001.md'), 'stale copied body');

      // ACT
      const attempt = run([linkAction]);

      // ASSERT
      await expect(attempt).rejects.toThrow(/GEN-001\.md is a file or folder, not a link/);
      expect(lstatSync(abs('.claude/rules/GEN-001.md')).isFile()).toBe(true);
    });
  });

  describe('apply — ensureGitRepo', () => {
    it('inits a git repo when the Target is not inside one (archgate needs a work tree)', async () => {
      // ARRANGE
      // ACT
      await run([]);
      // ASSERT
      const actual = gitInits();
      expect(actual).toHaveLength(1);
      expect(actual[0]?.cwd).toBe(cwd);
      expect(actual[0]?.args).toEqual(['init', '--quiet', '-b', 'trunk']);
    });
  });

  describe('apply — install against the lock', () => {
    it('installs a ranged spec at the version package-lock.json holds inside the range', async () => {
      // ARRANGE
      lockWith({ vite: '8.0.0' });
      const expected = [[...NPM_INSTALL, 'vite@8.0.0']];
      // ACT
      await run(installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('pins the range package-lock.json locks and leaves the range it lacks unchanged', async () => {
      // ARRANGE
      lockWith({ vitest: '5.1.2' });
      const expected = [[...NPM_INSTALL, VITE_RANGE_SPEC, 'vitest@5.1.2']];
      // ACT
      await run(installs(VITE_RANGE_SPEC, 'vitest@>=5.1.2 <5.2.0'));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('installs the range unchanged when the project has no package-lock.json', async () => {
      // ARRANGE
      const expected = [[...NPM_INSTALL, VITE_RANGE_SPEC]];
      // ACT
      await run(installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('still moves a tool spec past the version package-lock.json holds', async () => {
      // ARRANGE
      lockWith({ archgate: '0.61.0', fallow: '3.50.0' });
      const expected = [[...NPM_INSTALL, 'archgate@~0.62.0', 'fallow@3.51.0']];
      // ACT
      await run(installs('archgate@~0.62.0', 'fallow@3.51.0'));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('installs the planned typescript over a typescript package-lock.json holds only for another package', async () => {
      // ARRANGE
      lockWith({ typescript: '5.9.3' });
      const expected = [[...NPM_INSTALL, 'typescript@7']];
      // ACT
      await run(installs('typescript@7'));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('installs vite in a workspace member at the version the workspace root package-lock.json holds', async () => {
      // ARRANGE
      const member = workspace(['packages/*'], 'packages/a');
      lockWith({ vite: '8.0.0' });
      const expected = [[...NPM_INSTALL, 'vite@8.0.0']];
      // ACT
      await runIn(member, installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('reads the workspace root package-lock.json when workspaces is an object with a packages list', async () => {
      // ARRANGE
      const member = workspace({ packages: ['packages/*'] }, 'packages/a');
      lockWith({ vite: '8.0.0' });
      const expected = [[...NPM_INSTALL, 'vite@8.0.0']];
      // ACT
      await runIn(member, installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('reads the version nested under the workspace member before the hoisted one, as npm does', async () => {
      // ARRANGE
      const member = workspace(['packages/**'], 'packages/a');
      lockAt({ 'node_modules/vite': '7.0.0', 'packages/a/node_modules/vite': '8.0.0' });
      const expected = [[...NPM_INSTALL, 'vite@8.0.0']];
      // ACT
      await runIn(member, installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('installs @vitest/coverage-v8 at the vitest version package-lock.json holds, outside its own range', async () => {
      // ARRANGE
      lockWith({ vitest: '5.1.1' });
      declaring('devDependencies', { vitest: '5.1.1' });
      const expected = [[...NPM_INSTALL, '@vitest/coverage-v8@5.1.1', VITE_RANGE_SPEC]];
      // ACT
      await run(installs(VITEST_RANGE_SPEC, COVERAGE_RANGE_SPEC, VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('installs @vitest/coverage-v8 at the vitest version it pins inside the range', async () => {
      // ARRANGE
      lockWith({ vitest: '5.1.3', '@vitest/coverage-v8': '5.1.2' });
      const expected = [[...NPM_INSTALL, 'vitest@5.1.3', '@vitest/coverage-v8@5.1.3']];
      // ACT
      await run(installs(VITEST_RANGE_SPEC, COVERAGE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('installs the range over a vite outside it that package-lock.json holds only for another package', async () => {
      // ARRANGE
      lockWith({ vite: '5.4.0' });
      declaring('devDependencies', { vitest: '~5.1.2' });
      const expected = [[...NPM_INSTALL, VITE_RANGE_SPEC]];
      // ACT
      await run(installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('apply — symlink', () => {
    const linkAction: Action = {
      kind: 'symlink',
      path: '.claude/rules/GEN-001.md',
      target: '../../.archgate/adrs/GEN-001.md',
    };

    const seedCanonical = (): void => {
      mkdirSync(abs('.archgate/adrs'), { recursive: true });
      writeFileSync(abs('.archgate/adrs/GEN-001.md'), '# canonical');
    };

    it('fails loudly on a folder at the link path, never copying instead', async () => {
      // ARRANGE
      seedCanonical();
      mkdirSync(abs('.claude/rules/GEN-001.md'), { recursive: true });
      writeFileSync(abs('.claude/rules/GEN-001.md/inner.txt'), 'blocks the removal');
      // ACT
      const attempt = run([linkAction]);
      // ASSERT
      await expect(attempt).rejects.toThrow(/not a link/);
      expect(lstatSync(abs('.claude/rules/GEN-001.md')).isDirectory()).toBe(true);
    });

    it('aborts loudly when the link directory cannot be created, leaving no fallback file', async () => {
      // ARRANGE
      writeFileSync(abs('blocker'), 'i am a file');

      // ACT
      // ASSERT
      await expect(run([{ kind: 'symlink', path: 'blocker/GEN-001.md', target: '../x.md' }])).rejects.toThrow(
        /symlink .* failed/i,
      );

      expect(existsSync(abs('blocker/GEN-001.md'))).toBe(false);
      expect(readFileSync(abs('blocker'), 'utf8')).toBe('i am a file');
    });
  });

  describe('apply — install against the lock', () => {
    it('keeps a vite outside the range that package.json declares in dependencies, and logs no keep line', async () => {
      // ARRANGE
      lockWith({ vite: '5.4.0' });
      declaring('dependencies', { vite: '^5.4.0' });
      // ACT
      await run(installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual([]);
      expect(logged.filter((line) => line.startsWith('keep'))).toEqual([]);
    });

    it('installs no vite that package.json declares in dependencies inside the range, so npm never moves it', async () => {
      // ARRANGE
      lockWith({ vite: '8.0.0' });
      declaring('dependencies', { vite: '^8.0.0' });
      // ACT
      await run(installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual([]);
    });

    it('installs no vite that package.json declares but package-lock.json lacks', async () => {
      // ARRANGE
      declaring('peerDependencies', { vite: '^8.0.0' });
      // ACT
      await run(installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual([]);
    });

    it('installs the rest when one declared locked version is outside its range', async () => {
      // ARRANGE
      lockWith({ vite: '5.4.0', vitest: '5.1.2' });
      declaring('optionalDependencies', { vite: '^5.4.0' });
      const expected = [[...NPM_INSTALL, 'vitest@5.1.2', 'fallow@3.51.0']];
      // ACT
      await run(installs(VITE_RANGE_SPEC, 'vitest@>=5.1.2 <5.2.0', 'fallow@3.51.0'));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('apply — symlink', () => {
    const linkAction: Action = {
      kind: 'symlink',
      path: '.claude/rules/GEN-001.md',
      target: '../../.archgate/adrs/GEN-001.md',
    };

    const seedCanonical = (): void => {
      mkdirSync(abs('.archgate/adrs'), { recursive: true });
      writeFileSync(abs('.archgate/adrs/GEN-001.md'), '# canonical');
    };

    it('is idempotent — a re-run replaces the link without EEXIST', async () => {
      // ARRANGE
      seedCanonical();

      // ACT
      await run([linkAction]);
      // ASSERT
      await expect(run([linkAction])).resolves.toBeUndefined();

      expect(lstatSync(abs('.claude/rules/GEN-001.md')).isSymbolicLink()).toBe(true);
    });
  });

  describe('apply — ensureGitRepo', () => {
    it('skips git init when the Target is already inside a work tree', async () => {
      // ARRANGE
      insideWorkTree = true;

      // ACT
      await run([]);

      // ASSERT
      expect(gitInits()).toEqual([]);
    });
  });

  describe('apply — install against the lock', () => {
    it('reads an unparsable package-lock.json as no lock and installs the range', async () => {
      // ARRANGE
      writeFileSync(abs('package-lock.json'), '{ not json');
      const expected = [[...NPM_INSTALL, VITE_RANGE_SPEC]];
      // ACT
      await run(installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('reads an unparsable package.json as declaring nothing and installs the range', async () => {
      // ARRANGE
      lockWith({ vite: '5.4.0' });
      writeFileSync(abs('package.json'), '{ not json');
      const expected = [[...NPM_INSTALL, VITE_RANGE_SPEC]];
      // ACT
      await run(installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('passes a bare spec through even when package-lock.json holds it', async () => {
      // ARRANGE
      lockWith({ husky: '8.0.0' });
      const expected = [[...NPM_INSTALL, 'husky']];
      // ACT
      await run(installs('husky'));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('reads its own package-lock.json in a folder the root workspaces do not cover', async () => {
      // ARRANGE
      const outside = workspace(['packages/*'], 'tools/x');
      lockWith({ vite: '8.0.0' });
      const expected = [[...NPM_INSTALL, VITE_RANGE_SPEC]];
      // ACT
      await runIn(outside, installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('reads the workspace root package-lock.json over a stray one in the member', async () => {
      // ARRANGE
      const member = workspace(['./packages/*/'], 'packages/a');
      lockWith({ vite: '8.0.0' });
      writeFileSync(
        join(member, 'package-lock.json'),
        '{ "packages": { "node_modules/vite": { "version": "7.0.0" } } }',
      );
      const expected = [[...NPM_INSTALL, 'vite@8.0.0']];
      // ACT
      await runIn(member, installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('leaves out a member a negated workspaces pattern excludes', async () => {
      // ARRANGE
      const member = workspace(['packages/*', '!packages/a'], 'packages/a');
      lockWith({ vite: '8.0.0' });
      const expected = [[...NPM_INSTALL, VITE_RANGE_SPEC]];
      // ACT
      await runIn(member, installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('passes a spec already pinned to an exact version through unchanged', async () => {
      // ARRANGE
      lockWith({ vite: '7.0.0', vitest: '5.1.3' });
      const expected = [[...NPM_INSTALL, 'vite@8.0.0', '@vitest/coverage-v8@5.1.1']];
      // ACT
      await run(installs('vite@8.0.0', '@vitest/coverage-v8@5.1.1'));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('installs vitest and @vitest/coverage-v8 at the range over a vitest outside it locked only for another package', async () => {
      // ARRANGE
      lockWith({ vitest: '4.1.5', '@vitest/coverage-v8': '5.1.2' });
      const expected = [[...NPM_INSTALL, VITEST_RANGE_SPEC, COVERAGE_RANGE_SPEC]];
      // ACT
      await run(installs(VITEST_RANGE_SPEC, COVERAGE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual(expected);
    });

    it('reads a locked prerelease as outside the range and keeps it when package.json declares it', async () => {
      // ARRANGE
      lockWith({ vite: '8.1.0-beta.2' });
      declaring('peerDependencies', { vite: '8.1.0-beta.2' });
      // ACT
      await run(installs(VITE_RANGE_SPEC));
      // ASSERT
      expect(npmCalls()).toEqual([]);
    });
  });
});
