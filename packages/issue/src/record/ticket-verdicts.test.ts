import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { triageWorld } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';
import { decisionStore } from './decision-store.impure.ts';
import { ticketVerdicts } from './ticket-verdicts.pure.ts';

const config = evidenceDocument(configDocument()) as unknown as TriageConfig;

const FIRST: WorldChanges = { model: false, moving: { step: 1 }, evidence: { run: () => ({ exitCode: 10 }) } };

const AGAIN = ['triage', '--all', '--write', '--again'];

const verdictsAfter = async (change: WorldChanges, ...flags: readonly string[]) => {
  const subject = triageWorld({ memoryPorts, memoryAgentHarness, memoryCheckWorkshop }, FIRST);
  await subject.run(...AGAIN);
  subject.configure(change);
  await subject.run(...AGAIN, ...flags);
  const records = decisionStore(subject.ports, 'octocat/tools').read();
  return ticketVerdicts({ config, records, id: '12' });
};

const versionsOf = async (...given: Parameters<typeof verdictsAfter>) =>
  new Set((await verdictsAfter(...given)).map(({ version }) => JSON.stringify(version))).size;

const withNewMeaning = (document: ReturnType<typeof configDocument>) => {
  const { type } = document.fields;
  return { ...document, fields: { ...document.fields, type: { ...type, meaning: 'another meaning' } } };
};

describe('success cases', () => {
  it('gives for each decision the ticket, the part, the version and the time', async () => {
    // ARRANGE
    const [first] = await verdictsAfter({});
    // ACT
    const actual = first;
    // ASSERT
    const { version, ...rest } = actual ?? {};
    expect(rest).toMatchObject({ ticket: '12', part: 'labels', time: '2026-12-30T10:00:01.000Z', verdict: 'unknown' });
    expect(Object.keys(version ?? {})).toEqual(['agent', 'model', 'effort', 'skillHash', 'fieldsHash']);
  });

  it('keeps the version when only the step and since change', async () => {
    // ARRANGE
    const change = { moving: { step: 2, since: '2026-12-30T10:00:01Z' }, labelsStep: 2 } as const;
    // ACT
    const actual = await versionsOf(change);
    // ASSERT
    expect(actual).toBe(1);
  });
});

describe('failure cases', () => {
  it.each<[string, WorldChanges, readonly string[]]>([
    ['the agent', {}, ['--agent', 'claude']],
    ['the model', {}, ['--model', 'other']],
    ['the effort', {}, ['--effort', 'high']],
    ['the fields', { tweak: withNewMeaning }, []],
  ])('gives another version when %s changes', async (_name, change, flags) => {
    // ARRANGE
    const given = change;
    // ACT
    const actual = await versionsOf(given, ...flags);
    // ASSERT
    expect(actual).toBe(2);
  });
});

describe('edge cases', () => {
  it.each([
    [['bug'], true],
    [[], false],
    ['unknown' as const, true],
  ])('says for the written labels %o whether the decision perhaps set one itself', async (labels, expected) => {
    // ARRANGE
    const subject = triageWorld({ memoryPorts, memoryAgentHarness, memoryCheckWorkshop }, FIRST);
    await subject.run(...AGAIN);
    const { decisions, ...rest } = decisionStore(subject.ports, 'octocat/tools').read();
    const records = {
      ...rest,
      decisions: decisions.map((each) => ({ ...each, written: { ...each.written, labels } })),
    };
    // ACT
    const actual = ticketVerdicts({ config, records, id: '12' }).find(({ part }) => part === 'labels');
    // ASSERT
    expect(actual?.setLabels).toBe(expected);
  });

  it('gives the version of a move whose run left no decision', async () => {
    // ARRANGE
    const version = { agent: 'copilot', model: null, effort: null, skillHash: 'skill' };
    const at = '2026-12-30T10:00:00Z';
    const move = { to: 'done', guard: 'solved', at, version, begun: true } as const;
    const records = {
      decisions: [],
      intents: [{ id: 'one', time: at, ticket: '12', labels: [], move }],
      unreadable: [],
    };
    // ACT
    const actual = ticketVerdicts({ config, records, id: '12' });
    // ASSERT
    const rest = { part: 'closing', time: at, verdict: 'unknown', why: 'the tracker was not read' };
    expect(actual).toEqual([{ decision: 'one', ticket: '12', version, ...rest }]);
  });
});
