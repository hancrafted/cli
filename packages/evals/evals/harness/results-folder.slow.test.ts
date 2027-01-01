import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterAll, describe, expect, it } from 'vitest';

import { runIdFrom } from './results-folder.pure.ts';
import { resultsFolder } from './results-folder.ts';
import type { Span } from './run-rows.types.ts';
import { hostPorts } from './testing/host-ports.ts';

const scratch = mkdtempSync(path.join(tmpdir(), 'results-folder-test-')) as AbsolutePath;
const { fs } = hostPorts({});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const span: Span = {
  traceId: 'a'.repeat(32),
  spanId: 'b'.repeat(16),
  name: 'claude_code.interaction',
  startTime: 1796859438737.5,
  attributes: { 'eval.run_id': 'a1b2c3d4' },
};

const FIRST_ID = 'a1b2c3d4';
const SECOND_ID = '0f0f0f0f';
const NEW_ID = 'ab12cd34';
const FIRST = `2026-12-09T23-37-15Z-${FIRST_ID}`;
const SECOND = `2026-12-10T08-00-00Z-${SECOND_ID}`;
const NEWEST = '2026-12-11T08-00-00Z-ffffffff';

function skillWith(folders: readonly string[], finished: readonly string[] = folders): AbsolutePath {
  const skillFolder = mkdtempSync(path.join(scratch, 'skill-')) as AbsolutePath;
  for (const folder of folders) {
    mkdirSync(path.join(skillFolder, 'results', folder), { recursive: true });
    if (finished.includes(folder)) writeFileSync(path.join(skillFolder, 'results', folder, 'promptfoo.json'), '{}');
  }
  return skillFolder;
}

describe('success cases', () => {
  it('creates the run folder as <timestamp>-<run id> under results/ and names its three files', () => {
    // ARRANGE
    const skillFolder = mkdtempSync(path.join(scratch, 'skill-')) as AbsolutePath;
    const date = new Date('2026-12-09T10:11:12.345Z');
    const folder = path.join(skillFolder, 'results', `2026-12-09T10-11-12Z-${NEW_ID}`);

    // ACT
    const run = resultsFolder(fs, skillFolder).createRun(date, NEW_ID);

    // ASSERT
    expect(run).toMatchObject({
      runId: NEW_ID,
      path: folder,
      promptfoo: path.join(folder, 'promptfoo.json'),
      report: path.join(folder, 'report.md'),
      traces: path.join(folder, 'traces.json'),
    });
    expect(existsSync(folder)).toBe(true);
  });

  it('writes the spans as traces.json in the run folder and reads them back', () => {
    // ARRANGE
    const skillFolder = skillWith([FIRST, SECOND]);
    const run = resultsFolder(fs, skillFolder).run(FIRST_ID);

    // ACT
    run.writeTraces([span]);
    const spans = run.readTraces();

    // ASSERT
    expect(spans).toEqual([span]);
    const saved = JSON.parse(readFileSync(path.join(skillFolder, 'results', FIRST, 'traces.json'), 'utf8'));
    expect(saved).toEqual({ runId: FIRST_ID, spans: [span] });
  });

  it('names the latest run as the newest folder by timestamp', () => {
    // ARRANGE
    const skillFolder = skillWith([FIRST, SECOND, '2026-12-08T09-00-00Z-11111111']);

    // ACT
    const latest = resultsFolder(fs, skillFolder).latestRun();

    // ASSERT
    expect(latest.runId).toBe(SECOND_ID);
    expect(latest.name).toBe(SECOND);
  });

  it('skips a newer folder that holds no promptfoo.json when naming the latest run', () => {
    // ARRANGE
    const skillFolder = skillWith([FIRST, SECOND, NEWEST], [FIRST, SECOND]);

    // ACT
    const latest = resultsFolder(fs, skillFolder).latestRun();

    // ASSERT
    expect(latest.runId).toBe(SECOND_ID);
  });

  it('finds a run by id even when it holds no promptfoo.json', () => {
    // ARRANGE
    const skillFolder = skillWith([FIRST, NEWEST], [FIRST]);

    // ACT
    const run = resultsFolder(fs, skillFolder).run('ffffffff');

    // ASSERT
    expect(run.name).toBe(NEWEST);
  });
});

describe('failure cases', () => {
  it('refuses a run id that has no results folder, naming the run', () => {
    // ARRANGE
    const folder = resultsFolder(fs, skillWith([FIRST]));

    // ACT
    const find = () => folder.run('deadbeef');

    // ASSERT
    expect(find).toThrow(/no results folder for run deadbeef/);
  });

  it('refuses to read the traces of a run that stored none, naming the run and the file', () => {
    // ARRANGE
    const run = resultsFolder(fs, skillWith([FIRST])).latestRun();

    // ACT
    const read = () => run.readTraces();

    // ASSERT
    expect(read).toThrow(/run a1b2c3d4 has no traces\.json.*tracing/);
  });

  it('refuses a traces.json that is not a span list', () => {
    // ARRANGE
    const skillFolder = skillWith([FIRST]);
    writeFileSync(path.join(skillFolder, 'results', FIRST, 'traces.json'), '{"spans":"no"}');
    const run = resultsFolder(fs, skillFolder).latestRun();

    // ACT
    const read = () => run.readTraces();

    // ASSERT
    expect(read).toThrow(/spans/);
  });

  it('finds no latest run in a missing results folder, an empty one, or one with no finished run', () => {
    // ARRANGE
    const missing = resultsFolder(fs, path.join(scratch, 'nowhere') as AbsolutePath);
    const empty = resultsFolder(fs, skillWith([]));
    const unfinished = resultsFolder(fs, skillWith([FIRST], []));

    // ACT
    const attempts = [missing, empty, unfinished].map((folder) => () => folder.latestRun());

    // ASSERT
    for (const attempt of attempts) expect(attempt).toThrow(/no runs in .*results.*promptfoo\.json/);
  });
});

describe('edge cases', () => {
  it('keeps a run with no spans as an empty traces.json', () => {
    // ARRANGE
    const run = resultsFolder(fs, skillWith([FIRST])).latestRun();

    // ACT
    run.writeTraces([]);

    // ASSERT
    expect(run.readTraces()).toEqual([]);
  });

  it.each([
    ['a1b2c3d4', 'a1b2c3d4'],
    [FIRST, 'a1b2c3d4'],
    ['../../etc', undefined],
    ['A1B2C3D4', undefined],
    ['a1b2c3', undefined],
  ])('takes %s as run id %s', (reference, expected) => {
    // ARRANGE
    const input = reference;

    // ACT
    const runId = runIdFrom(input);

    // ASSERT
    expect(runId).toBe(expected);
  });
});
