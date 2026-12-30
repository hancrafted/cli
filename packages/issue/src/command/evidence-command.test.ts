import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import {
  CHECK_SCRIPT,
  DECISION_FILE,
  DECISION_LINE,
  evidenceAnswer,
  GONE_SCRIPT,
} from '../fixtures/evidence-fixtures.pure.ts';
import { COMMIT, triageWorld } from '../fixtures/triage-world.impure.ts';
import type { EvidenceWorld, WorldChanges } from '../fixtures/triage-world.types.ts';

const world = (evidence: EvidenceWorld = {}, changes: WorldChanges = {}) =>
  triageWorld({ memoryPorts, memoryAgentHarness, memoryCheckWorkshop }, { evidence, ...changes });

const codes = (check: number, gone = 20): EvidenceWorld => ({
  run: (script) => ({ exitCode: script === GONE_SCRIPT ? gone : check, output: `ran ${script.slice(0, 7)}` }),
});

const triaged = async (subject: ReturnType<typeof world>) => {
  const actual = await subject.run('triage', '12', '--json');
  const printed = JSON.parse(actual.out || '{}') as {
    finding?: { conclusion: string; state: string; unmet: string[]; check: { result: string; reasons: string[] } };
    problems?: string[];
  };
  return { ...actual, printed };
};

const gone = { quote: 'markdown check', script: GONE_SCRIPT };

describe('success cases', () => {
  it('proposes to close a ticket whose check passes as done, and shows the check and its output', async () => {
    // ARRANGE
    const subject = world(codes(10));
    // ACT
    const actual = await subject.run('triage', '12');
    // ASSERT
    expect(actual.out).toContain('Proposed state: done (solved)\n  check: solved, exit code 10\n');
    expect(actual.out).toContain('  check script:\n    test -e done && exit 10\n    exit 20\n');
    expect(actual.out).toContain('  check output:\n    ran test -e\n');
  });

  it('proposes no longer applicable with the quote that names the thing and the script that shows it gone', async () => {
    // ARRANGE
    const subject = world(codes(20, 10), { answer: evidenceAnswer({ gone }) });
    // ACT
    const actual = await subject.run('triage', '12');
    // ASSERT
    expect(actual.out).toContain('Proposed state: no-longer-applicable (gone)');
    expect(actual.out).toContain('  gone quote: "markdown check"\n  gone: gone, exit code 10\n');
  });

  it('proposes ready for a bug that meets every condition, with the check, the wanted line and the revert', async () => {
    // ARRANGE
    const subject = world();
    // ACT
    const actual = await subject.run('triage', '12');
    // ASSERT
    expect(actual.out).toContain('Proposed state: ready-for-agent (ready)');
    expect(actual.out).toContain(
      '  wanted: "the link is dead" (ticket)\n  easy to revert: yes, one commit in the check\n',
    );
  });

  it('quotes the line of a decision that the wanted behaviour contradicts, and proposes no ready', async () => {
    // ARRANGE
    const contradiction = { path: DECISION_FILE, quote: DECISION_LINE, reason: 'it would fetch' };
    const subject = world({}, { answer: evidenceAnswer({ contradiction }) });
    // ACT
    const actual = await subject.run('triage', '12');
    // ASSERT
    expect(actual.out).toContain('Proposed state: needs-refinement (otherwise)');
    expect(actual.out).toContain('  not ready: the wanted behaviour contradicts a decision\n');
    expect(actual.out).toContain(`  contradicts: "${DECISION_LINE}" (${DECISION_FILE})\n`);
  });

  it('prepares the commit once, gives the agent that copy and closes it after the checks', async () => {
    // ARRANGE
    const subject = world();
    // ACT
    await subject.run('triage', '12');
    // ASSERT
    expect(subject.checkWorkshop.preparations()).toEqual([
      { place: { repository: '/project', commit: COMMIT }, commands: ['npm ci'] },
    ]);
    expect(subject.tasks()[0]?.place).toMatchObject({ kind: 'isolated', preparedCopy: '/prepared-1' });
    expect([subject.checkWorkshop.scripts(), subject.checkWorkshop.openPreparations()]).toEqual([[CHECK_SCRIPT], 0]);
  });

  it('records the evidence, the results and the conclusion', async () => {
    // ARRANGE
    const subject = world(codes(10));
    // ACT
    await subject.run('triage', '12');
    // ASSERT
    expect(subject.records()[0]?.finding).toMatchObject({
      conclusion: 'solved',
      state: 'done',
      commit: COMMIT,
      check: { result: 'solved', exitCode: 10 },
      evidence: { check: { script: CHECK_SCRIPT } },
    });
  });
});

describe('failure cases', () => {
  it.each([
    ['takes too long', { timedOut: true, exitCode: null }],
    ['is refused something', { exitCode: 20, refusals: ['network-outbound /private/var/run/mDNSResponder (curl)'] }],
    ['ends with 0', { exitCode: 0 }],
    ['ends with 1', { exitCode: 1 }],
  ])('counts a check that %s as no usable check', async (_name, run) => {
    // ARRANGE
    const subject = world({ run: () => run });
    // ACT
    const { printed } = await triaged(subject);
    // ASSERT
    expect(printed.finding).toMatchObject({
      conclusion: 'otherwise',
      unmet: ['the check is not usable'],
      check: { result: 'unusable' },
    });
  });

  it('counts two different results as no usable check', async () => {
    // ARRANGE
    const subject = world({ run: (_script, turn) => ({ exitCode: turn === 1 ? 10 : 20 }) });
    // ACT
    const { printed } = await triaged(subject);
    // ASSERT
    expect(printed.finding?.check.result).toBe('unusable');
  });

  it('names each condition that is not met', async () => {
    // ARRANGE
    const evidence = { check: { none: 'nothing to run' }, revert: { easy: false, reason: 'data' } };
    const answer = { ...evidenceAnswer(), evidence };
    // ACT
    const { printed } = await triaged(world({}, { answer }));
    // ASSERT
    expect(printed.finding?.unmet).toEqual([
      'there is no check',
      'no document and no line of the ticket says the wanted behaviour',
      'the change is not easy to revert',
    ]);
  });

  it('does not make a ticket ready that the Maintainer gave another type, or one that carries security', async () => {
    // ARRANGE
    const typed = world();
    const secure = world();
    typed.github.add(12, { labels: ['needs-triage', 'feature'] });
    secure.github.add(12, { labels: ['needs-triage', 'security'] });
    // ACT
    const actual = [await triaged(typed), await triaged(secure)];
    // ASSERT
    expect(actual.map(({ printed }) => printed.finding?.unmet)).toEqual([
      ['the ticket is not a bug'],
      ['the ticket or the proposal says security'],
    ]);
  });

  it('does not make a ticket ready that says security under the prefix of its field, or in the proposal', async () => {
    // ARRANGE
    const tweak: WorldChanges['tweak'] = (document) => ({
      ...document,
      fields: { ...document.fields, concern: { ...document.fields.concern, labelPrefix: 'concern:' } },
    });
    const { fields } = evidenceAnswer();
    const [concern] = fields.concern;
    const proposing = { ...evidenceAnswer(), fields: { ...fields, concern: [{ ...concern, value: 'security' }] } };
    const prefixed = world({}, { tweak });
    const proposed = world({}, { answer: proposing });
    prefixed.github.add(12, { labels: ['needs-triage', 'Concern:Security'] });
    // ACT
    const actual = [await triaged(prefixed), await triaged(proposed)];
    // ASSERT
    expect(actual.map(({ printed }) => printed.finding?.unmet)).toEqual([
      ['the ticket or the proposal says security'],
      ['the ticket or the proposal says security'],
    ]);
  });

  it('sees another type of the Maintainer under the prefix of the field', async () => {
    // ARRANGE
    const tweak: WorldChanges['tweak'] = (document) => ({
      ...document,
      fields: { ...document.fields, type: { ...document.fields.type, labelPrefix: 'type:' } },
    });
    const subject = world({}, { tweak });
    subject.github.add(12, { labels: ['needs-triage', 'type:feature'] });
    // ACT
    const { printed } = await triaged(subject);
    // ASSERT
    expect(printed.finding?.unmet).toEqual(['the ticket is not a bug']);
  });

  it('does not make a bug ready whose gone script broke', async () => {
    // ARRANGE
    const subject = world(codes(20, 1), { answer: evidenceAnswer({ gone }) });
    // ACT
    const { printed } = await triaged(subject);
    // ASSERT
    expect(printed.finding).toMatchObject({
      conclusion: 'otherwise',
      unmet: ['the script that looks whether the thing is gone is not usable'],
    });
  });

  it.each([
    ['an answer without evidence', {}, 'validate the proposal: answer.evidence: missing'],
    ['a state from the agent', { state: 'done' }, 'validate the proposal: answer: unknown key "state"'],
  ])('refuses %s and runs no check', async (_name, extra, problem) => {
    // ARRANGE
    const { evidence, ...labels } = evidenceAnswer();
    const answer = 'state' in extra ? { ...labels, evidence, ...extra } : labels;
    const subject = world({}, { answer });
    // ACT
    const { printed, code } = await triaged(subject);
    // ASSERT
    expect([code, printed.problems]).toEqual([1, [problem]]);
    expect([subject.checkWorkshop.scripts(), subject.checkWorkshop.openPreparations()]).toEqual([[], 0]);
  });

  it('starts no agent when the copy cannot be prepared, and closes it', async () => {
    // ARRANGE
    const subject = world({ problem: 'npm ci ended with code 1' });
    // ACT
    const actual = await subject.run('triage', '12');
    // ASSERT
    expect([actual.code, actual.err]).toEqual([1, 'issue triage: prepare the copy: npm ci ended with code 1\n']);
    expect([subject.tasks(), subject.checkWorkshop.openPreparations()]).toEqual([[], 0]);
  });
});

describe('edge cases', () => {
  it('asks for no evidence with a config in which no state says when', async () => {
    // ARRANGE
    const subject = triageWorld({ memoryPorts, memoryAgentHarness, memoryCheckWorkshop });
    // ACT
    await subject.run('triage', '12');
    // ASSERT
    expect([subject.checkWorkshop.preparations(), subject.tasks()[0]?.message.includes('# Evidence')]).toEqual([
      [],
      false,
    ]);
  });

  it('runs no check when the 10 minutes are over', async () => {
    // ARRANGE
    const ran: string[] = [];
    const run = (script: string) => {
      ran.push(script);
      return { exitCode: 10 };
    };
    const subject = world({ run }, { during: (_github, spend) => spend(11 * 60_000) });
    // ACT
    const actual = await subject.run('triage', '12');
    // ASSERT
    expect([actual.code, ran]).toEqual([1, []]);
    expect(actual.err).toContain('the checks did not end within the 10 minutes of the ticket');
  });
});
