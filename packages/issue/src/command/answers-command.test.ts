import type { AbsolutePath, AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { projectConfig, projectTicket, projectTickets } from '../fixtures/project-fixtures.pure.ts';
import { byTheRules, inProject, PROJECT, ticketIn } from './testing/project-world.impure.ts';

const SCORE = ['score', 'labels', '--set', 'labels', '--model', 'm1'];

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

const naming =
  (priorities: Readonly<Record<string, string>>) =>
  (task: AgentTask): { readonly output: string } => {
    const quote = ticketIn(task).title;
    const choice = (value: string) => [{ value, reason: 'r', quote }];
    const priority = choice(priorities[quote.replace('Report ', '')] ?? 'P3');
    return { output: JSON.stringify({ fields: { priority, team: choice('vans') } }) };
  };

type Actual = Awaited<ReturnType<typeof inProject>>;

function storedIn({ ports }: Actual): { readonly file: string; readonly text: string } {
  const file = `${SCORES}/${ports.fs.list(SCORES)?.[0]?.name}`;
  const read = ports.fs.read(file as AbsolutePath);
  return { file, text: read.kind === 'text' ? read.text : '' };
}

async function storedScore() {
  const world = answersWorld({ answers: { ...ANSWERS, 'REQ-2': by('P1', 'vans') } });
  const first = await inProject(world);
  const { file, text } = storedIn(first);
  return { code: first.code, file, files: { ...world.files, [file]: text } };
}

const continuing = (file: string) => ['score', 'labels', '--set', 'labels', '--continue', file];

const rescoring = (file: string) => ['score', 'labels', '--set', 'labels', '--rescore', file];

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
        '| priority (P1) | agent | 1 of 1 | 1 of 1 | 0 | 0 | 0 | 0 | yes |',
        '| priority (P1) | keyword rule | 0 of 1 | 0 of 1 | 1 | 1 | 1 | 1 | no |',
        '- REQ-1 priority (P1): false alarm, expected P3, named P1. Keyword rule.',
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
    const expected = '- REQ-2 priority (P1): missed, expected P1, named P2. Reason: it is P2; quote: "Report REQ-2"';
    // ACT
    const actual = await inProject(answersWorld({ answers }));
    // ASSERT
    expect([actual.code, linesOf(actual.out)]).toEqual([1, expect.arrayContaining([expected])]);
  });

  it('counts a P1 that is called P2 as missed when both must not be missed, and counts each value', async () => {
    // ARRANGE
    const neverMiss = { priority: ['P1', 'P2'] };
    const world = answersWorld({
      neverMiss,
      answers: { ...ANSWERS, 'REQ-2': by('P1', 'vans'), 'REQ-1': by('P2', 'vans') },
    });
    const said = { 'REQ-1': 'P2', 'REQ-2': 'P2', 'REQ-3': 'P1' };
    const expected = [
      '| priority (P1) | agent | 1 of 2 | 1 of 2 | 1 | 1 | 0 | 0 | no |',
      '| priority (P2) | agent | 1 of 1 | 1 of 1 | 0 | 0 | 1 | 1 | yes |',
      '- REQ-2 priority (P1): missed, expected P1, named P2. Reason: r; quote: "Report REQ-2"',
      '- REQ-2 priority (P2): false alarm, expected P1, named P2. Reason: r; quote: "Report REQ-2"',
    ];
    // ACT
    const actual = await inProject({ ...world, answer: naming(said) });
    // ASSERT
    expect([actual.code, linesOf(actual.out)]).toEqual([1, expect.arrayContaining(expected)]);
  });

  it('counts a ticket that expects two values as missed for the one that is not named', async () => {
    // ARRANGE
    const config = projectConfig();
    const team = { ...config.fields.team, choose: 'some-or-none' };
    const world = answersWorld({
      neverMiss: { team: ['bakehouse', 'vans'] },
      answers: { 'REQ-3': { by: 'x', expected: { team: ['bakehouse', 'vans'] } } },
    });
    const expected = [
      '| team (bakehouse) | agent | 1 of 1 | 1 of 1 | 0 | 0 | 0 | 0 | yes |',
      '| team (vans) | agent | 0 of 1 | 0 of 1 | 1 | 1 | 0 | 0 | no |',
      '- REQ-3 team (vans): missed, expected bakehouse, vans, named bakehouse. Reason: it is bakehouse; quote: "Report REQ-3"',
    ];
    // ACT
    const actual = await inProject({ ...world, config: { ...config, fields: { ...config.fields, team } } });
    // ASSERT
    expect([actual.code, linesOf(actual.out)]).toEqual([1, expect.arrayContaining(expected)]);
  });

  it('does not meet the bar when no ticket expects one of the values that must not be missed', async () => {
    // ARRANGE
    const world = answersWorld({ neverMiss: { priority: ['P1', 'P2'] }, answers: { 'REQ-3': by('P1', 'bakehouse') } });
    const expected = [
      '| priority (P1) | agent | 1 of 1 | 1 of 1 | 0 | 0 | 0 | 0 | yes |',
      '| priority (P2) | agent | 0 of 0 | 0 of 0 | 0 | 0 | 0 | 0 | nothing to catch |',
    ];
    // ACT
    const actual = await inProject(world);
    // ASSERT
    expect([actual.code, linesOf(actual.out)]).toEqual([1, expect.arrayContaining(expected)]);
  });

  it('names the tickets that a partial run left out, and never says that there was nothing to catch', async () => {
    // ARRANGE
    const tickets = [...projectTickets(), projectTicket('a|b', 'The oven is warm.')];
    const answers = { ...ANSWERS, 'a|b': by('P1', 'bakehouse') };
    const world = { ...answersWorld({ answers }, tickets), argv: [...SCORE, '--only', 'REQ-1'] };
    const expected = [
      'Not run: REQ-2, REQ-3, a|b.',
      '| priority (P1) | agent | 0 of 0 | 0 of 0 | 0 | 0 | 0 | 0 | not run: REQ-3, a\\|b |',
    ];
    // ACT
    const actual = await inProject(world);
    const json = JSON.parse((await inProject({ ...world, argv: [...world.argv, '--json'] })).out);
    // ASSERT
    expect([actual.code, linesOf(actual.out)]).toEqual([1, expect.arrayContaining(expected)]);
    expect([json.notRun, json.neverMiss[0].notRun]).toEqual([
      ['REQ-2', 'REQ-3', 'a|b'],
      ['REQ-3', 'a|b'],
    ]);
  });

  it.each([
    { id: 'REQ-3', value: 'P3', notRun: 'REQ-3' },
    { id: 'REQ-2', value: 'P1', notRun: 'REQ-2, REQ-3' },
  ])('names $id that did not run when a correction says that it is $value', async ({ id, value, notRun }) => {
    // ARRANGE
    const { files, ...world } = answersWorld();
    const corrections = [
      { case: id, field: 'priority', expected: { must: [value], may: [value] }, reason: 'r', by: 'Kim' },
    ];
    const changed = { ...files, [`${PROJECT}/labels/corrections.json`]: JSON.stringify(corrections) };
    // ACT
    const actual = await inProject({ ...world, files: changed, argv: [...SCORE, '--only', 'REQ-1'] });
    // ASSERT
    expect(actual.out).toContain(`| priority (P1) | agent | 0 of 0 | 0 of 0 | 0 | 0 | 0 | 0 | not run: ${notRun} |`);
  });

  it('names the tickets that never started after 3 failures in a row', async () => {
    // ARRANGE
    const ids = ['A', 'B', 'C', 'D', 'E'];
    const tickets = ids.map((id) => projectTicket(id, 'The oven is warm.'));
    const answers = Object.fromEntries(ids.map((id) => [id, by('P1', 'bakehouse')]));
    const world = { ...answersWorld({ answers }, tickets), argv: [...SCORE, '--parallel', '1'] };
    const expected = [
      'Not run: D, E.',
      '| priority (P1) | agent | 0 of 5 | 0 of 5 | 5 | 5 | 0 | 0 | not run: D, E |',
      '- E priority (P1): missed, expected P1, not triaged: not run',
    ];
    // ACT
    const actual = await inProject({ ...world, answer: () => ({ exitCode: 1 }) });
    // ASSERT
    expect([actual.code, linesOf(actual.out)]).toEqual([1, expect.arrayContaining(expected)]);
  });

  it('names each ticket of the file that has no answer', async () => {
    // ARRANGE
    const answers = { 'REQ-3': by('P1', 'bakehouse') };
    const expected = 'Not scored, because answers.json holds no answer for them: REQ-1, REQ-2.';
    // ACT
    const actual = await inProject(answersWorld({ answers }));
    const json = await inProject({ ...answersWorld({ answers }), argv: [...SCORE, '--json'] });
    // ASSERT
    expect(linesOf(actual.out)).toContain(expected);
    expect(JSON.parse(json.out).notScored).toEqual(['REQ-1', 'REQ-2']);
  });

  it('names a ticket without an answer whose name every object has', async () => {
    // ARRANGE
    const tickets = [...projectTickets(), projectTicket('constructor', 'The sign is crooked.')];
    // ACT
    const actual = await inProject(answersWorld({}, tickets));
    // ASSERT
    expect(actual.out).toContain('Not scored, because answers.json holds no answer for them: constructor.');
  });

  it.each([
    ['another field', 'team', 'vans'],
    ['the reason, and the value stays urgent', 'priority', 'P1'],
  ])('calls no miss removed when a correction changes only %s', async (_name, field, value) => {
    // ARRANGE
    const { files, file } = await storedScore();
    const corrections = [{ case: 'REQ-2', field, expected: { must: [value], may: [value] }, reason: 'r', by: 'Kim' }];
    const changed = { ...files, [`${PROJECT}/labels/corrections.json`]: JSON.stringify(corrections) };
    // ACT
    const actual = await inProject({ argv: rescoring(file), files: changed });
    // ASSERT
    expect(actual.out).toContain('| priority (P1) | agent | 1 of 2 | 1 of 2 | 1 | 1 |');
    expect(actual.out).toContain('- REQ-2 priority (P1): missed, expected P1, named P2.');
    expect(actual.out).not.toContain('removed by a correction');
  });

  it('calls no bar met in the JSON of a partial run', async () => {
    // ARRANGE
    const world = { ...answersWorld(), argv: [...SCORE, '--only', 'REQ-3', '--json'] };
    // ACT
    const actual = await inProject(world);
    // ASSERT
    expect([actual.code, JSON.parse(actual.out).neverMiss.map(({ met }: { met: boolean }) => met)]).toEqual([
      1,
      [false, false],
    ]);
  });

  it.each([
    [
      'answers.json',
      { 'answers.json': `{"neverMiss":{"priority":["P1"]},"answers":{"A":1,"B":{},"\\u0041":2}}` },
      'answers.json.answers: the key "A" is there twice',
    ],
    [
      'an expected value of answers.json',
      { 'answers.json': `{"answers":{"A":{"by":"x","expected":{"priority":"P1","priority":"P3"}}}}` },
      'answers.json.answers.A.expected: the key "priority" is there twice',
    ],
    [
      'corrections.json',
      { 'corrections.json': `[{"case":"REQ-2","case":"REQ-1"}]` },
      'corrections.json[0]: the key "case" is there twice',
    ],
  ])('refuses a key that is there twice in %s', async (_name, texts, problem) => {
    // ARRANGE
    const { files, ...world } = answersWorld();
    const changed = Object.fromEntries(
      Object.entries(texts).map(([name, text]) => [`${PROJECT}/labels/${name}`, text]),
    );
    // ACT
    const actual = await inProject({ ...world, files: { ...files, ...changed } });
    // ASSERT
    expect([actual.code, actual.err.includes(problem), actual.tasks]).toEqual([2, true, []]);
  });

  it.each([
    ['an unknown value', { must: ['P9'], may: ['P9'] }, 'corrections[0].expected: the field has no value "P9"'],
    [
      'two values for a field that takes one',
      { must: ['P1', 'P2'], may: ['P1', 'P2'] },
      'corrections[0].expected: no proposal can meet it, because the field takes exactly one value',
    ],
  ])('refuses a correction with %s before any agent starts', async (_name, expected, problem) => {
    // ARRANGE
    const { files, ...world } = answersWorld();
    const corrections = JSON.stringify([{ case: 'REQ-2', field: 'priority', expected, reason: 'r', by: 'x' }]);
    // ACT
    const actual = await inProject({
      ...world,
      files: { ...files, [`${PROJECT}/labels/corrections.json`]: corrections },
    });
    // ASSERT
    expect([actual.code, actual.err.includes(problem), actual.tasks]).toEqual([2, true, []]);
  });

  it.each([
    ['is written with other letters than in the commit', { tracked: ['Labels/answers.json'] }],
    ['is reached by a working directory with other letters', { tracked: ['labels/notes.txt'], top: '/SHOP' }],
  ])('starts no agent when the set folder %s', async (_name, changes) => {
    // ARRANGE
    const world = { ...answersWorld(), ...changes };
    // ACT
    const actual = await inProject(world);
    // ASSERT
    expect([actual.code, actual.err.includes('holds the answer key'), actual.tasks]).toEqual([2, true, []]);
  });

  it('starts no agent when the commit writes an accent of the set folder in another way', async () => {
    // ARRANGE
    const { files } = answersWorld();
    const moved = Object.entries(files).map(([file, text]) => [file.replace('/labels/', '/cl\u00e9/'), text] as const);
    const argv = ['score', 'labels', '--set', 'cl\u00e9', '--model', 'm1'];
    // ACT
    const actual = await inProject({ argv, files: Object.fromEntries(moved), tracked: ['cle\u0301/notes.txt'] });
    // ASSERT
    expect([actual.code, actual.err.includes('holds the answer key'), actual.tasks]).toEqual([2, true, []]);
  });

  it('refuses a link in the set folder, because it can lead to a file of the commit', async () => {
    // ARRANGE
    const { files, ...world } = answersWorld();
    const { [`${PROJECT}/labels/answers.json`]: answers = '', ...others } = files;
    const links = { [`${PROJECT}/labels/answers.json`]: `${PROJECT}/notes.json` };
    // ACT
    const actual = await inProject({ ...world, files: { ...others, [`${PROJECT}/notes.json`]: answers }, links });
    // ASSERT
    expect([actual.code, actual.err.includes('/shop/labels/answers.json is a link'), actual.tasks]).toEqual([
      2,
      true,
      [],
    ]);
  });

  it.each([
    ['its own name', PROJECT],
    ['a link', '/linked'],
  ])('asks for a folder of its own when git names the set folder as its repository by %s', async (_name, top) => {
    // ARRANGE
    const files = {
      [`${PROJECT}/answers.json`]: JSON.stringify({ neverMiss: { priority: ['P1'] }, answers: ANSWERS }),
    };
    const world = { files, tracked: ['README.md'], top, links: { '/linked': PROJECT } };
    // ACT
    const actual = await inProject({ ...world, argv: ['score', 'labels', '--set', '.', '--model', 'm1'] });
    // ASSERT
    expect([actual.code, actual.err.includes('put the answers into a folder of their own'), actual.tasks]).toEqual([
      2,
      true,
      [],
    ]);
  });

  it('stores the columns of the list, so that a comparison puts the lost value of the first one first', async () => {
    // ARRANGE
    const expected = [
      { field: 'priority', values: ['P1', 'P2', 'P3'] },
      { field: 'team', values: ['counter', 'bakehouse', 'vans'] },
    ];
    // ACT
    const actual = await inProject(answersWorld());
    // ASSERT
    expect(JSON.parse(storedIn(actual).text).columns).toEqual(expected);
  });

  it('has one row for a value that neverMiss names twice', async () => {
    // ARRANGE
    const row = '| priority (P1) | agent |';
    // ACT
    const actual = await inProject(answersWorld({ neverMiss: { priority: ['P1', 'P1'] } }));
    // ASSERT
    expect(linesOf(actual.out).filter((line) => line.startsWith(row))).toHaveLength(1);
  });

  it('names both files when the set folder holds neither', async () => {
    // ARRANGE
    const files = { [`${PROJECT}/labels/tickets.json`]: '[]' };
    // ACT
    const actual = await inProject({ argv: SCORE, files });
    // ASSERT
    expect([actual.code, actual.err]).toEqual([
      2,
      expect.stringContaining('issue score: /shop/labels holds neither set.json nor answers.json'),
    ]);
  });

  it('refuses to score a stored result again when the text of a ticket changed', async () => {
    // ARRANGE
    const { files, file } = await storedScore();
    const tickets = projectTickets().map((ticket) => ({ ...ticket, text: `${ticket.text} More.` }));
    const changed = { ...files, [`${PROJECT}/labels/tickets.json`]: JSON.stringify(tickets) };
    // ACT
    const actual = await inProject({ argv: rescoring(file), files: changed });
    // ASSERT
    expect([actual.code, actual.err.includes('was measured on another set')]).toEqual([2, true]);
  });

  it.each([
    [
      'the names in the ticket file are others',
      {
        changes: {
          config: { ...projectConfig(), ticketFile: { ...projectConfig().ticketFile, body: 'subject', title: 'text' } },
        },
        edited: (text: string) => text,
        problem: 'cannot continue: not the same as in the result: reading',
      },
    ],
    [
      'the agent read another text of a ticket',
      {
        changes: {},
        edited: (text: string) => text.replace(/("ticketHashes": \{\s+"REQ-1": ")/, '$1f'),
        problem: 'cannot continue: the agent would read another text than in the result: REQ-1',
      },
    ],
  ])('continues nothing when %s', async (_name, { changes, edited, problem }) => {
    // ARRANGE
    const world = answersWorld();
    const { file, text } = storedIn(await inProject({ ...world, answer: failingFor('Report REQ-3') }));
    const files = { ...world.files, [file]: edited(text) };
    // ACT
    const actual = await inProject({ ...world, ...changes, files, argv: continuing(file) });
    // ASSERT
    expect([actual.code, actual.err.includes(problem), actual.tasks]).toEqual([2, true, []]);
  });

  it('counts an urgent ticket whose run failed as missed', async () => {
    // ARRANGE
    const expected =
      '- REQ-3 priority (P1): missed, expected P1, not triaged: run the agent: the agent ended with code 1';
    // ACT
    const actual = await inProject({ ...answersWorld(), answer: failingFor('Report REQ-3') });
    // ASSERT
    expect([actual.code, linesOf(actual.out)]).toEqual([1, expect.arrayContaining([expected])]);
  });

  it('does not meet the bar with a set that holds no urgent ticket', async () => {
    // ARRANGE
    const answers = { 'REQ-1': by('P3', 'vans') };
    const expected = '| priority (P1) | agent | 0 of 0 | 0 of 0 | 0 | 0 | 0 | 0 | nothing to catch |';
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
      'answers.json.answers.REQ-9: the file holds no ticket "REQ-9"',
    ],
    [
      'a value that the field does not have',
      { answers: { 'REQ-1': by('P9', 'vans') } },
      'answers.json.answers.REQ-1.expected.priority: the field has no value "P9"',
    ],
    [
      'a ticket without a value for a field that others have',
      { answers: { ...ANSWERS, 'REQ-1': { by: 'x', expected: { priority: 'P1' } } } },
      'answers.json.answers.REQ-1.expected: has no value for the field "team"',
    ],
    [
      'an answer that nobody decided',
      { answers: { 'REQ-1': { expected: { priority: 'P1' } } } },
      'answers.json.answers.REQ-1.by: must be a text that is not empty',
    ],
    [
      'a value of neverMiss that the field does not have',
      { neverMiss: { priority: ['P0'] } },
      'answers.json.neverMiss.priority: the field has no value "P0"',
    ],
    [
      'neverMiss for a field that the config does not have',
      { neverMiss: { colour: ['red'] } },
      'answers.json.neverMiss.colour: the config has no field "colour"',
    ],
    [
      'a field of neverMiss without a value, because then no ticket could be missed',
      { neverMiss: { priority: [] } },
      'answers.json.neverMiss.priority: must not be empty',
    ],
    ['no bar at all', { neverMiss: {} }, 'answers.json: names no bar: add "neverMiss" or "bars"'],
    ['no answer at all', { answers: {} }, 'answers.json.answers: must not be empty'],
    [
      'two values for a field that takes one',
      { answers: { 'REQ-1': { by: 'x', expected: { priority: ['P1', 'P2'] } } } },
      'answers.json.answers.REQ-1.expected.priority: no proposal can meet it, because the field takes exactly one value',
    ],
    [
      'no value for a field that takes one',
      { answers: { 'REQ-1': { by: 'x', expected: { priority: [] } } } },
      'answers.json.answers.REQ-1.expected.priority: no proposal can meet it, because the field takes exactly one value',
    ],
    [
      'a field that the config does not have',
      { answers: { 'REQ-1': { by: 'x', expected: { colour: 'red' } } } },
      'answers.json.answers.REQ-1.expected.colour: the config has no field "colour"',
    ],
    ['a bar for an unknown field', { bars: { size: 1 } }, 'answers.json.bars.size: the config has no field "size"'],
    [
      'words for an unknown field',
      { keywords: { colour: { red: ['x'] } } },
      'answers.json.keywords.colour: the config has no field "colour"',
    ],
    [
      'words for an unknown value',
      { keywords: { priority: { P9: ['x'] } } },
      'answers.json.keywords.priority: the field has no value "P9"',
    ],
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

  it('judges a stored result again with a correction of today, and names the miss that it removed', async () => {
    // ARRANGE
    const { files, file, code } = await storedScore();
    const corrections = [
      { case: 'REQ-2', field: 'priority', expected: { must: ['P2'], may: ['P2'] }, reason: 'it was calm', by: 'Kim' },
      { case: 'REQ-2', field: 'team', expected: { must: ['vans'], may: ['vans'] }, reason: 'a van', by: 'Kim' },
    ];
    const expected = [
      '| priority (P1) | agent | 1 of 2 | 1 of 1 | 1 | 0 | 0 | 0 | yes |',
      '- REQ-2 priority (P1): miss removed by a correction of Kim: it was calm; expected P1, named P2. Reason: it is P2; quote: "Report REQ-2"',
    ];
    const world = { files: { ...files, [`${PROJECT}/labels/corrections.json`]: JSON.stringify(corrections) } };
    // ACT
    const actual = await inProject({ ...world, argv: rescoring(file) });
    const json = await inProject({ ...world, argv: [...rescoring(file), '--json'] });
    // ASSERT
    expect([code, actual.code, actual.tasks]).toEqual([1, 0, []]);
    expect(linesOf(actual.out)).toEqual(expect.arrayContaining(expected));
    expect(JSON.parse(json.out).neverMiss[0]).toMatchObject({
      before: { caught: 1, outOf: 2, missed: [{ id: 'REQ-2' }] },
      after: { caught: 1, outOf: 1, missed: [] },
      removed: [{ id: 'REQ-2', named: ['P2'], correction: { reason: 'it was calm', by: 'Kim' } }],
    });
  });

  it.each(['__proto__', 'constructor'])('scores a ticket whose name is %s, and scores it again', async (id) => {
    // ARRANGE
    const tickets = [projectTicket(id, 'The oven is warm.'), projectTicket('B', 'The oven is warm.')];
    const world = answersWorld({}, tickets);
    const answers = `{"${id}":${JSON.stringify(by('P1', 'bakehouse'))},"B":${JSON.stringify(by('P1', 'bakehouse'))}}`;
    const text = `{"neverMiss":{"priority":["P1"]},"answers":${answers}}`;
    const files = { ...world.files, [`${PROJECT}/labels/answers.json`]: text };
    const expected = '| priority (P1) | agent | 2 of 2 | 2 of 2 | 0 | 0 | 0 | 0 | yes |';
    // ACT
    const first = await inProject({ ...world, files });
    const stored = storedIn(first);
    const again = await inProject({ argv: rescoring(stored.file), files: { ...files, [stored.file]: stored.text } });
    // ASSERT
    expect([first.code, linesOf(first.out), again.code, linesOf(again.out)]).toEqual([
      0,
      expect.arrayContaining([expected]),
      0,
      expect.arrayContaining([expected]),
    ]);
  });
});
