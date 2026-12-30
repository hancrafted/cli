import { SCORES } from '../fixtures/triage-world.impure.ts';
import { describe, expect, it } from 'vitest';
import type { ReplayResult } from './replay-result.types.ts';
import type { Replayed } from './testing/replay-world.types.ts';
import { answerWith, BUG_AFTER, BUG_BEFORE, evidenceOf, GONE, isAfter } from './testing/replay-set.pure.ts';
import { afterReplay, replay, SOLVED_FILE } from './testing/replay-world.impure.ts';

const resultOf = (actual: Replayed) => JSON.parse(actual.textOf('.json')) as ReplayResult;

const reportLines = (actual: Replayed) => actual.textOf('.md').split('\n');

const hashIn = ({ out }: Replayed): string => /Its hash is ([0-9a-f]{64})\./.exec(out)?.[1] ?? '';

const solvedFile = (...entries: readonly object[]) => ({
  files: {
    [SOLVED_FILE]: JSON.stringify(
      entries.map((each) => ({ reason: 'the old code did it', by: 'maintainer', ...each })),
    ),
  },
});

const PLAIN_BEFORE = 'c'.repeat(40);

const holdsOnOld = (title: string) => (script: { readonly commit: string }) => ({
  exitCode: script.commit === title || isAfter(script.commit) ? 10 : 20,
});

describe('success cases', () => {
  it('runs a bug three times on the old and once on the new code, another case once on each', async () => {
    // ARRANGE
    const expected = ['case-01/new', 'case-01/old-1', 'case-01/old-2', 'case-01/old-3', 'case-02/new', 'case-02/old'];
    // ACT
    const actual = await replay();
    // ASSERT
    expect(Object.keys(resultOf(actual).results).toSorted()).toEqual(expected);
    expect(actual.tasks.filter(({ place }) => place.kind === 'isolated')).toHaveLength(6);
    expect(actual.err.split('\n')[0]).toBe('issue score: 6 agent runs and 0 gradings to do');
  });

  it('meets both bars when each check is red before and green after, and exits 0', async () => {
    // ARRANGE
    const expected = [
      '| AC-22: bugs with 3 of 3 checks right, 1 of 1 bugs were seen while the prompt was developed | 1 of 1 | at least 1 | yes |',
      '| AC-23: scripts that hold on the old code and are not confirmed | 0 of 4 judged, 0 not graded, 0 unusable, 0 refused, 0 without a check | at most 0 | yes |',
      'Of 2 checks written on the new code, 2 are green there and red on the old code.',
    ];
    // ACT
    const actual = await replay();
    // ASSERT
    expect([actual.code, reportLines(actual)]).toEqual([0, expect.arrayContaining(expected)]);
    expect(reportLines(actual)).toContain('| agent | 6000 | not reported | 300 | 2.0 s | not reported |');
  });

  it('prepares each commit with the commands of the repository and runs each check on both sides', async () => {
    // ARRANGE
    const expected = [...Array.from({ length: 4 }, () => [BUG_BEFORE, BUG_AFTER]).flat()].toSorted();
    // ACT
    const actual = await replay({ argv: ['--clones', '/clones', '--model', 'm1', '--only', 'case-01'] });
    // ASSERT
    expect(actual.asked.map(({ commit }) => commit).toSorted()).toEqual(expected);
    expect(new Set(actual.commands.map((each) => each.join()))).toEqual(new Set(['make']));
  });

  it('lists a check that holds on the old code with its ticket and script, and counts it until confirmed', async () => {
    // ARRANGE
    const run = holdsOnOld(PLAIN_BEFORE);
    // ACT
    const first = await replay({ run });
    const later = await afterReplay(first, '--rescore', solvedFile({ case: 'case-02', script: hashIn(first) }));
    // ASSERT
    expect([first.code, later.code, later.tasks]).toEqual([1, 0, []]);
    expect(first.out).toContain('## Holds on the old code, not confirmed');
    expect(first.out).toContain('[case-02/old](https://github.com/octocat/tools/issues/2): the check script');
    expect(first.out).toContain('```\ntest -e fixed && exit 10\nexit 20\n```');
    expect(later.out).toContain('## Holds on the old code, confirmed as already solved');
    expect(later.out).not.toContain('## Holds on the old code, not confirmed');
  });

  it('runs a gone script on the old code, and takes gone there for an error', async () => {
    // ARRANGE
    const evidence = () => evidenceOf({ gone: { quote: 'markdown check', script: GONE } });
    const run = ({ script, commit }: { script: string; commit: string }) => ({
      exitCode: (script === GONE) === isAfter(commit) ? 20 : 10,
    });
    // ACT
    const actual = await replay({ evidence, run });
    // ASSERT
    expect(actual.out).toContain(
      '| 4 of 8 judged, 0 not graded, 0 unusable, 0 refused, 0 without a check | at most 0 | no |',
    );
    expect(actual.out).toContain('the gone script, which quotes ` markdown check `.');
    expect(actual.out).toContain('## Written on the new code, holds on the old code');
    expect(resultOf(actual).results['case-02/new']?.agent).toMatchObject({
      gone: { old: { result: 'holds' }, new: { result: 'does not hold' } },
      check: { old: { result: 'does not hold' }, new: { result: 'holds' } },
    });
  });

  it('repeats a check once that the machine made unusable, and no check that is at fault itself', async () => {
    // ARRANGE
    const blind = (_commit: string, nth: number) => nth === 1;
    const timedOut = () => ({ exitCode: null, timedOut: true });
    // ACT
    const once = await replay({ blind });
    const always = await replay({ blind: () => true });
    const atFault = await replay({ run: timedOut });
    // ASSERT
    expect([once.code, once.asked.length, always.asked.length, atFault.asked.length]).toEqual([0, 24, 24, 12]);
    expect(always.out).toContain('not right (old-1 not graded, old-2 not graded, old-3 not graded)');
  });

  it('prepares a commit once more when its preparation failed', async () => {
    // ARRANGE
    const problem = (_commit: string, nth: number) => (nth === 1 ? 'the network is down' : undefined);
    // ACT
    const actual = await replay({ problem });
    // ASSERT
    expect([actual.code, actual.commands.length]).toEqual([0, 22]);
  });

  it('runs what has no answer with --continue, with the agent and model of the result', async () => {
    // ARRANGE
    const first = await replay({
      answer: (task) =>
        task.place.kind === 'isolated' && task.place.commit === BUG_AFTER
          ? { exitCode: 1, stderr: 'You have no quota left' }
          : { output: answerWith(evidenceOf()) },
    });
    // ACT
    const actual = await afterReplay(first, '--continue');
    // ASSERT
    expect([first.code, actual.code, actual.tasks.map(({ model }) => model)]).toEqual([1, 0, ['m1']]);
    expect(first.out).toContain('Incomplete: 1 of 6 agent runs have no answer');
    expect(actual.out).toContain('Runs that ran again after a failure of the run itself: 1.');
  });

  it('takes names, colour codes and unseen characters out of what it stores and prints', async () => {
    // ARRANGE
    const run = () => ({ exitCode: 10, output: 'at /home/someone/x \u001B[31mred\u001B[0m a\u200Bb' });
    const seed = { names: { homes: ['/home/someone'], host: 'box.local', user: 'someone' } };
    // ACT
    const actual = await replay({ run, seed });
    // ASSERT
    expect(actual.textOf('.json')).toContain('at <home>/x red ab');
    expect(actual.out).toContain('at <home>/x red ab');
    expect(`${actual.textOf('.json')}${actual.out}`).not.toContain('someone');
  });
});

describe('failure cases', () => {
  it.each([
    ['a run without --model', ['--clones', '/clones'], 'The model is unknown'],
    ['a run with --only', ['--clones', '/clones', '--model', 'm1', '--only', 'case-01'], 'Partial run: 1 of 2 cases'],
    ['a run with --bugs', ['--clones', '/clones', '--model', 'm1', '--bugs'], 'Partial run: 1 of 2 cases'],
  ])('meets no bar with %s', async (_what, argv, note) => {
    // ARRANGE
    const expected = [1, expect.stringContaining(note), expect.not.stringContaining('| yes |')];
    // ACT
    const actual = await replay({ argv });
    // ASSERT
    expect([actual.code, actual.out, actual.out]).toEqual(expected);
  });

  it('meets no bar with a stand-in', async () => {
    // ARRANGE
    const traits = { standIn: true } as const;
    // ACT
    const actual = await replay({ traits });
    // ASSERT
    expect([actual.code, actual.out]).toEqual([1, expect.stringContaining('Stand-in: a script answered')]);
  });

  it('names a commit that a clone does not have, and starts no agent', async () => {
    // ARRANGE
    const missing = [BUG_AFTER];
    // ACT
    const actual = await replay({ missing });
    // ASSERT
    expect([actual.code, actual.tasks, actual.stored]).toEqual([2, [], []]);
    expect(actual.err).toContain(`/clones/tools has no commit ${BUG_AFTER}, which case-01 needs`);
  });

  it('starts nothing without the opt-in for a real agent', async () => {
    // ARRANGE
    const traits = { refusal: 'set EVALS_LIVE=1' };
    // ACT
    const actual = await replay({ traits });
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([2, []]);
    expect(actual.err).toContain('set EVALS_LIVE=1');
  });

  it('refuses an entry of already-solved.json for an unknown case', async () => {
    // ARRANGE
    const solved = [{ case: 'case-09', script: 'a'.repeat(64), reason: 'r', by: 'maintainer' }];
    // ACT
    const actual = await replay({ solved });
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([2, []]);
    expect(actual.err).toContain('already-solved.json: the set has no case "case-09"');
  });

  it('keeps a refused answer and a run without a check, and counts neither as right', async () => {
    // ARRANGE
    const evidence = () => evidenceOf({ check: { none: 'no command shows it' } });
    // ACT
    const none = await replay({ evidence });
    const refused = await replay({ answer: () => ({ output: 'no object' }) });
    // ASSERT
    expect(none.out).toContain('case-01/old-1](https://github.com/octocat/tools/issues/1): no check offered');
    expect(none.out).toContain('not right (old-1 none, old-2 none, old-3 none)');
    expect(refused.out).toContain('not right (old-1 refused, old-2 refused, old-3 refused)');
    expect(refused.out).toContain(': refused: ` read the answer: the answer holds no JSON object `');
  });

  it('refuses to rescore a result of another set', async () => {
    // ARRANGE
    const first = await replay();
    const set = { prepare: { tools: ['make'] }, bars: { bugs: 1, unconfirmed: 0 }, cases: [] };
    // ACT
    const actual = await afterReplay(first, '--rescore', { set });
    // ASSERT
    expect([actual.code, actual.err]).toEqual([2, expect.stringContaining('was measured on another set')]);
  });

  it('refuses to continue a result with another skill', async () => {
    // ARRANGE
    const first = await replay({ answer: () => ({ exitCode: 1 }) });
    // ACT
    const actual = await afterReplay(first, '--continue', { skill: '# Another' });
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([2, []]);
    expect(actual.err).toContain('cannot continue: not the same as in the result: skill, message');
  });
});

describe('edge cases', () => {
  it('stops after 3 failed runs in a row, keeps them and says that it is incomplete', async () => {
    // ARRANGE
    const answer = () => ({ exitCode: 1, stderr: 'down' });
    // ACT
    const actual = await replay({ answer, argv: ['--clones', '/clones', '--model', 'm1', '--parallel', '1'] });
    // ASSERT
    expect([actual.code, actual.tasks.length]).toEqual([1, 3]);
    expect(actual.out).toContain('Incomplete: 6 of 6 agent runs have no answer');
    expect(actual.out).toContain('not right (old-1 no answer, old-2 no answer, old-3 no answer)');
  });

  it('runs the checks of all cases one after the other, whatever --parallel says', async () => {
    // ARRANGE
    let running = 0;
    let most = 0;
    const beforeCheck = async () => {
      most = Math.max(most, (running += 1));
      await new Promise<void>((resolve) => setImmediate(resolve));
      running -= 1;
    };
    // ACT
    const actual = await replay({ beforeCheck, argv: ['--clones', '/clones', '--model', 'm1', '--parallel', '6'] });
    // ASSERT
    expect(actual.asked).toHaveLength(12);
    expect(most).toBe(1);
  });

  it('writes the result and the report under the data folder of the repository', async () => {
    // ARRANGE
    const name = `${SCORES}/checks-2026-12-30T100000000Z-00000001`;
    // ACT
    const actual = await replay();
    // ASSERT
    expect(actual.stored).toEqual([`${name}.json`, `${name}.md`]);
  });
});
