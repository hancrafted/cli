import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CONFIG, writtenIn } from '../config/project-setup.testing.ts';
import { relPath } from '../update/locator.pure.ts';
import { cwd, startEachTestFromCurrent, useCopyOf } from '../update/testing/case-repository.impure.ts';
import { commitAll, read, snapshot, write } from '../update/testing/project-files.impure.ts';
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

const MANIFEST = '.hancrafted/manifest.json';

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
    write(cwd, MANIFEST, read(cwd, MANIFEST).replace(/"writer": "[^"]+"/, '"writer": "99.0.0"'));
    commitAll(cwd);
    // ACT
    const outcome = await initYes();
    // ASSERT
    expect(outcome.code).toBe('invalidCall');
    expect(outcome.err).toContain('last updated by hancrafted 99.0.0');
  });

  it.each([
    ['an unknown schema', '{ "schema": 99, "writer": "0.0.1", "parts": {} }\n', 'schema is not 1'],
    ['no schema', '{ "parts": {} }\n', 'schema is not 1'],
    ['a merge conflict in it', '<<<<<<< HEAD\n{ "schema": 1 }\n', 'not valid JSON'],
    ['a part of no known kind', '{ "schema": 1, "writer": "0.0.1", "parts": { "a": 1 } }\n', 'not a part key'],
  ])('refuses a manifest with %s, writes nothing and names the way out', async (_name, manifest, problem) => {
    // ARRANGE
    makeOlderWithoutConfig();
    write(cwd, MANIFEST, manifest);
    commitAll(cwd);
    const before = snapshot(cwd);
    // ACT
    const outcome = await initYes();
    // ASSERT
    expect(outcome.code).toBe('invalidCall');
    expect(outcome.err).toMatch(/^init: manifest: /);
    expect(outcome.err).toContain(problem);
    expect(outcome.err.match(/set aside only \.hancrafted\/manifest\.json/g)).toHaveLength(1);
    expect(snapshot(cwd)).toEqual(before);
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

  it('sets a project up whose manifest records no part', async () => {
    // ARRANGE
    useCopyOf('current');
    rmSync(join(cwd, CONFIG));
    write(cwd, MANIFEST, '{ "schema": 1 }\n');
    commitAll(cwd);
    // ACT
    const outcome = await initYes();
    // ASSERT
    expect(outcome.code).toBe('succeeded');
    expect(read(cwd, MANIFEST)).toContain(`"file:${CONFIG}"`);
  });
});
