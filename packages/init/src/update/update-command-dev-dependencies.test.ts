import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  counter,
  cwd,
  makeTemplate,
  root,
  startEachTestFromCurrent,
  status,
} from './testing/case-repository.impure.ts';
import { npmInstalls } from './testing/foreign-installs.pure.ts';
import { handWritten } from './testing/hand-written.impure.ts';
import { commitAll, commitIfChanged, git, read, snapshot, write } from './testing/project-files.impure.ts';
import { digestOf, editPackage, rewriteManifest } from './testing/recorded-parts.impure.ts';
import { GRADER_FILE } from './testing/shipped-paths.pure.ts';
import { runUpdate } from './testing/update-run.impure.ts';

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

startEachTestFromCurrent();

describe('success cases', () => {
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
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).not.toMatch(promptfooConflict);
      expect(again.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
      expect(JSON.parse(read(cwd, 'package.json')).devDependencies.fallow).toBe('~3.51.0');
      expect(again.code).toBe('succeeded');
    });

    it('saves the shipped range at init when the user npm config saves exact versions', async () => {
      // ARRANGE
      const exact = { npmrc: { saveExact: true } };
      // ACT
      const made = await makeTemplate(join(root, `exact-${counter}`), 'made', exact);
      const check = await runUpdate(made, ['--check'], exact);
      // ASSERT
      expect(JSON.parse(read(made, 'package.json')).devDependencies.fallow).toBe('~3.51.0');
      expect(check.code).toBe('succeeded');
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
      expect(outcome.code).toBe('answeredNo');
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
      expect(again.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('kept removed json:package.json#/devDependencies/husky');
      expect(outcome.foreign).toEqual([]);
    });

    it('keeps the TypeScript init installed as shipped once node_modules holds it, so --check stays at 0', async () => {
      // ARRANGE
      write(cwd, 'node_modules/typescript/package.json', '{ "version": "7.0.2" }\n');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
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
});

describe('failure cases', () => {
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
      expect(outcome.code).toBe('environmentFailed');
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
      expect(outcome.code).toBe('answeredNo');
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
      expect(outcome.code).toBe('answeredNo');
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
      expect(outcome.code).toBe('answeredNo');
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
      expect(outcome.code).toBe('answeredNo');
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
      expect(outcome.code).toBe('answeredNo');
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
      expect(outcome.code).toBe('answeredNo');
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
      expect(outcome.code).toBe('answeredNo');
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
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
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
});

describe('edge cases', () => {
  describe('a dev dependency locked only for another package', () => {
    it('installs the vite range over a vite outside it that package.json does not declare, with no note', async () => {
      // ARRANGE
      forgetVite(cwd);
      viteLockedOnlyAsPeer(cwd, '5.4.0');
      const expected = [[...NPM_INSTALL, 'vite@^6.4.0 || ^7.0.0 || ^8.0.0']];
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(npmInstalls(outcome)).toEqual(expected);
      expect(outcome.out).not.toContain('keep   vite');
    });
  });
});
