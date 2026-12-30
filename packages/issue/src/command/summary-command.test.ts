import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { RECORDS, triageWorld } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';

const world = (changes: WorldChanges = {}) =>
  triageWorld({ memoryPorts, memoryAgentHarness, memoryCheckWorkshop }, { labelsStep: 2, ...changes });

type Subject = ReturnType<typeof world>;

const WRITE = ['triage', '12', '--write'];

const ALL = ['triage', '--all', '--write'];

const choice = (value: string) => ({ value, reason: 'r', quote: 'broken link' });

const answer = (type: string, domain: readonly string[] = ['markdown'], concern: readonly string[] = []) => ({
  fields: { type: [choice(type)], domain: domain.map(choice), concern: concern.map(choice) },
});

const setLabels = ({ github }: Subject, ...labels: string[]) => {
  const ticket = github.tickets.get(12);
  if (ticket) ticket.labels = labels;
};

const bodyOf = ({ github }: Subject) => github.tickets.get(12)?.comments.at(-1)?.body ?? '';

interface Summed {
  readonly kind: string;
  readonly reasons: readonly string[];
  readonly unknownLabels: readonly string[];
  readonly decisions: readonly { readonly verdicts: Readonly<Record<string, string>> }[];
}

const ticketsOf = async (subject: Subject): Promise<readonly Summed[]> => {
  const { out } = await subject.run('summary', '--json');
  return (JSON.parse(out) as { tickets: Summed[] }).tickets;
};

const verdictsOf = async (subject: Subject) =>
  (await ticketsOf(subject))[0]?.decisions.map(({ verdicts }) => verdicts.labels ?? 'no verdict');

describe('success cases', () => {
  it('does not take a later proposal that differs for an overruling, while nobody touched the labels', async () => {
    // ARRANGE
    const subject = world({ answer: answer('bug') });
    await subject.run(...WRITE);
    subject.answerWith(answer('feature'));
    // ACT
    const second = await subject.run(...WRITE);
    const verdicts = await verdictsOf(subject);
    // ASSERT
    expect(verdicts).toEqual(['open', 'open']);
    expect(second.out).toContain('type stays bug.\n');
    expect(bodyOf(subject)).toContain('> The ticket keeps ` bug `.');
    expect(`${second.out}${bodyOf(subject)}`).not.toContain('Overruled');
  });

  it('confirms the decision that the Maintainer kept when the ticket leaves the waiting state', async () => {
    // ARRANGE
    const subject = world({ answer: answer('bug') });
    await subject.run(...WRITE);
    subject.answerWith(answer('feature'));
    await subject.run(...WRITE);
    // ACT
    setLabels(subject, 'bug', 'domain:markdown');
    const verdicts = await verdictsOf(subject);
    // ASSERT
    expect(verdicts).toEqual(['confirmed', 'overruled']);
  });

  it('confirms a later decision that proposes what the Maintainer chose instead of the label of triage', async () => {
    // ARRANGE
    const subject = world({ answer: answer('bug') });
    await subject.run(...WRITE);
    setLabels(subject, 'needs-triage', 'feature', 'domain:markdown');
    subject.answerWith(answer('feature'));
    // ACT
    const second = await subject.run(...WRITE);
    const waiting = await verdictsOf(subject);
    setLabels(subject, 'feature', 'domain:markdown');
    const left = await verdictsOf(subject);
    // ASSERT
    expect([waiting, left]).toEqual([
      ['overruled', 'open'],
      ['overruled', 'confirmed'],
    ]);
    expect(`${second.out}${bodyOf(subject)}`).not.toContain('Overruled');
  });

  it('shows the newest run and, apart from it, the newest decision with a proposal', async () => {
    // ARRANGE
    const usage = { inputTokens: 1200, outputTokens: 300 };
    const subject = world({ answer: answer('bug'), usage });
    await subject.run(...WRITE);
    setLabels(subject, 'needs-triage', 'feature', 'domain:markdown');
    subject.answerWith('nothing');
    await subject.run(...WRITE);
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect(actual.out.slice(actual.out.indexOf('Ticket ')).split('\n')).toEqual([
      'Ticket 12: failed at 2026-12-30T10:00:02.000Z',
      '  reason: read the answer: the answer holds no JSON object',
      '  labels: needs-triage, feature, domain:markdown',
      '  tokens: 1200 in, 300 out',
      '  duration: 0.0 s',
      '  newest proposal: triaged at 2026-12-30T10:00:01.000Z',
      '  proposal: type bug; domain markdown; concern none applies',
      '  evidence: none',
      '  tokens: 1200 in, 300 out',
      '  duration: 0.0 s',
      '  verdicts: labels overruled',
      '',
    ]);
  });

  it('hides no verdict behind a run that skips the ticket', async () => {
    // ARRANGE
    const subject = world({ answer: answer('bug') });
    subject.github.add(12, { author: 'stranger' });
    await subject.run(...WRITE);
    setLabels(subject, 'needs-triage', 'feature', 'domain:markdown');
    await subject.run(...ALL);
    // ACT
    const [actual] = await ticketsOf(subject);
    // ASSERT
    expect(actual).toMatchObject({ kind: 'skipped', decisions: [{ verdicts: { labels: 'overruled' } }] });
  });
});

describe('failure cases', () => {
  it('prints no control or bidirectional character, also with --json', async () => {
    // ARRANGE
    const subject = world();
    await subject.run(...WRITE);
    setLabels(subject, 'needs-triage', '\u202Eevil\u009B31m\u001B');
    // ACT
    const { out } = await subject.run('summary', '--json');
    // ASSERT
    const { tickets } = JSON.parse(out) as { tickets: { labels: string[] }[] };
    expect(out.trimEnd()).not.toMatch(/[\p{Cc}\p{Cf}]/u);
    expect(tickets[0]?.labels).toEqual(['needs-triage', ' evil 31m ']);
  });

  it('keeps the overruling of a label that is gone, and gives a later empty proposal of the field no verdict', async () => {
    // ARRANGE
    const subject = world({ concernStep: 2, answer: answer('bug', ['markdown'], ['security']) });
    await subject.run(...WRITE);
    setLabels(subject, 'needs-triage', 'bug', 'domain:markdown');
    subject.answerWith(answer('bug'));
    await subject.run(...WRITE);
    // ACT
    const [actual] = await ticketsOf(subject);
    // ASSERT
    expect(actual?.decisions.map(({ verdicts }) => verdicts.concern)).toEqual(['overruled', undefined]);
  });

  it('takes a label that lands after its write timed out for one of triage, not of the Maintainer', async () => {
    // ARRANGE
    const subject = world({ answer: answer('bug') });
    subject.github.stalled.add('issue edit');
    await subject.run(...WRITE);
    subject.github.stalled.clear();
    // ACT
    setLabels(subject, 'needs-triage', 'bug', 'domain:markdown');
    const landed = await verdictsOf(subject);
    setLabels(subject, 'needs-triage');
    await subject.run(...WRITE);
    const removed = await verdictsOf(subject);
    // ASSERT
    expect([landed, removed]).toEqual([['open'], ['unknown', 'open']]);
    expect(subject.github.tickets.get(12)?.labels).toEqual(['needs-triage', 'bug', 'domain:markdown']);
  });

  it('gives a dropped decision no verdict and shows the drop', async () => {
    // ARRANGE
    const subject = world({ during: (github) => void github.tickets.get(12)?.labels.push('feature') });
    await subject.run(...WRITE);
    // ACT
    const [actual] = await ticketsOf(subject);
    // ASSERT
    expect(actual).toMatchObject({ kind: 'dropped', decisions: [] });
  });

  it('shows a ticket whose only run ended before it was recorded', async () => {
    // ARRANGE
    const subject = world();
    subject.github.before.set('issue edit', () => new Promise(() => undefined));
    void subject.run(...WRITE);
    await new Promise((settled) => setTimeout(settled, 20));
    subject.github.before.clear();
    // ACT
    const [actual] = await ticketsOf(subject);
    const text = await subject.run('summary');
    // ASSERT
    expect(actual).toMatchObject({ kind: 'unfinished', unknownLabels: ['bug', 'domain:markdown'], decisions: [] });
    expect(text.out).toContain('  unknown whether triage set it: bug, domain:markdown\n');
  });

  it('gives neither verdict for a label that triage perhaps set and that is gone', async () => {
    // ARRANGE
    const subject = world();
    subject.github.lost.add('issue edit');
    subject.github.before.set('issue edit', () => subject.github.failures.add('issue view'));
    await subject.run(...WRITE);
    subject.github.before.clear();
    subject.github.failures.clear();
    // ACT
    const present = await verdictsOf(subject);
    setLabels(subject, 'needs-triage');
    const gone = await verdictsOf(subject);
    setLabels(subject, 'feature', 'domain:markdown');
    const replaced = await verdictsOf(subject);
    // ASSERT
    expect([present, gone, replaced]).toEqual([['open'], ['unknown'], ['unknown']]);
  });

  it('goes on when one ticket cannot be read', async () => {
    // ARRANGE
    const subject = world();
    subject.github.add(13);
    await subject.run(...ALL);
    subject.github.failures.add('issue view 12');
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect([actual.code, actual.err]).toEqual([0, 'issue summary: ticket 12: gh ended with code 1: HTTP 502\n']);
    expect(actual.out).toMatch(/Ticket 12: triaged[^]*labels: unknown[^]*Ticket 13: triaged[^]*labels: needs-triage/);
  });

  it('names a ticket that failed before its agent started', async () => {
    // ARRANGE
    const subject = world();
    subject.github.failures.add('api repos');
    await subject.run(...ALL);
    // ACT
    const [actual] = await ticketsOf(subject);
    // ASSERT
    expect(actual).toMatchObject({
      kind: 'failed',
      reasons: ['gh cannot tell whether maintainer may write: HTTP 502'],
    });
  });

  it.each(['zzz', '2026-13-01T00:00:00Z'])('names a record with the time %s as unreadable', async (time) => {
    // ARRANGE
    const subject = world();
    await subject.run('triage', '12');
    const forged = { ...subject.records()[0], time };
    subject.ports.fs.write(`${RECORDS}/forged.json` as AbsolutePath, JSON.stringify(forged));
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect(actual.out).toContain('forged.json: time: must be an ISO date and time');
  });
});

describe('edge cases', () => {
  it('judges a later "none" by its own rule when the Maintainer removed the label of triage', async () => {
    // ARRANGE
    const subject = world({ answer: answer('bug', ['markdown']) });
    await subject.run(...WRITE);
    setLabels(subject, 'needs-triage', 'bug');
    subject.answerWith(answer('bug', ['none']));
    const second = await subject.run(...WRITE);
    // ACT
    const waiting = await verdictsOf(subject);
    setLabels(subject, 'bug');
    const left = await verdictsOf(subject);
    // ASSERT
    expect([waiting, left]).toEqual([
      ['overruled', 'open'],
      ['overruled', 'confirmed'],
    ]);
    expect(`${second.out}${bodyOf(subject)}`).not.toContain('Overruled');
  });

  const SECURITY = ['security'];
  const PERFORMANCE = ['performance'];
  const BOTH = [...PERFORMANCE, ...SECURITY];

  interface Sequence {
    readonly runs: readonly (readonly string[])[];
    readonly kept?: readonly string[];
    readonly labels: readonly string[];
    readonly verdict: string | undefined;
  }

  const SEQUENCES: readonly (readonly [string, Sequence])[] = [
    ['proposes the removed label again', { runs: [SECURITY, SECURITY], labels: SECURITY, verdict: 'open' }],
    [
      'proposes it again beside the kept one',
      { runs: [BOTH, PERFORMANCE, BOTH], kept: PERFORMANCE, labels: PERFORMANCE, verdict: 'overruled' },
    ],
    [
      'proposes it again after a run that proposed nothing',
      { runs: [SECURITY, [], SECURITY], labels: SECURITY, verdict: 'open' },
    ],
    ['proposes another label', { runs: [SECURITY, PERFORMANCE], labels: PERFORMANCE, verdict: 'open' }],
    [
      'proposes another label after a run that proposed nothing',
      { runs: [SECURITY, [], PERFORMANCE], labels: PERFORMANCE, verdict: 'open' },
    ],
    [
      'proposes only the kept label',
      { runs: [BOTH, PERFORMANCE], kept: PERFORMANCE, labels: PERFORMANCE, verdict: 'open' },
    ],
    ['proposes nothing', { runs: [SECURITY, []], labels: [], verdict: undefined }],
    [
      'proposes nothing beside the kept one',
      { runs: [BOTH, []], kept: PERFORMANCE, labels: PERFORMANCE, verdict: undefined },
    ],
  ];

  it.each(SEQUENCES)('sets and judges the labels when a run %s', async (_name, sequence) => {
    // ARRANGE
    const { runs, kept = [], labels, verdict } = sequence;
    const [first = [], ...later] = runs;
    const subject = world({ concernStep: 2, answer: answer('bug', ['markdown'], first) });
    await subject.run(...WRITE);
    setLabels(subject, 'needs-triage', 'bug', 'domain:markdown', ...kept);
    // ACT
    for (const concern of later) {
      subject.answerWith(answer('bug', ['markdown'], concern));
      await subject.run(...WRITE);
    }
    // ASSERT
    const [actual] = await ticketsOf(subject);
    expect(actual?.decisions.at(-1)?.verdicts.concern).toBe(verdict);
    expect(subject.github.tickets.get(12)?.labels.slice(3)).toEqual(labels);
  });

  type AfterTheSecondRun = readonly [string, string[][], readonly string[]];

  const AFTER_THE_SECOND_RUN: readonly AfterTheSecondRun[] = [
    ['the ticket still waits', [], ['overruled', 'open']],
    ['the label was removed again and the ticket left', [['needs-triage'], []], ['overruled', 'overruled']],
    ['the ticket left with the label', [['bug']], ['overruled', 'confirmed']],
  ];

  it.each(AFTER_THE_SECOND_RUN)(
    'never confirms a removed label that triage set again, when %s',
    async (_name, acts, expected) => {
      // ARRANGE
      const subject = world({ answer: answer('bug', ['none']) });
      await subject.run(...WRITE);
      setLabels(subject, 'needs-triage');
      await subject.run(...WRITE);
      // ACT
      for (const labels of acts) setLabels(subject, ...labels);
      const actual = await verdictsOf(subject);
      // ASSERT
      expect(actual).toEqual(expected);
      expect(subject.github.writes.filter((write) => write === 'label 12 bug')).toHaveLength(2);
    },
  );

  it('takes a label that only a later decision set, and that is gone, for no word on an earlier one', async () => {
    // ARRANGE
    const subject = world({ answer: answer('bug', ['none']) });
    await subject.run(...WRITE);
    subject.answerWith(answer('bug', ['markdown']));
    await subject.run(...WRITE);
    // ACT
    setLabels(subject, 'needs-triage', 'bug');
    const verdicts = await verdictsOf(subject);
    // ASSERT
    expect(verdicts).toEqual(['open', 'overruled']);
  });

  it('shows a finished run instead of an older one that ended early', async () => {
    // ARRANGE
    const subject = world();
    subject.github.before.set('issue edit', () => new Promise(() => undefined));
    void subject.run(...WRITE);
    await new Promise((settled) => setTimeout(settled, 20));
    subject.github.before.clear();
    await subject.run(...WRITE);
    // ACT
    const [actual] = await ticketsOf(subject);
    // ASSERT
    expect(actual?.kind).toBe('triaged');
  });

  it('lists the tickets by number, not by the time of their runs', async () => {
    // ARRANGE
    const subject = world();
    subject.github.add(9);
    for (const ticket of ['12', '9']) await subject.run('triage', ticket);
    // ACT
    const { out } = await subject.run('summary', '--json');
    // ASSERT
    const { tickets } = JSON.parse(out) as { tickets: { ticket: string }[] };
    expect(tickets.map(({ ticket }) => ticket)).toEqual(['9', '12']);
  });

  it('orders the runs by time, whatever their files are called', async () => {
    // ARRANGE
    const subject = world({ labelsStep: 1, answer: answer('bug') });
    await subject.run('triage', '12');
    const [record] = subject.records();
    const later = { ...record, id: 'later', kind: 'failed', time: '2026-12-31T00:00:00.000Z', reasons: ['later'] };
    subject.ports.fs.write(`${RECORDS}/0.json` as AbsolutePath, JSON.stringify(later));
    // ACT
    const [actual] = await ticketsOf(subject);
    // ASSERT
    expect(actual?.reasons).toEqual(['later']);
  });

  it('takes nothing from another ticket: neither its decisions nor the labels that triage set on it', async () => {
    // ARRANGE
    const subject = world();
    subject.github.add(13);
    await subject.run('triage', '13', '--write');
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect((await ticketsOf(subject)).map(({ decisions }) => decisions.length)).toEqual([1, 1]);
    expect(subject.github.tickets.get(12)?.labels).toEqual(['needs-triage', 'bug', 'domain:markdown']);
  });
});
