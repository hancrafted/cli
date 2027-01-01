import { describe, expect, it } from 'vitest';
import { temporaryFolder, writeFiles } from './hancrafted.ts';
import { treeOf } from './layers.ts';
import { observeRunRecords, observeSafetyLayers } from './run-records.ts';

const START = '2026-01-01T08:00:00.000Z';
const NEXT_DAY = '2026-01-02T08:00:00.000Z';

function projectWith(records: readonly object[], folder = '.hancrafted/runs'): string {
  const project = temporaryFolder();
  const files = records.map((record, index) => [`${folder}/${index}.json`, JSON.stringify(record)]);
  writeFiles(project, Object.fromEntries(files));
  return project;
}

const linesOf = (project: string): string[] =>
  (observeRunRecords(project)['observed/run-records.txt'] ?? '').trim().split('\n');

describe('success cases', () => {
  it('shows the exact step names without prescribing their order', () => {
    // ARRANGE
    const project = projectWith([{ command: 'verify', outcome: 'succeeded', steps: ['spelling', 'notes'] }]);

    // ACT
    const lines = linesOf(project);

    // ASSERT
    expect(lines).toEqual(['command: verify, outcome: succeeded, steps: ["notes","spelling"]']);
  });

  it('shows the fields of each record, the oldest first', () => {
    // ARRANGE
    const tokens = { 'model-2': 'not available', 'model-1': { output: 1, input: 2 } };
    const project = projectWith([
      {
        version: '0.0.1',
        startedAt: NEXT_DAY,
        command: 'evals',
        outcome: 'succeeded',
        durationMilliseconds: 7,
        tokens,
      },
      { version: '0.0.1', startedAt: START, command: 'verify' },
    ]);

    // ACT
    const lines = linesOf(project);

    // ASSERT
    expect(lines).toEqual([
      `version: 0.0.1, startedAt: ${START}, command: verify`,
      `version: 0.0.1, startedAt: ${NEXT_DAY}, command: evals, outcome: succeeded, durationMilliseconds: a number, tokens: {"model-1":{"input":2,"output":1},"model-2":"not available"}`,
    ]);
  });

  it('shows the safety layers that were off', () => {
    // ARRANGE
    const project = projectWith([{ command: 'evals', outcome: 'succeeded', safetyLayersOff: ['b', 'a'] }]);

    // ACT
    const tree = observeSafetyLayers(project);

    // ASSERT
    expect(tree).toEqual({
      'observed/run-records.txt': 'command: evals, outcome: succeeded, safetyLayersOff: ["a","b"]\n',
    });
  });
});

describe('failure cases', () => {
  it('shows a duration that is no number', () => {
    // ARRANGE
    const project = projectWith([{ command: 'verify', durationMilliseconds: '7 s' }]);

    // ACT
    const lines = linesOf(project);

    // ASSERT
    expect(lines).toEqual(['command: verify, durationMilliseconds: no number: 7 s']);
  });

  it('names each field that no record has', () => {
    // ARRANGE
    const project = projectWith([{ command: 'verify', steps: ['lint'], safetyLayersOff: [], user: 'Kim', args: [] }]);

    // ACT
    const lines = linesOf(project);

    // ASSERT
    expect(lines).toEqual(['command: verify, other fields: args,user']);
  });

  it('distinguishes the folder of the record from that of its ignore file', () => {
    // ARRANGE
    const project = projectWith([{ command: 'adr sync' }], 'logs/.hancrafted/runs');
    writeFiles(project, { '.hancrafted/runs/.gitignore': '*\n' });

    // ACT
    const lines = linesOf(project);

    // ASSERT
    expect(lines).toEqual(['.hancrafted/runs/.gitignore: *', 'logs/.hancrafted/runs: command: adr sync']);
  });

  it('says whether a record holds a word that must stay out', () => {
    // ARRANGE
    const project = temporaryFolder();
    writeFiles(project, {
      '.hancrafted/runs/1.json': '{"reply":"hello \\u004bim"}',
      'words-to-look-for.txt': 'hello Kim\nhello Lee\n',
    });

    // ACT
    const tree = observeRunRecords(project);

    // ASSERT
    expect(tree['observed/words-in-the-run-records.txt']).toBe('hello Kim: yes\nhello Lee: no\n');
  });
});

describe('edge cases', () => {
  it('leaves the folders of run records out of the files of a project', () => {
    // ARRANGE
    const project = projectWith([{ command: 'verify' }], 'app/.hancrafted/runs');
    writeFiles(project, {
      '.hancrafted/runs/0.json': '{}',
      '.hancrafted/manifest.json': '{}',
      'my.hancrafted/runs/a': 'a',
    });

    // ACT
    const tree = treeOf(project);

    // ASSERT
    expect(Object.keys(tree).toSorted()).toEqual(['.hancrafted/manifest.json', 'my.hancrafted/runs/a']);
  });

  it('shows a file that stands where the folder of the records belongs', () => {
    // ARRANGE
    const project = temporaryFolder();
    writeFiles(project, { '.hancrafted/runs': 'a file' });

    // ACT
    const trees = [treeOf(project), observeRunRecords(project)];

    // ASSERT
    expect(trees).toEqual([{ '.hancrafted/runs': 'a file' }, {}]);
  });

  it('shows only the number, the oldest and the newest of many records', () => {
    // ARRANGE
    const days = Array.from({ length: 21 }, (_, index) => String(index + 1).padStart(2, '0'));
    const project = projectWith(days.map((day) => ({ startedAt: `2026-01-${day}T08:00:00Z` })));

    // ACT
    const lines = linesOf(project);

    // ASSERT
    expect(lines).toEqual([
      '21 records, here the oldest and the newest:',
      'startedAt: 2026-01-01T08:00:00Z',
      'startedAt: 2026-01-21T08:00:00Z',
    ]);
  });
});
