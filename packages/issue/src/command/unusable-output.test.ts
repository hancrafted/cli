import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { CHECK_SCRIPT, evidenceAnswer, GONE_SCRIPT } from '../fixtures/evidence-fixtures.pure.ts';
import { triageWorld } from '../fixtures/triage-world.impure.ts';
import type { EvidenceWorld } from '../fixtures/triage-world.types.ts';

const TRIAGE = ['triage', '12', '--write'];

const OUTPUT = 'TOKEN=made-up-1';

const REFUSAL = 'file-read-data /private/made-up-2 (cat)';

const FORBIDDEN = 'shows something forbidden while the script ran';

const REFUSED: EvidenceWorld = { run: () => ({ exitCode: 77, output: OUTPUT, refusals: [REFUSAL] }) };

const gone = { quote: 'markdown check', script: GONE_SCRIPT };

const world = (evidence: EvidenceWorld, step: 1 | 2 = 2) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { labelsStep: 2, moving: { step }, evidence, answer: evidenceAnswer({ gone }) },
  );

type Subject = ReturnType<typeof world>;

const WAYS: Readonly<Record<string, (subject: Subject) => Promise<string>>> = {
  'the record on disk': async (subject) => {
    await subject.run(...TRIAGE);
    return JSON.stringify([subject.records(), subject.intents()]);
  },
  'the terminal': async (subject) => {
    const { out, err } = await subject.run(...TRIAGE);
    return `${out}${err}`;
  },
  '--json': async (subject) => (await subject.run(...TRIAGE, '--json')).out,
  'the comment on GitHub': async (subject) => {
    await subject.run(...TRIAGE);
    return subject.github.tickets.get(12)?.comments[0]?.body ?? '';
  },
  'the summary': async (subject) => {
    await subject.run(...TRIAGE);
    return (await subject.run('summary')).out;
  },
  'the summary as JSON': async (subject) => {
    await subject.run(...TRIAGE);
    return (await subject.run('summary', '--json')).out;
  },
  'the message to the next agent': async (subject) => {
    await subject.run(...TRIAGE);
    await subject.run(...TRIAGE);
    return subject.tasks()[1]?.message ?? '';
  },
};

const each = Object.entries(WAYS);

const KINDS: Readonly<Record<string, EvidenceWorld>> = {
  'was refused something': REFUSED,
  'ended with two codes': { run: (_script, turn) => ({ exitCode: turn === 1 ? 10 : 20, output: OUTPUT }) },
  'took too long': { run: () => ({ exitCode: null, timedOut: true, output: OUTPUT }) },
  'ended with another code': { run: () => ({ exitCode: 1, output: OUTPUT }) },
};

describe('success cases', () => {
  it.each(each.slice(0, 4))('shows the output of a trusted check in %s', async (_name, way) => {
    // ARRANGE
    const subject = world({ run: () => ({ exitCode: 10, output: OUTPUT }) });
    // ACT
    const actual = await way(subject);
    // ASSERT
    expect(actual).toContain(OUTPUT);
  });
});

describe('failure cases', () => {
  it.each(
    each.flatMap(([name, way]) => Object.entries(KINDS).map(([kind, evidence]) => ({ name, way, kind, evidence }))),
  )('keeps the output of a check that $kind out of $name', async ({ way, evidence }) => {
    // ARRANGE
    const subject = world(evidence);
    // ACT
    const actual = await way(subject);
    // ASSERT
    expect(actual).not.toBe('');
    expect(actual).not.toContain(OUTPUT);
  });

  it.each(each.slice(0, 3))('says in %s what the check was refused', async (_name, way) => {
    // ARRANGE
    const subject = world(REFUSED);
    // ACT
    const actual = await way(subject);
    // ASSERT
    expect(actual).toContain(REFUSAL);
  });

  it('publishes that the log shows something forbidden, without a text or a code that the script chose', async () => {
    // ARRANGE
    const subject = world(REFUSED);
    const ticketHash = /<!-- ticketHash \S+ -->/;
    // ACT
    const actual = await WAYS['the comment on GitHub']?.(subject);
    // ASSERT
    expect(actual?.split(FORBIDDEN)).toHaveLength(3);
    expect(actual).toContain(CHECK_SCRIPT.replace('\n', '\n> '));
    expect(actual?.replace(ticketHash, '')).not.toMatch(/made-up|77/);
  });
});

describe('edge cases', () => {
  it('keeps the output of a trusted check out of the message to the next agent', async () => {
    // ARRANGE
    const subject = world({ run: () => ({ exitCode: 20, output: OUTPUT }) }, 1);
    // ACT
    const actual = await WAYS['the message to the next agent']?.(subject);
    // ASSERT
    expect(actual).toContain('# Triage');
    expect(actual).not.toContain(OUTPUT);
  });
});
