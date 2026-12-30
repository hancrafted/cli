import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { projectConfig } from '../fixtures/project-fixtures.pure.ts';
import { inProject } from './testing/project-world.impure.ts';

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

async function compared(second: Actual, first: Actual, ...extra: string[]) {
  const files = { '/shop/before.json': storedBy(first), '/shop/after.json': storedBy(second) };
  return inProject({ argv: ['compare', 'before.json', 'after.json', ...extra], files });
}

describe('success cases', () => {
  it('shows which decisions a changed rule changed, with the rule and both reasons', async () => {
    // ARRANGE
    const first = await inProject();
    const second = await inProject({ config: withRule('"sign" is P1') });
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
    const first = await inProject();
    const second = await inProject({
      answer: (task) => ({
        output: JSON.stringify({
          fields: {
            priority: [{ value: 'P2', reason: 'x', quote: JSON.parse(task.message.split('\n').at(-2) ?? '').title }],
            team: [{ value: 'vans', reason: 'x', quote: JSON.parse(task.message.split('\n').at(-2) ?? '').title }],
          },
        }),
      }),
    });
    const expected = "Nothing differs between the runs, so this is the agent's own variation: 3 changed decisions.";
    // ACT
    const actual = await compared(second, first);
    // ASSERT
    expect(actual.out.split('\n')).toContain(expected);
  });

  it('prints the comparison as JSON', async () => {
    // ARRANGE
    const first = await inProject();
    // ACT
    const actual = await compared(first, first, '--json');
    // ASSERT
    expect(JSON.parse(actual.out)).toMatchObject({ changed: [], unchanged: 3, rules: [] });
  });
});

describe('failure cases', () => {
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
    const first = await inProject();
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
