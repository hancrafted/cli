import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CONFIG, writtenIn } from '../config/project-setup.testing.ts';
import { relPath } from '../update/locator.pure.ts';
import { cwd, startEachTestFromCurrent, useCopyOf } from '../update/testing/case-repository.impure.ts';
import { commitAll, read, write } from '../update/testing/project-files.impure.ts';
import { recordAs } from '../update/testing/recorded-parts.impure.ts';
import { GRADER_FILE } from '../update/testing/shipped-paths.pure.ts';
import { drive, NEXT, runUpdate } from '../update/testing/update-run.impure.ts';

startEachTestFromCurrent('olderBoth');

const RETIRED = 'legacy/old.txt';

function makeOlderWithoutConfig(): void {
  useCopyOf('olderBoth');
  write(cwd, RETIRED, 'retired file\n');
  recordAs(cwd, { kind: 'file', path: relPath(RETIRED) }, 'retired file\n');
  rmSync(join(cwd, CONFIG));
  commitAll(cwd);
}

const initYes = () => drive({ command: 'init', cwd, argv: ['--yes'] }, { version: NEXT });

describe('success cases', () => {
  it('writes the config and brings the files of the older release up, in a project that was set up before', async () => {
    // ARRANGE
    makeOlderWithoutConfig();
    const older = read(cwd, GRADER_FILE);
    // ACT
    const outcome = await initYes();
    // ASSERT
    expect(outcome.err).toBe('');
    expect(outcome.code).toBe('succeeded');
    expect(writtenIn(read(cwd, CONFIG)).hancraftedVersion).toBe(NEXT);
    expect(read(cwd, GRADER_FILE)).not.toBe(older);
  });

  it('leaves the next update what the older release wrote and this one does not', async () => {
    // ARRANGE
    makeOlderWithoutConfig();
    await initYes();
    commitAll(cwd);
    // ACT
    const outcome = await runUpdate(cwd, [], { version: NEXT });
    // ASSERT
    expect(outcome.code).toBe('succeeded');
    expect(outcome.out).toContain(`delete file:${RETIRED}`);
  });
});

describe('failure cases', () => {
  it('refuses to replace a file of the older release that the user edited', async () => {
    // ARRANGE
    makeOlderWithoutConfig();
    const edited = `${read(cwd, GRADER_FILE)}// mine\n`;
    write(cwd, GRADER_FILE, edited);
    commitAll(cwd);
    // ACT
    const outcome = await initYes();
    // ASSERT
    expect(outcome.code).toBe('answeredNo');
    expect(outcome.err).toContain(`file:${GRADER_FILE}`);
    expect(read(cwd, GRADER_FILE)).toBe(edited);
  });

  it('stops when a newer hancrafted wrote the project', async () => {
    // ARRANGE
    makeOlderWithoutConfig();
    const manifest = '.hancrafted/manifest.json';
    write(cwd, manifest, read(cwd, manifest).replace(/"writer": "[^"]+"/, '"writer": "99.0.0"'));
    commitAll(cwd);
    // ACT
    const outcome = await initYes();
    // ASSERT
    expect(outcome.code).toBe('invalidCall');
    expect(outcome.err).toContain('last updated by hancrafted 99.0.0');
  });
});

describe('edge cases', () => {
  it('leaves a JSON file as it is when this release writes no value into it any more', async () => {
    // ARRANGE
    makeOlderWithoutConfig();
    const settings = '{ "pinned": "1.0.0", "mine": true }\n';
    write(cwd, 'old-settings.json', settings);
    recordAs(cwd, { kind: 'json', path: relPath('old-settings.json'), pointer: '/pinned' }, '"1.0.0"');
    commitAll(cwd);
    await initYes();
    commitAll(cwd);
    // ACT
    const outcome = await runUpdate(cwd, [], { version: NEXT });
    // ASSERT
    expect(outcome.code).toBe('succeeded');
    expect(read(cwd, 'old-settings.json')).toBe(settings);
  });

  it('reads a manifest it cannot use as no manifest', async () => {
    // ARRANGE
    useCopyOf('current');
    rmSync(join(cwd, CONFIG));
    write(cwd, '.hancrafted/manifest.json', '{ "schema": 1 }\n');
    commitAll(cwd);
    // ACT
    const outcome = await initYes();
    // ASSERT
    expect(outcome.code).toBe('succeeded');
    expect(read(cwd, '.hancrafted/manifest.json')).toContain(`"file:${CONFIG}"`);
  });
});
