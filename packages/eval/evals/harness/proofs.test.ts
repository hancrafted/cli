import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { under } from './absolute.pure.ts';
import { parseRound, type ProofFile } from './proof.pure.ts';
import { type ProofStore, type ProvableCase, proofStore, suiteProofFailures } from './proof.ts';
import { fixtureFailures } from './testing/fixture-claims.impure.ts';
import { hostPorts } from './testing/host-ports.ts';

const ports = hostPorts({});
const { fs } = ports;
const skills = path.join(import.meta.dirname, '../skills') as AbsolutePath;
const refine = path.resolve(import.meta.dirname, '../../../../evals/skills/refine') as AbsolutePath;
const smoke = path.join(import.meta.dirname, 'smoke') as AbsolutePath;
const folders = [
  smoke,
  refine,
  ...readdirSync(skills, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => under(skills, name)),
];

const suites = folders.flatMap((folder) => {
  const cases = under(folder, 'cases');
  return existsSync(cases) ? readdirSync(cases).map((suite) => ({ folder, suite })) : [];
});

describe('success cases', () => {
  it.each(suites)(
    '$folder/$suite: every grader accepts the good round and at least one rejects the bad round',
    async ({ folder, suite }) => {
      // ARRANGE
      const file = under(folder, 'cases', suite, `${suite}.json`);
      const cases = JSON.parse(readFileSync(file, 'utf8')) as ProvableCase[];
      const store = proofStore(fs, folder, suite);

      // ACT
      const failures = await suiteProofFailures(folder, cases, store);

      // ASSERT
      expect(failures).toEqual([]);
    },
  );

  it.each(folders)('%s: every fixture claim holds', async (folder) => {
    // ARRANGE
    const expected: string[] = [];

    // ACT
    const failures = await fixtureFailures(folder, ports);

    // ASSERT
    expect(failures).toEqual(expected);
  });
});

describe('failure cases', () => {
  const named = (id: string, testCase: ProvableCase): ProvableCase => ({ metadata: { id }, ...testCase });
  const askingCase = (id: string): ProvableCase =>
    named(id, {
      assert: [{ type: 'javascript', value: 'file://graders/code/asks-workflow/grade.ts' }],
    });
  const workflowRound =
    '❓ **C1 · What kind of work is this Source?**\n\n1. Feature: a new behaviour for users.\n2. Change Request: a behaviour that works today changes.\n3. Bug: something that worked is wrong.\n';
  const storeOf = (rounds: Record<string, string>, proof: ProofFile): ProofStore => ({
    proof,
    files: Object.keys(rounds),
    read: (name) => parseRound(name, rounds[name] ?? ''),
  });

  const dispatch = named('WF02', {
    assert: [
      {
        type: 'javascript',
        value: 'file://graders/code/workflow-dispatch-names-model/grade.ts',
        config: { expected: 'haiku' },
      },
    ],
  });

  it('rejects a known-good round when a metadata grader could not observe the tool calls', async () => {
    // ARRANGE
    const round = (toolCallsObserved: boolean) => JSON.stringify({ metadata: { toolCallsObserved, toolCalls: [] } });
    const store = storeOf(
      { 'good.json': round(false), 'bad.json': round(true) },
      { WF02: { good: 'good.json', bad: 'bad.json' } },
    );
    const expected = 'did not grade the known-good round good.json';

    // ACT
    const failures = await suiteProofFailures(refine, [dispatch], store);

    // ASSERT
    expect(failures).toEqual([expect.stringContaining(expected)]);
  });

  it('runs deeply grouped file graders and requires their proof even without a top-level grader', async () => {
    // ARRANGE
    const group = { type: 'assert-set', assert: askingCase('CAL01').assert };
    const grouped = named('CAL01', { assert: [{ type: 'assert-set', assert: [group] }] });
    const store = storeOf({ good: workflowRound, bad: workflowRound }, { CAL01: { good: 'good', bad: 'bad' } });
    const missing = 'CAL01 has a code grader and no proof entry';
    const wrong = 'CAL01: no code grader fails the known-bad round bad';

    // ACT
    const absent = await suiteProofFailures(refine, [grouped], storeOf({}, {}));
    const accepted = await suiteProofFailures(refine, [grouped], store);

    // ASSERT
    expect(absent).toEqual([missing]);
    expect(accepted).toEqual([wrong]);
  });

  it('flags a known-good round that a code grader of the case fails', async () => {
    // ARRANGE
    const store = storeOf(
      { 'CAL01.good.md': 'Nothing asked.\n', 'CAL01.bad.md': 'Nothing asked.\n' },
      { CAL01: { good: 'CAL01.good.md', bad: 'CAL01.bad.md' } },
    );

    // ACT
    const failures = await suiteProofFailures(refine, [askingCase('CAL01')], store);

    // ASSERT
    expect(failures).toEqual([
      expect.stringContaining('CAL01: graders/code/asks-workflow/grade.ts fails the known-good round CAL01.good.md'),
    ]);
  });

  it('flags a known-bad round that every code grader of the case passes', async () => {
    // ARRANGE
    const store = storeOf(
      { 'CAL01.good.md': workflowRound, 'CAL01.bad.md': workflowRound },
      { CAL01: { good: 'CAL01.good.md', bad: 'CAL01.bad.md' } },
    );

    // ACT
    const failures = await suiteProofFailures(refine, [askingCase('CAL01')], store);

    // ASSERT
    expect(failures).toEqual(['CAL01: no code grader fails the known-bad round CAL01.bad.md']);
  });

  it('accepts a known-bad round that only one of two code graders fails', async () => {
    // ARRANGE
    const salted: ProvableCase = named('CAL01', {
      assert: [
        { type: 'javascript', value: 'file://graders/code/asks-workflow/grade.ts' },
        {
          type: 'javascript',
          value: 'file://../../harness/graders/code/ends-with-line-containing/grade.ts',
          config: { text: '🧂' },
        },
      ],
    });
    const store = storeOf(
      { 'CAL01.good.md': `${workflowRound}\n🧂\n`, 'CAL01.bad.md': workflowRound },
      { CAL01: { good: 'CAL01.good.md', bad: 'CAL01.bad.md' } },
    );

    // ACT
    const failures = await suiteProofFailures(refine, [salted], store);

    // ASSERT
    expect(failures).toEqual([]);
  });

  it('hands a json round its run metadata, so a metadata grader is proven too', async () => {
    // ARRANGE
    const round = (model: string): string =>
      JSON.stringify({
        output: 'done',
        metadata: { toolCallsObserved: true, toolCalls: [{ name: 'Agent', input: { model } }] },
      });
    const store = storeOf(
      { 'WF02.good.json': round('haiku'), 'WF02.bad.json': round('opus') },
      { WF02: { good: 'WF02.good.json', bad: 'WF02.bad.json' } },
    );

    // ACT
    const failures = await suiteProofFailures(refine, [dispatch], store);

    // ASSERT
    expect(failures).toEqual([]);
  });

  it('flags a case with a code grader and no proof entry', async () => {
    // ARRANGE
    const store = storeOf({}, {});
    const expected = ['CAL01 has a code grader and no proof entry'];

    // ACT
    const failures = await suiteProofFailures(refine, [askingCase('CAL01')], store);

    // ASSERT
    expect(failures).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('discovers the reference skill, setup and smoke proofs independently of fixture claims', () => {
    // ARRANGE
    const expected = [
      [refine, 'calibration', 'CAL01'],
      [under(skills, 'hancrafted-setup'), 'adopt', 'ADO01'],
      [smoke, 'echo', 'ECHO01'],
    ];

    // ACT
    const ids = suites.flatMap(({ folder, suite }) =>
      Object.keys(proofStore(fs, folder, suite).proof).map((id) => [folder, suite, id]),
    );

    // ASSERT
    expect(ids).toEqual(expect.arrayContaining(expected));
  });
});
