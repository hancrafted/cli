import type { AbsolutePath, AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { projectConfig, projectTicket, projectTickets } from '../fixtures/project-fixtures.pure.ts';
import { byTheRules, COMMIT, inProject, PROJECT, ticketIn } from './testing/project-world.impure.ts';

const LIST = ['triage', '--all', '--tickets', 'tickets.json'];

const LISTS = '/data/issue/local--shop/lists' as AbsolutePath;

type Actual = Awaited<ReturnType<typeof inProject>>;

const rowsOf = ({ out }: Actual): readonly (readonly string[])[] =>
  out
    .split('\n')
    .filter((line) => line.startsWith('| '))
    .slice(2)
    .map((line) =>
      line
        .split(/(?<!\\)\|/)
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );

const storedIn = ({ ports }: Actual): Record<string, unknown> => {
  const [entry] = ports.fs.list(LISTS) ?? [];
  const read = ports.fs.read(`${LISTS}/${entry?.name}` as AbsolutePath);
  return JSON.parse(read.kind === 'text' ? read.text : '{}') as Record<string, unknown>;
};

const failingFor = (title: string, ending: object) => (task: AgentTask) =>
  ticketIn(task).title === title ? ending : byTheRules(task);

describe('success cases', () => {
  it('prints one row for each waiting ticket, the most urgent first, with reason and next action', async () => {
    // ARRANGE
    const expected = [
      ['REQ-3', 'Report REQ-3', 'P1', 'bakehouse', 'it is P1', 'Call the shift lead now.'],
      ['REQ-2', 'Report REQ-2', 'P2', 'vans', 'it is P2', 'Put it on the list of today.'],
      ['REQ-1', 'Report REQ-1', 'P3', 'vans', 'it is P3', 'decide by hand'],
    ];
    // ACT
    const actual = await inProject();
    // ASSERT
    expect([actual.code, rowsOf(actual)]).toEqual([0, expected]);
  });

  it('takes the next action of a later column when the first has none', async () => {
    // ARRANGE
    const config = projectConfig();
    const vans = { ...config.fields.team.values.vans, next: 'Tell the driver.' };
    const team = { ...config.fields.team, values: { ...config.fields.team.values, vans } };
    // ACT
    const actual = await inProject({ config: { ...config, fields: { ...config.fields, team } } });
    // ASSERT
    expect(rowsOf(actual).at(-1)?.[5]).toBe('Tell the driver.');
  });

  it('asks no tracker: the only program that it starts reads the commit for the isolated copy', async () => {
    // ARRANGE
    const expected = [['git', 'rev-parse', '--verify', 'HEAD^{commit}']];
    // ACT
    const actual = await inProject();
    // ASSERT
    expect(actual.ran.map(({ command, args }) => [command, ...args])).toEqual(expected);
  });

  it('runs each agent isolated on that commit', async () => {
    // ARRANGE
    const place = { kind: 'isolated', repository: PROJECT, commit: COMMIT };
    // ACT
    const actual = await inProject();
    // ASSERT
    expect(actual.tasks.map((task) => task.place)).toEqual([place, place, place]);
  });

  it('stores the list as a result below the folder of the project, with what was measured and the rules', async () => {
    // ARRANGE
    const expected = {
      source: '/shop/tickets.json',
      codeAt: COMMIT,
      model: 'default',
      selected: ['REQ-1', 'REQ-2', 'REQ-3'],
      complete: true,
      rules: { priority: ['"warm" is P1', '"late" is P2'], team: ['"oven" is bakehouse', '"crate" is vans'] },
    };
    // ACT
    const actual = await inProject();
    // ASSERT
    expect(storedIn(actual)).toMatchObject(expected);
  });

  it('prints each row with its quote as JSON', async () => {
    // ARRANGE
    const first = {
      id: 'REQ-3',
      title: 'Report REQ-3',
      values: { priority: ['P1'], team: ['bakehouse'] },
      reason: 'it is P1',
      quote: 'Report REQ-3',
      next: 'Call the shift lead now.',
    };
    // ACT
    const actual = await inProject({ argv: [...LIST, '--json'] });
    // ASSERT
    expect(JSON.parse(actual.out).rows[0]).toEqual(first);
  });

  it('prints CSV in which each cell is quoted and no cell can be a formula', async () => {
    // ARRANGE
    const tickets = [
      projectTicket('=1+1', 'x', { subject: '@SUM(A1) "quoted", and more' }),
      projectTicket('+2', 'x', { subject: '\t-3' }),
    ];
    const expected = [
      '"id","title","priority","team","reason","next action"',
      '"\'=1+1","\'@SUM(A1) ""quoted"", and more","P3","vans","it is P3","decide by hand"',
      '"\'+2","\' -3","P3","vans","it is P3","decide by hand"',
      '',
    ].join('\r\n');
    // ACT
    const actual = await inProject({ argv: [...LIST, '--csv'], tickets });
    // ASSERT
    expect(actual.out).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['refused', { output: 'no object' }, 'read the answer: the answer holds no JSON object'],
    ['failed', { exitCode: 1, stderr: 'no quota' }, 'run the agent: the agent ended with code 1: no quota'],
    ['timed out', { timedOut: true, exitCode: null }, 'run the agent: the agent did not end within 10 minutes'],
  ])(
    'shows a ticket whose proposal is %s at the top, not triaged and without a priority',
    async (_name, ending, problem) => {
      // ARRANGE
      const expected = ['REQ-1', 'Report REQ-1', 'not triaged', 'not triaged', problem, 'decide by hand'];
      // ACT
      const actual = await inProject({ answer: failingFor('Report REQ-1', ending) });
      // ASSERT
      expect([actual.code, rowsOf(actual)[0], rowsOf(actual)]).toEqual([
        1,
        expected,
        expect.arrayContaining([expected]),
      ]);
    },
  );

  it('shows a ticket that cannot be read, with the problem, and starts no agent for it', async () => {
    // ARRANGE
    const tickets = [...projectTickets(), projectTicket('REQ-4', 'x', { subject: '' })];
    // ACT
    const actual = await inProject({ tickets });
    // ASSERT
    expect([rowsOf(actual)[0]?.slice(0, 3), rowsOf(actual)[0]?.[4], actual.tasks.length]).toEqual([
      ['REQ-4', '', 'not triaged'],
      'subject: must be a text that is not empty',
      3,
    ]);
  });

  it('lists each ticket that it did not run after three runs in a row failed', async () => {
    // ARRANGE
    const tickets = [1, 2, 3, 4, 5].map((each) => projectTicket(`R-${each}`, 'x'));
    // ACT
    const actual = await inProject({ tickets, argv: [...LIST, '--parallel', '1'], answer: () => ({ exitCode: 1 }) });
    // ASSERT
    expect([rowsOf(actual).map((row) => row[2]), actual.tasks.length, rowsOf(actual)[4]?.[4]]).toEqual([
      Array.from({ length: 5 }, () => 'not triaged'),
      3,
      'not run: 3 runs failed in a row',
    ]);
  });

  it.each([
    ['--write', ['--write'], '--write needs the tracker: a ticket file takes no writes'],
    ['--limit', ['--limit', '1'], 'triage --all --tickets does not take --limit'],
    ['--again', ['--again'], 'triage --all --tickets does not take --again'],
    ['--json and --csv', ['--json', '--csv'], '--json and --csv do not go together'],
    ['--parallel 0', ['--parallel', '0'], '--parallel needs a whole number above 0'],
  ])('refuses %s before any program or agent starts', async (_name, extra, reason) => {
    // ARRANGE
    const argv = [...LIST, ...extra];
    // ACT
    const actual = await inProject({ argv });
    // ASSERT
    expect([actual.code, actual.err.includes(reason), actual.ran, actual.tasks]).toEqual([2, true, [], []]);
  });

  it.each([
    ['--csv', ['triage', '12', '--csv'], 'triage of one ticket does not take --csv'],
    ['--parallel', ['triage', '--all', '--parallel', '2'], 'triage --all does not take --parallel'],
  ])('takes %s only with --all and --tickets', async (_name, argv, reason) => {
    // ARRANGE
    const given = argv;
    // ACT
    const actual = await inProject({ argv: given });
    // ASSERT
    expect([actual.code, actual.err.includes(reason)]).toEqual([2, true]);
  });

  it('starts no agent for a config that names no columns', async () => {
    // ARRANGE
    const { list: _list, ...config } = projectConfig();
    // ACT
    const actual = await inProject({ config });
    // ASSERT
    expect([actual.code, actual.err.includes('the config names no list: add "list"'), actual.tasks]).toEqual([
      2,
      true,
      [],
    ]);
  });

  it('starts no agent while the key of requesty.ai is in the environment', async () => {
    // ARRANGE
    const variables = { REQUESTY_API_KEY: 'made-up' };
    // ACT
    const actual = await inProject({ variables });
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([2, []]);
  });

  it('refuses a file with two tickets of the same id', async () => {
    // ARRANGE
    const tickets = [...projectTickets(), ...projectTickets()];
    // ACT
    const actual = await inProject({ tickets });
    // ASSERT
    expect([actual.code, actual.err.includes('two tickets with the id "REQ-1"'), actual.tasks]).toEqual([2, true, []]);
  });
});

describe('edge cases', () => {
  it('leaves out a closed ticket and says how many', async () => {
    // ARRANGE
    const tickets = [...projectTickets(), projectTicket('REQ-4', 'x', { status: 'done' })];
    // ACT
    const actual = await inProject({ tickets });
    // ASSERT
    expect([rowsOf(actual).length, actual.err.includes('1 ticket of the file does not wait')]).toEqual([3, true]);
  });

  it('keeps a row for a ticket whose name is __proto__', async () => {
    // ARRANGE
    const tickets = [projectTicket('__proto__', 'x')];
    // ACT
    const actual = await inProject({ tickets });
    // ASSERT
    expect(rowsOf(actual).map((row) => row.slice(0, 3))).toEqual([['__proto__', 'Report __proto__', 'P3']]);
    expect(Object.keys(storedIn(actual).results as object)).toEqual(['__proto__']);
  });

  it('keeps a row of the table whole when a text holds a bar or a new line', async () => {
    // ARRANGE
    const tickets = [projectTicket('A|B', 'x', { subject: 'one | two\nthree' })];
    // ACT
    const actual = await inProject({ tickets });
    // ASSERT
    expect(rowsOf(actual)[0]?.slice(0, 2)).toEqual(['A\\|B', 'one \\| two three']);
  });
});
