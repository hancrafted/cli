import { spawnSync } from 'node:child_process';
import { chmodSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sourceTreeRoot } from '@hancrafted/host';
import { partKey, relPath } from './locator.pure.ts';
import { parseManifest, serializeManifest } from './manifest.pure.ts';
import type { Locator } from './part.types.ts';
import type { InterruptSignal } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import {
  counter,
  current,
  cwd,
  makeTemplate,
  root,
  startEachTestFromCurrent,
  status,
  useCopyOf,
} from './testing/case-repository.impure.ts';
import { cleanEnvironment, commitAll, read, snapshot, write } from './testing/project-files.impure.ts';
import { recordAs } from './testing/recorded-parts.impure.ts';
import {
  GRADER_FILE,
  GRADER_REPLACE,
  OLDER_SEED_LINE,
  OXLINT,
  SEED_FILE,
  SEED_OFFER,
} from './testing/shipped-paths.pure.ts';
import { NEXT, runUpdate, VERSION } from './testing/update-run.impure.ts';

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
const io = { out: () => undefined, err: (text) => process.stderr.write(text), readStdin: async () => '' };
process.stdout.write(await createUpdateCommand(ports, { version: '${NEXT}' }).run(['--force'], io, process.cwd()));
`;

function updateSignalledAtFirstWrite(cwd: string, signal: InterruptSignal): { code: string; err: string } {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', SELF_SIGNALLING_UPDATE, signal], {
    cwd,
    encoding: 'utf8',
    env: cleanEnvironment(),
  });
  return { code: result.stdout, err: result.stderr };
}

const VERIFY_SCRIPT = relPath('package.json');

const VERSION_REPLACE = 'replace json:harness.config.json#/hancraftedVersion';

const OLDER_GRADER_LINE = '-export const older = 1;';

startEachTestFromCurrent('olderBoth', 'withoutGrader');

describe('success cases', () => {
  describe('a repo made by this binary', () => {
    it('writes nothing and runs no effect on a second run', async () => {
      // ARRANGE
      const inSync = /already at 9\.9\.9/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
      expect(outcome.writes).toEqual([]);
    });

    it('reads a CRLF checkout of a tool file as the same text, not an edit', async () => {
      // ARRANGE
      write(cwd, OXLINT, read(cwd, OXLINT).replaceAll('\n', '\r\n'));
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('a repo made by an older binary', () => {
    const makeOlder = (): void => {
      useCopyOf('olderBoth');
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
      expect(outcome.code).toBe('succeeded');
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
      expect(first.code).toBe('succeeded');
      expect(snapshot(cwd)).toEqual(snapshot(fresh));
      expect(readdirSync(cwd)).not.toContain('legacy');
      expect(second.code).toBe('succeeded');
      expect(second.writes).toEqual([]);
    });

    it('exits 1 from --check on a clean tree with drift and writes nothing', async () => {
      // ARRANGE
      makeOlder();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--check'], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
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
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain(GRADER_REPLACE);
      expect(outcome.writes).toEqual([]);
      expect(snapshot(cwd)).toEqual(before);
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
      expect(keeping.code).toBe('succeeded');
      expect(later.code).toBe('succeeded');
      expect(later.out).toContain(keptLine);
      expect(later.writes).toEqual([]);
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
      expect(forced.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(kept);
      expect(read(cwd, '.gitignore').split('\n')).not.toContain(IGNORED);
    });

    it('adds back a removed line under --force=.gitignore', async () => {
      // ARRANGE
      dropLine(IGNORED);
      // ACT
      const outcome = await runUpdate(cwd, ['--force=.gitignore']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('succeeded');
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
      expect(refused.code).toBe('answeredNo');
      expect(forced.code).toBe('succeeded');
      expect(snapshot(cwd)[link]).toBe(target);
    });
  });
});

describe('failure cases', () => {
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
      expect(first.code).toBe('answeredNo');
      expect(first.out).toContain(conflict);
      expect(first.out).toContain('+++');
      expect(snapshot(cwd)).toEqual(before);
      expect(second.code).toBe('answeredNo');
      expect(second.out).toBe(first.out);
      expect(first.writes).toEqual([]);
    });

    it('applies none of the safe changes beside the conflict', async () => {
      // ARRANGE
      useCopyOf('olderBoth');
      write(cwd, OXLINT, '{}\n');
      commitAll(cwd);
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.out).toContain(GRADER_REPLACE);
      expect(outcome.code).toBe('answeredNo');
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
      expect(outcome.code).toBe('answeredNo');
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
      expect(outcome.code).toBe('succeeded');
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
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
      expect(refused.code).toBe('answeredNo');
      expect(refused.out).toContain(conflict);
      expect(forced.code).toBe('succeeded');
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
      expect(refused.code).toBe('answeredNo');
      expect(refused.out).toContain(conflict);
      expect(forced.code).toBe('succeeded');
      expect(snapshot(cwd)['legacy/old.txt']).toBeUndefined();
    });
  });

  describe('a dirty tree', () => {
    it('refuses to write and changes nothing', async () => {
      // ARRANGE
      useCopyOf('olderBoth');
      write(cwd, 'scratch.txt', 'uncommitted\n');
      const before = snapshot(cwd);
      const message = /uncommitted changes/;
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.err).toMatch(message);
      expect(snapshot(cwd)).toEqual(before);
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('a stopped run', () => {
    it('is put back by an interrupt after the file writes, and the rerun converges', async () => {
      // ARRANGE
      useCopyOf('olderBoth');
      const before = snapshot(cwd);
      const stopOnFirstWrite = (_path: string, fire: (signal: 'SIGINT') => void): void => fire('SIGINT');
      // ACT
      const stopped = await runUpdate(cwd, ['--force'], { version: NEXT, onWrite: stopOnFirstWrite });
      const restored = snapshot(cwd);
      const rerun = await runUpdate(cwd, ['--force'], { version: NEXT });
      commitAll(cwd);
      const again = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(stopped.code).toBe('interrupted');
      expect(restored).toEqual(before);
      expect(status()).toBe('');
      expect(rerun.code).toBe('succeeded');
      expect(again.writes).toEqual([]);
    });

    it.each([
      ['SIGINT', 'interrupted'],
      ['SIGTERM', 'terminated'],
    ] as const)('is put back by a real %s that lands during the writes, and ends as %s', (signal, ending) => {
      // ARRANGE
      useCopyOf('olderBoth');
      const before = snapshot(cwd);
      const message = `update: stopped by ${signal}. The project is back as it was before update.`;
      // ACT
      const outcome = updateSignalledAtFirstWrite(cwd, signal);
      // ASSERT
      expect(outcome.err).toContain(message);
      expect(outcome.code).toBe(ending);
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });

    it('writes the manifest last, so a run killed before it reads its files as in sync next time', async () => {
      // ARRANGE
      useCopyOf('olderBoth');
      const manifest = join(cwd, '.hancrafted/manifest.json');
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.writes.length).toBeGreaterThan(1);
      expect(outcome.writes.at(-1)).toBe(manifest);
      expect(outcome.writes.filter((path) => path === manifest)).toHaveLength(1);
    });

    it('is put back when the manifest cannot be written, with exit 3', async () => {
      // ARRANGE
      useCopyOf('olderBoth');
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
      expect(outcome.code).toBe('environmentFailed');
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });
  });

  describe('a signal that lands with a write failure', () => {
    it('stays a stop with the write cause named, and puts the project back', async () => {
      // ARRANGE
      useCopyOf('olderBoth');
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
      expect(outcome.code).toBe('interrupted');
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
      useCopyOf('olderBoth');
      const before = snapshot(cwd);
      const folder = join(cwd, '.hancrafted');
      chmodSync(folder, 0o555);
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT }).finally(() => chmodSync(folder, 0o755));
      // ASSERT
      expect(outcome.code).toBe('environmentFailed');
      expect(outcome.err).toContain('The project is back as it was before update.');
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });

    it('writes back no file whose bytes the run never changed', async () => {
      // ARRANGE
      useCopyOf('olderBoth');
      const manifest = join(cwd, '.hancrafted/manifest.json');
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT, failWrite: refuseManifestOnce() });
      // ASSERT
      expect(outcome.code).toBe('environmentFailed');
      expect(outcome.writes).not.toContain(manifest);
      expect(status()).toBe('');
    });

    it('goes on past a file it cannot write back, and git puts that file back', async () => {
      // ARRANGE
      useCopyOf('olderBoth');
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
      expect(outcome.code).toBe('environmentFailed');
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });

    it('names each path it could not put back', async () => {
      // ARRANGE
      useCopyOf('withoutGrader');
      const stuck = (path: string): boolean => path.endsWith('/graders') || path.endsWith(`/${GRADER_FILE}`);
      // ACT
      const outcome = await runUpdate(cwd, [], { failWrite: refuseManifestOnce(), failRemove: stuck });
      // ASSERT
      expect(outcome.code).toBe('environmentFailed');
      expect(outcome.err).toContain('Putting the project back failed too');
      expect(outcome.err).toContain(GRADER_FILE);
    });
  });
});

describe('edge cases', () => {
  describe('the command line', () => {
    it('exits 2 when --keep names a path that is not a tool part', async () => {
      // ARRANGE
      const path = 'no/such/file.txt';
      // ACT
      const outcome = await runUpdate(cwd, [`--keep=${path}`]);
      // ASSERT
      expect(outcome.code).toBe('invalidCall');
      expect(outcome.err).toContain(path);
    });
  });
});
