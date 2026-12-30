import type { AbsolutePath, AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { projectConfig, projectConfigWithEvidence, projectTickets } from '../fixtures/project-fixtures.pure.ts';
import { byTheRules, inProject, ticketIn } from './testing/project-world.impure.ts';
import type { ProjectWorld } from './testing/project-world.types.ts';

const LISTS = '/data/issue/local--shop/lists' as AbsolutePath;

const SCORES = '/data/issue/local--shop/scores' as AbsolutePath;

type Actual = Awaited<ReturnType<typeof inProject>>;

function storedBy({ ports }: Actual, folder = LISTS): string {
  const [entry] = ports.fs.list(folder) ?? [];
  const read = ports.fs.read(`${folder}/${entry?.name}` as AbsolutePath);
  return read.kind === 'text' ? read.text : '';
}

function withRule(rule: string) {
  const config = projectConfig();
  const priority = { ...config.fields.priority, rules: [...config.fields.priority.rules, rule] };
  return { ...config, fields: { ...config.fields, priority } };
}

const LIST = ['triage', '--all', '--tickets', 'tickets.json', '--model', 'm1', '--effort', 'high'];

const listed = (world: ProjectWorld = {}) => inProject({ argv: LIST, ...world });

const failingFor = (title: string) => (task: AgentTask) =>
  ticketIn(task).title === title ? { exitCode: 1, stderr: 'no \u001bquota' } : byTheRules(task);

const varying = (task: AgentTask) => {
  const choice = (value: string) => [{ value, reason: 'x', quote: ticketIn(task).title }];
  return { output: JSON.stringify({ fields: { priority: choice('P2'), team: choice('vans') } }) };
};

const comparing = (before: string, after: string, ...extra: string[]) =>
  inProject({
    argv: ['compare', 'before.json', 'after.json', ...extra],
    files: { '/shop/before.json': before, '/shop/after.json': after },
  });

const changedIn = (text: string, changes: object): string => JSON.stringify({ ...JSON.parse(text), ...changes });

async function scoredOnly(...ids: readonly string[]): Promise<string> {
  const expected = { by: 'x', expected: { priority: 'P1' } };
  const answers = Object.fromEntries(['REQ-1', 'REQ-2', 'REQ-3'].map((id) => [id, expected]));
  const set = { tickets: '/shop/tickets.json', neverMiss: { priority: ['P1'] }, answers };
  const only = ids.length === 0 ? [] : ['--only', ids.join(',')];
  const argv = ['score', 'labels', '--set', '/out', '--model', 'm1', ...only];
  return storedBy(await inProject({ argv, files: { '/out/answers.json': JSON.stringify(set) } }), SCORES);
}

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

  it('calls nothing different between a list without and a list with the keys and the skill for evidence', async () => {
    // ARRANGE
    const { decisions: _decisions, prepare: _prepare, ...config } = projectConfigWithEvidence();
    const tickets = projectTickets().map((ticket) => ({ ...ticket, tags: [] }));
    const first = await listed({ config: { ...config, states: projectConfig().states }, tickets });
    const second = await listed({ config: projectConfigWithEvidence(), tickets, evidenceSkill: '# Another' });
    // ACT
    const actual = await compared(second, first, '--json');
    // ASSERT
    const { basis, unchanged } = JSON.parse(actual.out) as { basis: Record<string, string>; unchanged: number };
    expect([actual.code, new Set(Object.values(basis)), unchanged]).toEqual([0, new Set(['same']), 3]);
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

  it('says that an unnamed effort is unknown, so that no change is called variation', async () => {
    // ARRANGE
    const argv = LIST.slice(0, 6);
    const first = await listed({ argv });
    const second = await listed({ argv, answer: varying });
    const expected = [
      '- model: same',
      '- effort: unknown',
      'No change is called variation, because the runs do not name their effort.',
    ];
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    expect(actual.out.split('\n')).toEqual(expect.arrayContaining(expected));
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

  it('says that an unnamed model and effort are unknown, so that no change is called variation', async () => {
    // ARRANGE
    const argv = LIST.slice(0, 4);
    const first = await listed({ argv });
    const second = await listed({ argv, answer: varying });
    const expected = [
      '- model: unknown',
      '- effort: unknown',
      'No change is called variation, because the runs do not name their model and effort.',
    ];
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    expect(actual.out.split('\n')).toEqual(expect.arrayContaining(expected));
  });

  it('says that both scores are partial, names the tickets that ran in neither, and exits 1', async () => {
    // ARRANGE
    const stored = await scoredOnly('REQ-2');
    const expected = [
      'The first result is partial: --only left out REQ-1, REQ-3.',
      'The second result is partial: --only left out REQ-1, REQ-3.',
      '## In neither result',
      '- REQ-1',
      '- REQ-3',
    ];
    // ACT
    const actual = await comparing(stored, stored);
    const json = await comparing(stored, stored, '--json');
    // ASSERT
    expect([actual.code, actual.out.split('\n')]).toEqual([1, expect.arrayContaining(expected)]);
    expect([json.code, JSON.parse(json.out).inNeither]).toEqual([1, ['REQ-1', 'REQ-3']]);
  });

  it('says which of two scores is partial, and why its ticket is not in it', async () => {
    // ARRANGE
    const [whole, partial] = [await scoredOnly(), await scoredOnly('REQ-1', 'REQ-2')];
    const expected = [
      'The second result is partial: --only left out REQ-3.',
      '- REQ-3: priority P1, team bakehouse -> not run, because --only left it out',
    ];
    // ACT
    const actual = await comparing(whole, partial);
    // ASSERT
    expect([actual.code, actual.out.split('\n')]).toEqual([1, expect.arrayContaining(expected)]);
    expect(actual.out).not.toContain('The first result is');
  });

  it('exits 0 for two whole scores without a change', async () => {
    // ARRANGE
    const whole = await scoredOnly();
    // ACT
    const actual = await comparing(whole, whole);
    // ASSERT
    expect([actual.code, actual.out.includes('partial')]).toEqual([0, false]);
  });

  it('says that a result is incomplete, and names each ticket without an answer', async () => {
    // ARRANGE
    const first = await listed();
    const second = await listed({ answer: failingFor('Report REQ-3') });
    const expected = 'The second result is incomplete: no answer for REQ-3.';
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    expect([actual.code, actual.out.split('\n')]).toEqual([1, expect.arrayContaining([expected])]);
  });

  it('does not take a result for whole that does not store what --only left out', async () => {
    // ARRANGE
    const whole = await scoredOnly();
    const expected = 'The first result does not store whether --only left out a ticket.';
    // ACT
    const actual = await comparing(changedIn(whole, { notSelected: undefined }), whole);
    // ASSERT
    expect([actual.code, actual.out.split('\n')]).toEqual([1, expect.arrayContaining([expected])]);
  });

  it('says that a stand-in answered instead of blaming the agent for a change', async () => {
    // ARRANGE
    const standIn = { standIn: true };
    const [first, second] = [await listed(), await listed({ answer: varying })].map((each) => storedBy(each));
    const expected = "A stand-in answered in both results, so no change is the agent's own variation.";
    // ACT
    const actual = await comparing(changedIn(first ?? '', standIn), changedIn(second ?? '', standIn));
    // ASSERT
    expect(actual.out.split('\n')).toEqual(expect.arrayContaining(['- standIn: same', expected]));
    expect(actual.out).not.toContain('Nothing that the agent read or ran differs');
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
