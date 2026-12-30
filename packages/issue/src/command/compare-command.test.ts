import type { AbsolutePath, AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { projectConfig, projectTickets } from '../fixtures/project-fixtures.pure.ts';
import { byTheRules, inProject, ticketIn } from './testing/project-world.impure.ts';
import type { ProjectWorld } from './testing/project-world.types.ts';

const LISTS = '/data/issue/local--shop/lists' as AbsolutePath;

type Actual = Awaited<ReturnType<typeof inProject>>;

function storedBy({ ports }: Actual): string {
  const [entry] = ports.fs.list(LISTS) ?? [];
  const read = ports.fs.read(`${LISTS}/${entry?.name}` as AbsolutePath);
  return read.kind === 'text' ? read.text : '';
}

function withRule(rule: string) {
  const config = projectConfig();
  const priority = { ...config.fields.priority, rules: [...config.fields.priority.rules, rule] };
  return { ...config, fields: { ...config.fields, priority } };
}

const LIST = ['triage', '--all', '--tickets', 'tickets.json', '--model', 'm'];

const listed = (world: ProjectWorld = {}) => inProject({ argv: LIST, ...world });

const failingFor = (title: string) => (task: AgentTask) =>
  ticketIn(task).title === title ? { exitCode: 1, stderr: 'no \u001bquota' } : byTheRules(task);

const varying = (task: AgentTask) => {
  const choice = (value: string) => [{ value, reason: 'x', quote: ticketIn(task).title }];
  return { output: JSON.stringify({ fields: { priority: choice('P2'), team: choice('vans') } }) };
};

async function compared(second: Actual, first: Actual, ...extra: string[]) {
  const files = { '/shop/before.json': storedBy(first), '/shop/after.json': storedBy(second) };
  return inProject({ argv: ['compare', 'before.json', 'after.json', ...extra], files });
}

describe('success cases', () => {
  it('shows which decisions a changed rule changed, with the rule and both reasons', async () => {
    // ARRANGE
    const first = await listed();
    const second = await listed({ config: withRule('"sign" is P1') });
    const expected = [
      '- config: differs',
      '- set: same',
      '- priority, added: "sign" is P1',
      'Changed decisions: 1. Tickets without a change: 2.',
      '- REQ-1 priority: P3 -> P1',
      '  before: it is P3',
      '  after: it is P1',
    ];
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    expect(actual.out).not.toContain("the agent's own variation");
    expect([actual.code, actual.out.split('\n'), actual.ran, actual.tasks]).toEqual([
      0,
      expect.arrayContaining(expected),
      [],
      [],
    ]);
  });

  it('names a change without any difference as the variation of the agent, and counts it', async () => {
    // ARRANGE
    const first = await listed();
    const second = await listed({ answer: varying });
    const expected =
      "Nothing that the agent read or ran differs for 3 changed decisions, so they are the agent's own variation.";
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    expect(actual.out.split('\n')).toContain(expected);
  });

  it('shows a rule that moved and one that was doubled', async () => {
    // ARRANGE
    const config = projectConfig();
    const [warm = '', late = ''] = config.fields.priority.rules;
    const priority = { ...config.fields.priority, rules: [late, warm, warm] };
    const first = await listed();
    const second = await listed({ config: { ...config, fields: { ...config.fields, priority } } });
    const expected = [
      '- priority, added: "warm" is P1',
      '- priority, moved from 2 to 1: "late" is P2',
      '- priority, moved from 1 to 2: "warm" is P1',
    ];
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    expect(actual.out.split('\n')).toEqual(expect.arrayContaining(expected));
  });

  it('prints the comparison as JSON', async () => {
    // ARRANGE
    const first = await listed();
    // ACT
    const actual = await compared(first, first, '--json');
    // ASSERT
    expect(JSON.parse(actual.out)).toMatchObject({ changed: [], unchanged: 3, rules: [] });
  });
});

describe('failure cases', () => {
  it('shows what a ticket lost that was not triaged or is gone, before the changes, and exits 1', async () => {
    // ARRANGE
    const first = await listed();
    const second = await listed({ answer: failingFor('Report REQ-3'), tickets: projectTickets().slice(1) });
    const expected = [
      '## Not triaged in the second result only',
      '',
      '- REQ-3: priority P1, team bakehouse -> not triaged: run the agent: the agent ended with code 1: no  quota',
      '',
      '## Disappeared',
      '',
      '- REQ-1: priority P3, team vans -> not in the second result',
    ];
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    const lines = actual.out.split('\n');
    expect([actual.code, lines.slice(lines.indexOf('## Not triaged in the second result only')).slice(0, 7)]).toEqual([
      1,
      expected,
    ]);
  });

  it('names a ticket that both lists left out, with the reason', async () => {
    // ARRANGE
    const stored = storedBy(await listed());
    const leftOut = [{ id: 'REQ-9', reason: 'ticket REQ-9 is\u001bclosed' }];
    const text = JSON.stringify({ ...JSON.parse(stored), leftOut });
    const files = { '/shop/before.json': text, '/shop/after.json': text };
    // ACT
    const actual = await inProject({ argv: ['compare', 'before.json', 'after.json'], files });
    // ASSERT
    expect(actual.out).toContain('## Left out\n\n- REQ-9: ticket REQ-9 is closed -> ticket REQ-9 is closed\n');
  });

  it('gives the lost values and the problem as JSON too', async () => {
    // ARRANGE
    const first = await listed();
    const second = await listed({ answer: failingFor('Report REQ-3') });
    const before = { values: { priority: ['P1'], team: ['bakehouse'] } };
    const after = { problem: 'run the agent: the agent ended with code 1: no  quota' };
    // ACT
    const actual = await compared(second, first, '--json');
    // ASSERT
    expect([actual.code, JSON.parse(actual.out).failedInSecond]).toEqual([1, [{ id: 'REQ-3', before, after }]]);
  });

  it('names a ticket whose text the agent read from another key, and calls no change of it variation', async () => {
    // ARRANGE
    const tickets = projectTickets().map((ticket) => ({ ...ticket, more: `${ticket.text} The oven is warm.` }));
    const config = { ...projectConfig(), ticketFile: { ...projectConfig().ticketFile, body: 'more' } };
    const first = await listed({ tickets });
    const second = await listed({ tickets, config });
    const expected = ['- reading: differs', '- set: same', '## The agent read another text', '- REQ-1'];
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    expect(actual.out.split('\n')).toEqual(expect.arrayContaining(expected));
    expect(actual.out).not.toContain('own variation');
  });

  it('says that a result does not store what the agent read, so that no change is called variation', async () => {
    // ARRANGE
    const first = await listed();
    const second = await listed({ answer: varying });
    const older = (text: string) => JSON.stringify({ ...JSON.parse(text), ticketHashes: undefined });
    const expected = 'No change is called variation, because a result does not store what the agent read.';
    // ACT
    const files = { '/shop/before.json': older(storedBy(first)), '/shop/after.json': older(storedBy(second)) };
    const actual = await inProject({ argv: ['compare', 'before.json', 'after.json'], files });
    // ASSERT
    expect(actual.out.split('\n')).toContain(expected);
  });

  it('does not blame the unnamed model for a change when the rules differ too', async () => {
    // ARRANGE
    const argv = LIST.slice(0, 4);
    const first = await listed({ argv });
    const second = await listed({ argv, answer: varying, config: withRule('When it is dark, it is P2.') });
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    expect(actual.out).toContain('- config: differs');
    expect(actual.out).not.toContain('variation');
  });

  it('says that the default model is unknown, so that no change is called variation', async () => {
    // ARRANGE
    const argv = LIST.slice(0, 4);
    const first = await listed({ argv });
    const second = await listed({ argv, answer: varying });
    const expected = ['- model: unknown', 'No change is called variation, because the model of the runs is not named.'];
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    expect(actual.out.split('\n')).toEqual(expect.arrayContaining(expected));
  });

  it.each([
    ['one result', ['compare', 'a.json'], 'compare needs two results'],
    ['an option of triage', ['compare', 'a.json', 'b.json', '--write'], 'compare does not take --write'],
    ['a file that is not there', ['compare', 'a.json', 'b.json'], 'there is no file /shop/a.json'],
  ])('exits 2 for %s', async (_name, argv, reason) => {
    // ARRANGE
    const given = argv;
    // ACT
    const actual = await inProject({ argv: given });
    // ASSERT
    expect([actual.code, actual.err.includes(reason)]).toEqual([2, true]);
  });
});

describe('edge cases', () => {
  it('refuses two results of different ticket files', async () => {
    // ARRANGE
    const first = await listed();
    const second = await inProject({
      argv: ['triage', '--all', '--tickets', 'other.json'],
      files: { '/shop/other.json': '[]' },
    });
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    expect([actual.code, actual.err.includes('different ticket files')]).toEqual([2, true]);
  });
});
