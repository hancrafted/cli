import type { AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { ReplayResult } from './replay-result.types.ts';
import { answerWith, BUG_AFTER, BUG_BEFORE, evidenceOf, isAfter } from './testing/replay-set.pure.ts';
import { afterReplay, replay } from './testing/replay-world.impure.ts';
import type { Moment, Replayed } from './testing/replay-world.types.ts';

const ONE_AT_A_TIME = ['--clones', '/clones', '--model', 'm1', '--parallel', '1'];

const ONLY_THE_PLAIN = [...ONE_AT_A_TIME, '--only', 'case-02'];

const PLAIN_AFTER = 'd'.repeat(40);

const resultOf = (actual: Replayed) => JSON.parse(actual.textOf('.json')) as ReplayResult;

const runOf = (actual: Replayed, id: string) => resultOf(actual).results[id]?.agent;

const stoppedAt = (first: Replayed, now: Moment | undefined): Replayed => ({ ...first, textOf: () => now?.text ?? '' });

function firstMoment() {
  const seen: Moment[] = [];
  return { seen, beforeCheck: (_commit: string, now: Moment) => void seen.push(now) };
}

const NOT_YET = { result: 'not graded', reasons: ['not graded yet'], publicReasons: ['not graded yet'] };

describe('success cases', () => {
  it('stores the whole evidence of an answer before any check of it runs', async () => {
    // ARRANGE
    const evidence = {
      gone: { quote: 'markdown check', script: 'exit 20' },
      contradiction: { path: 'docs/a.md', quote: 'never', reason: 'r' },
    };
    const { seen, beforeCheck } = firstMoment();
    const files = { output: 'never', code: 0 };
    // ACT
    await replay({
      argv: ONLY_THE_PLAIN,
      evidence: () => evidenceOf(evidence),
      beforeCheck,
      fileInCommit: files.output,
    });
    // ASSERT
    expect(seen[0]?.result().results['case-02/old']?.agent).toEqual({
      kind: 'proposed',
      proposal: expect.anything() as unknown,
      evidence: evidenceOf(evidence),
      check: { old: NOT_YET, new: NOT_YET },
      gone: { old: NOT_YET },
      milliseconds: 2_000,
      usage: { inputTokens: 1_000, outputTokens: 50 },
    });
  });

  it('stores the raw text of an answer before it is judged', async () => {
    // ARRANGE
    const texts: string[] = [];
    const beforeWrite = (path: string, fs: { read: (file: never) => { kind: string; text?: string } }) => {
      if (path.endsWith('.json')) texts.push(fs.read(path as never).text ?? '');
    };
    // ACT
    await replay({ argv: ONLY_THE_PLAIN, beforeWrite });
    // ASSERT
    const kinds = texts.filter((text) => text !== '').map((text) => (JSON.parse(text) as ReplayResult).results);
    expect(kinds.map((results) => results['case-02/old']?.agent.kind).slice(0, 3)).toEqual([
      undefined,
      'answered',
      'proposed',
    ]);
  });

  it('keeps the raw text of a refused answer, without names of the machine', async () => {
    // ARRANGE
    const seed = { names: { homes: ['/home/someone'], host: 'box.local', user: 'someone' } };
    const output = String.raw`I looked at /home/someone/x and found "a\nsomeone"`;
    // ACT
    const actual = await replay({ argv: ONLY_THE_PLAIN, seed, answer: () => ({ output }) });
    // ASSERT
    expect(runOf(actual, 'case-02/old')).toMatchObject({
      kind: 'refused',
      answer: { output: String.raw`I looked at <home>/x and found "a\n<user>"` },
    });
  });

  it('grades with --continue what a stopped run had stored, without a second agent run for it', async () => {
    // ARRANGE
    const { seen, beforeCheck } = firstMoment();
    const first = await replay({ argv: ONLY_THE_PLAIN, beforeCheck });
    const answered = (seen[0]?.result().selected ?? []).filter((id) => seen[0]?.result().results[id] !== undefined);
    // ACT
    const actual = await afterReplay(stoppedAt(first, seen[0]), '--continue');
    // ASSERT
    expect(actual.tasks).toHaveLength(2 - answered.length);
    expect(actual.err.split('\n')[0]).toBe('issue score: 1 agent run and 1 grading to do');
    expect(resultOf(actual).results).toEqual(resultOf(first).results);
    expect(resultOf(actual).complete).toBe(true);
  });

  it('grades before it starts an agent, and needs no opt-in when only gradings are left', async () => {
    // ARRANGE
    const blind = (commit: string) => commit === PLAIN_AFTER;
    const first = await replay({ blind });
    const traits = { refusal: 'set EVALS_LIVE=1' };
    // ACT
    const actual = await afterReplay(first, '--continue', { traits });
    // ASSERT
    expect([first.code, actual.code, actual.tasks]).toEqual([1, 0, []]);
    expect([resultOf(first).complete, resultOf(actual).complete]).toEqual([false, true]);
    expect(first.err).toContain('issue score: 2 answers are stored and not graded; --continue grades them without an');
    expect(actual.err.split('\n')[0]).toBe('issue score: 0 agent runs and 2 gradings to do');
  });

  it('grades all stored answers before the first agent of --continue', async () => {
    // ARRANGE
    const events: string[] = [];
    const isLast = (task: AgentTask) => task.place.kind === 'isolated' && task.place.commit === PLAIN_AFTER;
    const failing = (task: AgentTask) => (isLast(task) ? { exitCode: 1, stderr: 'down' } : undefined);
    const first = await replay({ blind: () => true, evidence: () => evidenceOf(), failing });
    // ACT
    await afterReplay(first, '--continue', {
      beforeCheck: () => void events.push('check'),
      evidence: () => (events.push('agent'), evidenceOf()),
    });
    // ASSERT
    expect(events).toEqual([...Array.from({ length: 10 }, () => 'check'), 'agent', 'check', 'check']);
  });

  it('puts the names back into a stored script before it runs it', async () => {
    // ARRANGE
    const seed = { names: { homes: ['/home/someone'], host: 'box.local', user: 'test' } };
    const world = { argv: ONLY_THE_PLAIN, seed };
    const first = await replay({ ...world, blind: () => true });
    // ACT
    const actual = await afterReplay(first, '--continue', { seed });
    // ASSERT
    expect(first.textOf('.json')).toContain('<user> -e fixed');
    expect(actual.textOf('.json')).toContain('<user> -e fixed');
    expect(new Set(actual.asked.map(({ script }) => script.split(' ')[0]))).toEqual(new Set(['test']));
    expect(runOf(actual, 'case-02/old')).toMatchObject({ check: { old: { result: 'does not hold' } } });
  });
});

describe('failure cases', () => {
  it.each([
    ['the copy of an agent', (nth: number) => nth === 1],
    ['every copy', () => true],
  ])('loses no answer when %s cannot be removed, names the case and runs all others', async (_what, fails) => {
    // ARRANGE
    const beforeClose = (_commit: string, nth: number) => {
      if (fails(nth)) throw new Error('ENOTEMPTY');
    };
    // ACT
    const actual = await replay({ beforeClose, argv: ONE_AT_A_TIME });
    // ASSERT
    expect([actual.code, actual.tasks.length, resultOf(actual).complete]).toEqual([0, 6, true]);
    expect(actual.err).toContain('issue score: case-01/old-1: a copy could not be removed: ENOTEMPTY');
  });

  it('stores an answer as soon as the harness has it, also when the harness fails afterwards', async () => {
    // ARRANGE
    let onDisk = (): string => '';
    const atOnce: string[] = [];
    const beforeWrite = (path: string, fs: { read: (file: never) => { kind: string; text?: string } }) => {
      if (path.endsWith('.json')) onDisk = () => fs.read(path as never).text ?? '';
    };
    const answer = (task: AgentTask) => {
      const usage = { inputTokens: 7 };
      const [toolCalls, stderr] = [[], ''];
      const full = { toolCalls, stderr, usage, exitCode: 0, timedOut: false, milliseconds: 1 };
      task.ended?.({ ...full, output: answerWith(evidenceOf()) });
      atOnce.push((JSON.parse(onDisk()) as ReplayResult).results['case-02/old']?.agent.kind ?? 'nothing');
      throw new Error('the harness broke');
    };
    // ACT
    const actual = await replay({ answer, argv: ONLY_THE_PLAIN, beforeWrite });
    // ASSERT
    expect(atOnce[0]).toBe('answered');
    expect([actual.code, actual.tasks.length, resultOf(actual).complete]).toEqual([1, 2, true]);
    expect(runOf(actual, 'case-02/old')).toMatchObject({ kind: 'proposed', usage: { inputTokens: 7 } });
    expect(actual.err).toContain('issue score: case-02/old: after the answer: the harness broke');
  });

  it('says that an agent left its copy behind, and keeps the answer', async () => {
    // ARRANGE
    const leftBehind = 'ENOTEMPTY: iso-1';
    // ACT
    const actual = await replay({ leftBehind, argv: ONLY_THE_PLAIN });
    // ASSERT
    expect(runOf(actual, 'case-02/old')?.kind).toBe('proposed');
    expect(actual.err).toContain('issue score: case-02/old: a copy could not be removed: ENOTEMPTY: iso-1');
  });

  it('runs every other case when one commit cannot be prepared, and starts no agent for it', async () => {
    // ARRANGE
    const problem = (commit: string) => (commit === BUG_BEFORE ? 'npm: the network is down' : undefined);
    // ACT
    const actual = await replay({ problem, argv: ONE_AT_A_TIME });
    // ASSERT
    expect(actual.tasks).toHaveLength(3);
    expect(runOf(actual, 'case-01/old-1')).toEqual({
      kind: 'not-started',
      problems: ['prepare the copy: npm: the network is down'],
    });
    expect(runOf(actual, 'case-01/new')).toMatchObject({
      check: { old: { result: 'not graded', reasons: ['npm: the network is down'] }, new: { result: 'holds' } },
    });
    expect(runOf(actual, 'case-02/old')).toMatchObject({ check: { new: { result: 'holds' } } });
  });

  it('keeps an answer as not graded when its check cannot be started', async () => {
    // ARRANGE
    const beforeCheck = (commit: string) => {
      if (commit === BUG_BEFORE) throw new Error('No space left on device');
    };
    // ACT
    const first = await replay({ beforeCheck, argv: ONE_AT_A_TIME });
    const actual = await afterReplay(first, '--continue');
    // ASSERT
    expect(runOf(first, 'case-01/old-1')).toMatchObject({
      kind: 'proposed',
      check: { old: { result: 'not graded', reasons: ['No space left on device'] } },
    });
    expect([first.code, actual.code, actual.tasks]).toEqual([1, 0, []]);
  });

  it('keeps an answer as not judged when git cannot be asked, and judges it with --continue', async () => {
    // ARRANGE
    const evidence = () => evidenceOf({ wanted: { quote: 'a wanted line', source: 'docs/a.md' } });
    const world = { evidence, argv: ONLY_THE_PLAIN };
    // ACT
    const first = await replay({ ...world, gitDies: true });
    const actual = await afterReplay(first, '--continue', { fileInCommit: 'a wanted line' });
    // ASSERT
    expect(runOf(first, 'case-02/old')?.kind).toBe('answered');
    expect(first.out).toContain('0 of 0 judged, 1 not graded');
    expect(first.out).toContain('the answer is not judged: ` judge the answer: git was ended before it answered for');
    expect(actual.tasks).toEqual([]);
    expect(runOf(actual, 'case-02/old')).toMatchObject({ kind: 'proposed', check: { new: { result: 'holds' } } });
  });

  it.each([
    ['starts no further agent', 'case-01', 2],
    ['ends with an error', 'case-02', 2],
  ])('%s when the result of a grading cannot be written', async (_what, only, tasks) => {
    // ARRANGE
    let isBroken = false;
    const later = () => new Promise<void>((resolve) => setImmediate(resolve));
    const beforeCheck = async (commit: string) => {
      if (commit === PLAIN_AFTER) await later();
      isBroken = isAfter(commit);
    };
    const beforeWrite = () => {
      if (!isBroken) return;
      isBroken = false;
      throw new Error('ENOSPC');
    };
    const answer = async () => {
      if (only === 'case-01') for (let turn = 0; turn < 5; turn += 1) await later();
      return { output: answerWith(evidenceOf()) };
    };
    // ACT
    const actual = await replay({ beforeCheck, beforeWrite, answer, argv: [...ONE_AT_A_TIME, '--only', only] });
    // ASSERT
    expect([actual.code, actual.tasks.length]).toEqual([2, tasks]);
    expect(actual.err).toContain('cannot write the result');
  });

  it('starts no further agent when the result cannot be written', async () => {
    // ARRANGE
    let count = 0;
    const beforeWrite = (path: string) => {
      if (path.endsWith('.json') && !path.includes('.lock') && (count += 1) === 3) throw new Error('ENOSPC');
    };
    // ACT
    const actual = await replay({ beforeWrite, argv: ONE_AT_A_TIME });
    // ASSERT
    expect([actual.code, actual.tasks.length]).toEqual([2, 1]);
    expect(actual.err).toContain('cannot write the result');
  });
});

describe('edge cases', () => {
  it('leaves no copy open', async () => {
    // ARRANGE
    const counts = (events: readonly string[], what: string) => events.filter((event) => event.startsWith(what)).length;
    // ACT
    const { events } = await replay();
    // ASSERT
    expect([counts(events, 'open'), counts(events, 'close')]).toEqual([18, 18]);
  });

  it('does not run a stored script whose names cannot be put back', async () => {
    // ARRANGE
    const seed = { names: { homes: ['/home/someone'], host: 'box.local', user: 'someone' } };
    const script = "grep -q '<user>' someone && exit 10\nexit 20";
    const world = { argv: ONLY_THE_PLAIN, seed, evidence: () => evidenceOf({ check: { script, covers: 'c' } }) };
    // ACT
    const live = await replay(world);
    const first = await replay({ ...world, blind: () => true });
    const actual = await afterReplay(first, '--continue', { seed });
    // ASSERT
    expect(new Set(live.asked.map((each) => each.script))).toEqual(new Set([script]));
    expect([actual.code, actual.asked]).toEqual([1, []]);
    expect(actual.err).toContain('case-02/old: the names of this machine that were taken out of the stored text');
  });

  it('stores the result before the first agent starts', async () => {
    // ARRANGE
    const kept: string[] = [];
    const beforeWrite = (path: string) => void kept.push(path);
    // ACT
    await replay({
      beforeWrite,
      argv: ONLY_THE_PLAIN,
      evidence: () => (kept.push('agent'), evidenceOf()),
    });
    // ASSERT
    expect(kept.filter((each) => !each.includes('.lock'))[0]).toMatch(/\.json$/);
    expect(kept.indexOf('agent')).toBeGreaterThan(0);
  });

  it('grades every answer although each waits longer for its turn than the 10 minutes of a ticket', async () => {
    // ARRANGE
    const beforeCheck = async (_commit: string, { sleep }: Moment) => sleep(540_000);
    // ACT
    const actual = await replay({ beforeCheck, argv: ['--clones', '/clones', '--model', 'm1', '--parallel', '6'] });
    // ASSERT
    expect([actual.code, actual.asked.length]).toEqual([0, 12]);
  });

  it('takes the preparation out of the 10 minutes of the agent, as triage does', async () => {
    // ARRANGE
    const beforePrepare = ({ sleep }: Moment) => sleep(60_000);
    const evidence = () => evidenceOf({ check: { none: 'no command shows it' } });
    // ACT
    const actual = await replay({ beforePrepare, evidence, argv: ONLY_THE_PLAIN });
    // ASSERT
    expect(actual.tasks.map(({ timeoutMilliseconds }) => timeoutMilliseconds)).toEqual([540_000, 540_000]);
  });

  it('gives the agent the whole 10 minutes after a preparation that failed once', async () => {
    // ARRANGE
    const problem = (_commit: string, nth: number) => (nth === 1 ? 'the network is down' : undefined);
    // ACT
    const actual = await replay({ problem });
    // ASSERT
    expect(new Set(actual.tasks.map(({ timeoutMilliseconds }) => timeoutMilliseconds))).toEqual(new Set([600_000]));
    expect(actual.events.slice(0, 3)).not.toContain('check a');
  });

  it('closes a copy whose preparation failed before it prepares the next one', async () => {
    // ARRANGE
    const problem = (_commit: string, nth: number) => (nth === 1 ? 'the network is down' : undefined);
    // ACT
    const actual = await replay({ problem, argv: ONLY_THE_PLAIN });
    // ASSERT
    expect(actual.events.slice(0, 4)).toEqual(['open c', 'close c', 'open c', 'close c']);
  });

  it('gives the bug its three runs on the old code only', async () => {
    // ARRANGE
    const expected = [false, false, false, true];
    // ACT
    const actual = await replay({ argv: [...ONE_AT_A_TIME, '--only', 'case-01'] });
    // ASSERT
    expect(actual.tasks.map(({ place }) => place.kind === 'isolated' && isAfter(place.commit))).toEqual(expected);
    expect(actual.tasks.at(-1)?.place).toMatchObject({ commit: BUG_AFTER });
  });
});
