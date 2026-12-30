import type { AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { scoreSet } from '../fixtures/score-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import {
  KEY,
  RIGHT,
  titleIn,
  score,
  lines,
  titlesOf,
  resultOf,
  fileOf,
  after,
  configThatWrites,
  failing,
  noQuota,
  answersTo,
  jevStandIn,
  otherMeaning,
  correct,
  SET_BLOB,
} from './testing/score-world.impure.ts';
import type { World } from './testing/score-world.types.ts';

describe('success cases', () => {
  it('asks for labels only, with the same message and hashes, when a state of the config says when', async () => {
    // ARRANGE
    const config = evidenceDocument(configDocument());
    // ACT
    const [plain, asking] = await Promise.all([score(), score({ config })]);
    // ASSERT
    const read = (actual: Awaited<ReturnType<typeof score>>) => {
      const { hashes, results } = resultOf(actual) as { hashes: object; results: object };
      return { code: actual.code, tasks: actual.tasks, hashes, results };
    };
    expect(read(asking)).toEqual(read(plain));
  });

  it('continues a result, and calls nothing different, when only what triage may write changed', async () => {
    // ARRANGE
    const first = await score({ answer: failing(noQuota, 'Add an option') });
    // ACT
    const actual = await after(first, '--continue', { config: configThatWrites() });
    // ASSERT
    expect([actual.code, titlesOf(actual)]).toEqual([0, ['Add an option']]);
    expect(actual.out).not.toContain('Not the same as today');
  });

  it('continues a result that was stored before results held what the agent read', async () => {
    // ARRANGE
    const first = await score({ answer: failing(noQuota, 'Add an option') });
    const { ticketHashes: _ticketHashes, ...older } = resultOf(first) as Record<string, unknown>;
    // ACT
    const actual = await after(first, '--continue', { files: { [fileOf(first)]: JSON.stringify(older) } });
    // ASSERT
    expect([actual.code, titlesOf(actual)]).toEqual([0, ['Add an option']]);
  });

  it('asks Jev in a step of its own that starts no agent, and adds the answers to the result', async () => {
    // ARRANGE
    const jev = jevStandIn();
    const first = await score();
    const expected = {
      url: 'https://router.requesty.ai/v1/systemone',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    };
    const answers = { 'case-01': { labels: { type: ['bug'], domain: ['markdown'], concern: [] } } };
    // ACT
    const actual = await after(first, '--jev', { apiKey: `${KEY}\n`, fetch: jev.fetch });
    // ASSERT
    expect([actual.code, actual.tasks, jev.asked.length]).toEqual([0, [], 4]);
    expect(jev.asked[0]).toMatchObject(expected);
    expect(resultOf(actual)).toMatchObject({
      ...(resultOf(first) as object),
      jev: { at: '2026-12-30T10:00:00.000Z', model: 'typesafe/jev-1.14.0', answers },
    });
    expect(lines(actual.out)).toContain('| type | Jev | 2 of 4 | 2 of 4 | 3 of 4 | no |');
  });

  it('computes the cost of Jev from the input tokens and says for how many cases it knows them', async () => {
    // ARRANGE
    const jev = jevStandIn(({ body }, count) =>
      Response.json({ answers: answersTo(body), ...(count === 1 ? {} : { usage: { input_tokens: 1_000_000 } }) }),
    );
    const expected =
      '0.132300 dollars for the 3 of 4 cases with a usage, computed from 0.042 dollars per million input tokens plus 5%';
    // ACT
    const actual = await after(await score(), '--jev', { apiKey: KEY, fetch: jev.fetch });
    // ASSERT
    expect(actual.out).toContain(expected);
  });

  it('applies the corrections of today to a stored result without starting an agent', async () => {
    // ARRANGE
    const first = await score();
    const corrections = [correct('case-01', 'domain', 'slots'), correct('case-04', 'domain', 'slots')];
    // ACT
    const actual = await after(first, '--rescore', { corrections, live: false, traits: { refusal: 'no' } });
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([1, []]);
    expect(lines(actual.out)).toContain('| domain | agent | 4 of 4 | 2 of 4 | 3 of 4 | no |');
  });

  it('continues a result with only the cases that have no answer because the run itself failed', async () => {
    // ARRANGE
    const outage = failing(noQuota, 'Tidy the workflow');
    const refused = () => ({ output: 'I cannot decide.' });
    const answer = (task: AgentTask) => (titleIn(task.message) === 'Add an option' ? refused() : outage(task));
    const first = await score({
      argv: ['--model', 'claude-opus-5-5', '--effort', 'high'],
      traits: { efforts: ['high'] },
      answer,
    });
    const expected = 'Run again after a failure of the run itself: 1 case.';
    // ACT
    const actual = await after(first, '--continue');
    // ASSERT
    expect([titlesOf(actual), actual.code]).toEqual([['Tidy the workflow'], 0]);
    expect(actual.tasks[0]).toMatchObject({ model: 'claude-opus-5-5', effort: 'high' });
    expect(lines(actual.out)).toContain(expected);
    expect(resultOf(actual)).toMatchObject({
      complete: true,
      results: { 'case-03': { agent: { kind: 'proposed' }, earlier: [{ kind: 'run-failed' }] } },
    });
  });
});

describe('failure cases', () => {
  it.each(['--continue', '--jev'] as const)('refuses %s on a result that another command works on', async (option) => {
    // ARRANGE
    const first = await score({ answer: failing(noQuota, 'Tidy the workflow') });
    const file = fileOf(first);
    const files = { [`${file}.lock-1/owner.json`]: JSON.stringify({ pid: 99, startedAt: 'then' }) };
    const jev = jevStandIn();
    const seed = { isAlive: () => true, starts: { 99: 'then' } };
    // ACT
    const actual = await after(first, option, {
      files,
      seed,
      apiKey: option === '--jev' ? KEY : undefined,
      fetch: jev.fetch,
    });
    // ASSERT
    expect([actual.code, actual.tasks, jev.asked]).toEqual([2, [], []]);
    expect(actual.err).toBe(
      `issue score: another command, the process 99, works on ${file}; wait until it has ended\n`,
    );
  });

  it('counts a case that Jev refuses as wrong for Jev and lists it', async () => {
    // ARRANGE
    const jev = jevStandIn(() => Response.json({ answers: { q0: { type: 'refusal' } } }));
    // ACT
    const actual = await after(await score(), '--jev', { apiKey: KEY, fetch: jev.fetch });
    // ASSERT
    expect(actual.out).toContain('| type | Jev | 0 of 4 |');
    expect(actual.out).toContain('Jev refused to answer');
    expect(actual.code).toBe(0);
  });

  it.each([
    ['the request fails', () => Promise.reject(new Error(`invalid header "Bearer ${KEY} ${KEY}"`))],
    ['requesty.ai refuses the key', () => Promise.resolve(new Response(KEY, { status: 401 }))],
  ])('prints and stores no key when %s', async (_when, fetched) => {
    // ARRANGE
    const first = await score();
    // ACT
    const actual = await after(first, '--jev', { apiKey: KEY, fetch: fetched });
    const everything = `${actual.out}${actual.err}${actual.textOf('.json')}${actual.textOf('.md')}`;
    // ASSERT
    expect(everything).toContain('requesty.ai');
    expect(everything).not.toContain(KEY);
  });

  it('stores the answers of Jev after each case and stops after three failures in a row', async () => {
    // ARRANGE
    const cases = Array.from({ length: 6 }, (_, index) => ({ ...scoreSet().cases[0], id: `case-1${index}` }));
    const set = { ...scoreSet(), cases };
    const first = await score({ set });
    const jev = jevStandIn(({ body }, count) =>
      count === 1 ? Response.json({ answers: answersTo(body) }) : new Response('', { status: 402 }),
    );
    const seen: number[] = [];
    const beforeWrite = (path: string) => {
      if (path.endsWith('.json')) seen.push(jev.asked.length);
    };
    // ACT
    const actual = await after(first, '--jev', { set, apiKey: KEY, fetch: jev.fetch, beforeWrite });
    // ASSERT
    expect([jev.asked.length, seen]).toEqual([4, [1, 2, 3, 4]]);
    expect(actual.err).toContain('3 requests to Jev failed in a row, so no further case is asked');
    expect(actual.out).toMatch(/case-15\]\(.*\): not asked/);
  });

  it('counts only failures of Jev in a row, and none for a refusal', async () => {
    // ARRANGE
    const cases = Array.from({ length: 7 }, (_, index) => ({ ...scoreSet().cases[0], id: `case-1${index}` }));
    const set = { ...scoreSet(), cases };
    const first = await score({ set });
    const jev = jevStandIn((_init, count) =>
      count % 3 === 0 ? Response.json({ answers: { q0: { type: 'refusal' } } }) : new Response('', { status: 402 }),
    );
    // ACT
    const actual = await after(first, '--jev', { set, apiKey: KEY, fetch: jev.fetch });
    // ASSERT
    expect(jev.asked.length).toBe(cases.length);
    expect(actual.err).not.toContain('in a row');
  });

  it('asks Jev a second time only for the cases without an answer, and a refusal is an answer', async () => {
    // ARRANGE
    const first = await score();
    const outage = jevStandIn(({ body }, count) => {
      if (count === 1) return Response.json({ answers: answersTo(body) });
      if (count === 2) return Response.json({ answers: { q0: { type: 'refusal' } } });
      return new Response('', { status: 402 });
    });
    const second = jevStandIn();
    const answered = { labels: { type: ['bug'], domain: ['markdown'], concern: [] } };
    const expected = { 'case-01': answered, 'case-02': { problems: expect.anything() }, 'case-04': answered };
    // ACT
    const stopped = await after(first, '--jev', { apiKey: KEY, fetch: outage.fetch });
    const actual = await after(stopped, '--jev', { apiKey: KEY, fetch: second.fetch });
    // ASSERT
    expect([outage.asked.length, second.asked.length]).toEqual([4, 2]);
    expect(second.asked.map(({ body }) => body.state)).toEqual([
      expect.stringContaining('Tidy the workflow'),
      expect.stringContaining('Add an option'),
    ]);
    expect(resultOf(actual)).toMatchObject({ jev: { answers: expected } });
  });

  it.each([
    ['rescore', '--rescore', {}],
    ['ask Jev for', '--jev', { apiKey: KEY }],
  ] as const)('refuses to %s a result of another set', async (_what, option, world) => {
    // ARRANGE
    const first = await score();
    const set = { ...scoreSet(), bars: { type: 1, domain: 1 } };
    // ACT
    const actual = await after(first, option, { ...world, set });
    // ASSERT
    expect(actual.code).toBe(2);
    expect(actual.err).toContain('was measured on another set');
  });

  const CHANGES: readonly (readonly [string, World])[] = [
    ['set', { set: { ...scoreSet(), bars: { type: 1, domain: 1 } } }],
    ['config, message', { config: otherMeaning() }],
    ['skill, message', { skill: '# Another skill' }],
    ['version of hancrafted', { version: '1.2.4' }],
    ['stand-in', { traits: { standIn: true } }],
  ];

  it.each(CHANGES)('refuses to continue a result with another %s', async (what, world) => {
    // ARRANGE
    const first = await score({ answer: failing(noQuota, 'Add an option') });
    // ACT
    const actual = await after(first, '--continue', world);
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([2, []]);
    expect(actual.err).toContain(`cannot continue: not the same as in the result: ${what}\n`);
  });

  const GUARDS: readonly (readonly [string, World])[] = [
    ['the key of requesty.ai in the environment', { apiKey: KEY }],
    ['a real CLI without the opt-in', { traits: { refusal: 'opt in' } }],
    ['a commit that holds the answer key', { tree: { a: SET_BLOB } }],
  ];

  it.each(GUARDS)('continues nothing with %s', async (_what, world) => {
    // ARRANGE
    const first = await score({ answer: failing(noQuota, 'Add an option') });
    // ACT
    const actual = await after(first, '--continue', world);
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([2, []]);
  });

  it('refuses to continue a result that has an answer for each case, a refused one included', async () => {
    // ARRANGE
    const first = await score({ answer: failing(() => ({ output: 'no' }), 'Add an option') });
    // ACT
    const actual = await after(first, '--continue');
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([2, []]);
    expect(actual.err).toContain('has no case left to run');
  });
});

describe('edge cases', () => {
  it('holds a lock beside the result of a new run, and leaves none behind', async () => {
    // ARRANGE
    const locks: string[] = [];
    // ACT
    const actual = await score({ locked: (path) => void locks.push(path) });
    // ASSERT
    expect(locks).toEqual([expect.stringContaining(`${fileOf(actual)}.lock-`)]);
    expect(actual.stored.filter((file) => file.includes('.lock-'))).toEqual([]);
  });

  it.each([
    ['--rescore', {}],
    ['--jev', { apiKey: KEY, fetch: jevStandIn().fetch }],
  ] as const)('%s names each hash that differs from today', async (option, world) => {
    // ARRANGE
    const first = await score();
    const expected = 'Not the same as today: skill, message. The result was measured with other ones.';
    // ACT
    const actual = await after(first, option, { ...world, skill: '# Another skill' });
    // ASSERT
    expect(lines(actual.out)).toContain(expected);
  });

  it('says when Jev was asked with another config than the agent', async () => {
    // ARRANGE
    const first = await score();
    const config = otherMeaning();
    const expected = 'Jev was asked with another config than the agent.';
    // ACT
    const other = await after(first, '--jev', { apiKey: KEY, fetch: jevStandIn().fetch, config });
    const same = await after(first, '--jev', { apiKey: KEY, fetch: jevStandIn().fetch });
    // ASSERT
    expect(lines(other.out)).toContain(expected);
    expect(lines(same.out)).not.toContain(expected);
  });

  it('asks Jev for every case again when the config is another one, so no answer mixes with an older question', async () => {
    // ARRANGE
    const first = await after(await score(), '--jev', { apiKey: KEY, fetch: jevStandIn().fetch });
    const jev = jevStandIn();
    // ACT
    await after(first, '--jev', { apiKey: KEY, fetch: jev.fetch, config: otherMeaning() });
    // ASSERT
    expect(jev.asked).toHaveLength(4);
  });

  it('asks Jev for every case again when the answers are of another model of Jev', async () => {
    // ARRANGE
    const first = await after(await score(), '--jev', { apiKey: KEY, fetch: jevStandIn().fetch });
    const whole = resultOf(first) as { jev: object };
    const older = JSON.stringify({ ...whole, jev: { ...whole.jev, model: 'typesafe/jev-1.0.0' } });
    const jev = jevStandIn();
    // ACT
    await after(first, '--jev', { apiKey: KEY, fetch: jev.fetch, files: { [fileOf(first)]: older } });
    // ASSERT
    expect(jev.asked).toHaveLength(4);
  });

  it('continues a stopped run with the cases that never ran, which were not run again', async () => {
    // ARRANGE
    const first = await score({ argv: ['--model', 'm1', '--only', 'case-01,case-02,case-04'] });
    const whole = resultOf(first) as { results: Record<string, unknown> };
    const stopped = { ...whole, complete: false, results: { 'case-01': whole.results['case-01'] } };
    const files = { [fileOf(first)]: JSON.stringify(stopped) };
    // ACT
    const report = await after(first, '--rescore', { files });
    const actual = await after(first, '--continue', { files });
    // ASSERT
    expect(report.out).toContain('Incomplete: 1 of 3 cases have an answer.');
    expect(titlesOf(actual)).toEqual(['Add a slot command', 'Add an option']);
    expect(actual.out).not.toMatch(/Run again|Incomplete/);
    expect(resultOf(actual)).toMatchObject({ complete: true });
  });

  it('counts the tokens of a failed run and leaves its time out of the median', async () => {
    // ARRANGE
    const spent = () => ({ ...noQuota(), usage: { inputTokens: 500 } });
    const first = await score({ answer: failing(spent, 'Add an option') });
    const expected = '| agent | 4500 | not reported | 200 (4 of 5 runs) | 2.0 s | not reported |';
    // ACT
    const actual = await after(first, '--continue');
    // ASSERT
    expect(lines(actual.out)).toContain(expected);
  });

  it('leaves the time of a case that still has no answer out of the median', async () => {
    // ARRANGE
    const answer = failing(noQuota, 'Add an option', 'Tidy the workflow');
    // ACT
    const actual = await score({ answer });
    // ASSERT
    expect(actual.out).toContain('| 2.0 s |');
  });

  it('continues as many cases at a time as --parallel says', async () => {
    // ARRANGE
    const first = await score({ argv: ['--model', 'm1', '--parallel', '1'], answer: noQuota });
    // ACT
    const actual = await after(first, '--continue', { argv: ['--parallel', '1'], answer: noQuota });
    // ASSERT
    expect([first.tasks.length, actual.code, actual.tasks.length]).toEqual([3, 1, 3]);
  });

  it('keeps each earlier run of a case that failed twice', async () => {
    // ARRANGE
    const answer = failing(noQuota, 'Add an option');
    const second = await after(await score({ answer }), '--continue', { answer });
    const failed = { kind: 'run-failed' };
    // ACT
    const actual = await after(second, '--continue');
    // ASSERT
    expect(resultOf(actual)).toMatchObject({ results: { 'case-04': { earlier: [failed, failed] } } });
  });

  it('prints a stored result and a path without control characters', async () => {
    // ARRANGE
    const escape = '\u001b]0;owned\u0007\u009b2J\u202e';
    const first = await score({ picks: { ...RIGHT, 'Add an option': ['bug', ['markdown']] } });
    const escaped = JSON.stringify(escape).slice(1, -1);
    const text = first
      .textOf('.json')
      .replaceAll('because', `because${escaped}`)
      .replace('"model": "m"', `"model": "m${escaped}"`);
    // ACT
    const report = await after(first, '--rescore', { files: { [fileOf(first)]: text } });
    const missing = await score({ argv: ['--rescore', `a${escape}.json`] });
    // ASSERT
    expect(`${report.out}${missing.err}`).not.toMatch(/[^\P{Cc}\n]|\p{Cf}/u);
    expect(report.out).toContain('Reason: because');
    expect(missing.err).toContain('there is no file');
  });
});
