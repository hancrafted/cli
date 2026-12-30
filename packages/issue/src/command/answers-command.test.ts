import type { AbsolutePath, AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { projectTickets } from '../fixtures/project-fixtures.pure.ts';
import { byTheRules, inProject, PROJECT, ticketIn } from './testing/project-world.impure.ts';

const SCORE = ['score', 'labels', '--set', 'labels', '--model', 'm'];

const SCORES = '/data/issue/local--shop/scores' as AbsolutePath;

const by = (priority: string, team: string) => ({ by: 'the head baker', expected: { priority, team } });

const ANSWERS = {
  'REQ-1': by('P3', 'vans'),
  'REQ-2': by('P2', 'vans'),
  'REQ-3': by('P1', 'bakehouse'),
};

const answersWorld = (changes: object = {}, tickets: unknown = projectTickets()) => ({
  argv: SCORE,
  files: {
    [`${PROJECT}/labels/answers.json`]: JSON.stringify({
      neverMiss: { priority: ['P1'] },
      answers: ANSWERS,
      ...changes,
    }),
    [`${PROJECT}/labels/tickets.json`]: JSON.stringify(tickets),
  },
});

const failingFor = (title: string) => (task: AgentTask) =>
  ticketIn(task).title === title ? { exitCode: 1 } : byTheRules(task);

const linesOf = (text: string): readonly string[] => text.split('\n');

describe('success cases', () => {
  it('meets the bar when each urgent ticket is caught, and says what the keyword rule caught', async () => {
    // ARRANGE
    const world = answersWorld({ keywords: { priority: { P1: ['crooked'], P3: ['sign', 'oven', 'crate'] } } });
    // ACT
    const actual = await inProject(world);
    // ASSERT
    expect([actual.code, linesOf(actual.out)]).toEqual([
      0,
      expect.arrayContaining([
        '| priority (P1) | agent | 1 of 1 | 0 | 0 | yes |',
        '| priority (P1) | keyword rule | 0 of 1 | 1 | 1 | no |',
        '- REQ-1 priority: false alarm, expected P3, named P1. Keyword rule.',
      ]),
    ]);
  });

  it('shows the score of each field out of all cases, without a bar when the set names none', async () => {
    // ARRANGE
    const expected = '| team | agent | 3 of 3 | 3 of 3 | no bar | - |';
    // ACT
    const actual = await inProject(answersWorld());
    // ASSERT
    expect(linesOf(actual.out)).toContain(expected);
  });

  it('stores the result below the folder of the project, with no tracker', async () => {
    // ARRANGE
    const world = answersWorld();
    // ACT
    const actual = await inProject(world);
    // ASSERT
    expect(actual.ports.fs.list(SCORES)?.map((entry) => entry.name.split('.').at(-1))).toEqual(['json', 'md']);
  });

  it('takes the tickets from the file of the project that the answers name', async () => {
    // ARRANGE
    const world = answersWorld({ tickets: '../tickets.json' }, []);
    // ACT
    const actual = await inProject(world);
    // ASSERT
    expect([actual.code, actual.tasks.length]).toEqual([0, 3]);
  });
});

describe('failure cases', () => {
  it('lists an urgent ticket that was named less urgent, with reason and quote, and exits 1', async () => {
    // ARRANGE
    const answers = { ...ANSWERS, 'REQ-2': by('P1', 'vans') };
    const expected = '- REQ-2 priority: missed, expected P1, named P2. Reason: it is P2; quote: "Report REQ-2"';
    // ACT
    const actual = await inProject(answersWorld({ answers }));
    // ASSERT
    expect([actual.code, linesOf(actual.out)]).toEqual([1, expect.arrayContaining([expected])]);
  });

  it('counts an urgent ticket whose run failed as missed', async () => {
    // ARRANGE
    const expected = '- REQ-3 priority: missed, expected P1, not triaged: run the agent: the agent ended with code 1';
    // ACT
    const actual = await inProject({ ...answersWorld(), answer: failingFor('Report REQ-3') });
    // ASSERT
    expect([actual.code, linesOf(actual.out)]).toEqual([1, expect.arrayContaining([expected])]);
  });

  it('does not meet the bar with a set that holds no urgent ticket', async () => {
    // ARRANGE
    const answers = { 'REQ-1': by('P3', 'vans') };
    const expected = '| priority (P1) | agent | 0 of 0 | 0 | 0 | nothing to catch |';
    // ACT
    const actual = await inProject(answersWorld({ answers }));
    // ASSERT
    expect([actual.code, linesOf(actual.out)]).toEqual([1, expect.arrayContaining([expected])]);
  });

  it.each([
    ['the folder is in the commit', { tracked: ['labels/answers.json'] }],
    ['any file of the folder is in the commit', { tracked: ['labels/notes.txt'] }],
  ])('starts no agent when %s, because the agent could read the answers', async (_name, changes) => {
    // ARRANGE
    const world = { ...answersWorld(), ...changes };
    // ACT
    const actual = await inProject(world);
    // ASSERT
    expect([actual.code, actual.err.includes('holds the answer key'), actual.tasks]).toEqual([2, true, []]);
  });

  it.each([
    [
      'an answer for a ticket that is not in the file',
      { answers: { 'REQ-9': by('P1', 'vans') } },
      'answers.REQ-9: the file holds no ticket "REQ-9"',
    ],
    [
      'a value that the field does not have',
      { answers: { 'REQ-1': by('P9', 'vans') } },
      'set.cases: REQ-1.priority: the field has no value "P9"',
    ],
    [
      'a ticket without a value for a field that others have',
      { answers: { ...ANSWERS, 'REQ-1': { by: 'x', expected: { priority: 'P1' } } } },
      'set.cases: REQ-1 expects nothing for the field "team"',
    ],
    [
      'an answer that nobody decided',
      { answers: { 'REQ-1': { expected: { priority: 'P1' } } } },
      'answers.answers.REQ-1.by: must be a text that is not empty',
    ],
    [
      'a value of neverMiss that the field does not have',
      { neverMiss: { priority: ['P0'] } },
      'answers.neverMiss.priority: the field has no value "P0"',
    ],
    [
      'neverMiss for a field that the config does not have',
      { neverMiss: { colour: ['red'] } },
      'answers.neverMiss.colour: the config has no field "colour"',
    ],
    ['no bar at all', { neverMiss: {} }, 'answers: names no bar: add "neverMiss" or "bars"'],
    ['no answer at all', { answers: {} }, 'answers.answers: must not be empty'],
  ])('refuses %s before any agent starts', async (_name, changes, problem) => {
    // ARRANGE
    const world = answersWorld(changes);
    // ACT
    const actual = await inProject(world);
    // ASSERT
    expect([actual.code, actual.err.includes(problem), actual.tasks]).toEqual([2, true, []]);
  });
});

describe('edge cases', () => {
  it('reads a list of values for a field of which a ticket has several', async () => {
    // ARRANGE
    const answers = { 'REQ-3': { by: 'x', expected: { priority: ['P1'], team: ['bakehouse'] } } };
    // ACT
    const actual = await inProject(answersWorld({ answers }));
    // ASSERT
    expect([actual.code, actual.tasks.length]).toEqual([0, 1]);
  });

  it('judges a stored result again with a correction of today, without an agent', async () => {
    // ARRANGE
    const first = await inProject(answersWorld({ answers: { ...ANSWERS, 'REQ-2': by('P1', 'vans') } }));
    const [stored] = first.ports.fs.list(SCORES) ?? [];
    const file = `${SCORES}/${stored?.name}` as AbsolutePath;
    const text = first.ports.fs.read(file);
    const world = answersWorld({ answers: { ...ANSWERS, 'REQ-2': by('P1', 'vans') } });
    const corrections = [
      {
        case: 'REQ-2',
        field: 'priority',
        expected: { must: ['P2'], may: ['P2'] },
        reason: 'it was not urgent',
        by: 'x',
      },
    ];
    const files = {
      ...world.files,
      [file]: text.kind === 'text' ? text.text : '',
      [`${PROJECT}/labels/corrections.json`]: JSON.stringify(corrections),
    };
    // ACT
    const actual = await inProject({ argv: ['score', 'labels', '--set', 'labels', '--rescore', file], files });
    // ASSERT
    expect([first.code, actual.code, actual.tasks]).toEqual([1, 0, []]);
  });
});
