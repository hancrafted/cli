import { SCORES } from '../fixtures/triage-world.impure.ts';
import type { AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { ProposedRun, ReplayResult } from './replay-result.types.ts';
import { answerWith, BUG_AFTER, BUG_BEFORE, CHECK, evidenceOf, isAfter, replaySet } from './testing/replay-set.pure.ts';
import { afterReplay, replay, SOLVED_FILE } from './testing/replay-world.impure.ts';
import type { Moment, Replayed, Script } from './testing/replay-world.types.ts';

const RUN = ['--clones', '/clones', '--model', 'm1'];

const OTHER_CHECK = `${CHECK}\n`;

const EXPOSED = { variables: { REQUESTY_API_KEY: 'sk-made-up' } };

type Stored = Omit<ProposedRun, 'evidence'> & { readonly evidence: object };

const resultOf = (actual: Replayed) => JSON.parse(actual.textOf('.json')) as ReplayResult;

const barLine = ({ out }: Replayed, name: string): string =>
  out.split('\n').find((line) => line.startsWith(`| ${name}`)) ?? '';

const hashesIn = ({ out }: Replayed): string[] =>
  [...out.matchAll(/Its hash is ([0-9a-f]{64})\./g)].map(([, hash]) => hash ?? '');

const commitOf = ({ place }: AgentTask): string => (place.kind === 'isolated' ? place.commit : '');

const onlyOnce = (wrong: Partial<Record<number, string>>) => {
  let turn = 0;
  return (task: AgentTask) => {
    if (commitOf(task) !== BUG_BEFORE) return evidenceOf();
    const script = wrong[(turn += 1)];
    return script === undefined ? evidenceOf() : evidenceOf({ check: { script, covers: 'c' } });
  };
};

const failingOnce = (commit: string) => (task: AgentTask) =>
  commitOf(task) === commit ? { exitCode: 1, stderr: 'You have no quota left' } : undefined;

const holdsEverywhere = () => ({ exitCode: 10 });

const entries = (...solved: readonly object[]) => ({
  files: { [SOLVED_FILE]: JSON.stringify(solved.map((each) => ({ reason: 'r', by: 'maintainer', ...each }))) },
});

describe('success cases', () => {
  it('needs 3 of 3 right checks for a bug', async () => {
    // ARRANGE
    const evidence = onlyOnce({ 2: 'exit 20' });
    // ACT
    const actual = await replay({ evidence, argv: [...RUN, '--parallel', '1'] });
    // ASSERT
    expect(actual.out).toContain('not right (old-1 right, old-2 red after the change, old-3 right)');
    expect(barLine(actual, 'AC-22')).toContain('| 0 of 1 | at least 1 | no |');
    expect(actual.code).toBe(1);
  });

  it('says what triage would have done with the checks that are right', async () => {
    // ARRANGE
    let turn = 0;
    const evidence = (task: AgentTask) =>
      commitOf(task) === BUG_BEFORE && (turn += 1) === 2
        ? evidenceOf({ revert: { easy: false, reason: 'a migration' } })
        : evidenceOf();
    // ACT
    const actual = await replay({ evidence, argv: [...RUN, '--parallel', '1'] });
    // ASSERT
    expect(actual.out).toContain(
      'Of 3 right checks for a bug on the old code, triage would have proposed 2 as ready. They are for 1 of 1 bugs.',
    );
    expect(actual.out).toContain(
      'case-01/old-2](https://github.com/octocat/tools/issues/1): right, but not ready: the change is not easy to revert',
    );
    expect(resultOf(actual).results['case-01/old-1']?.agent).toMatchObject({ conclusion: 'ready', unmet: [] });
    expect(resultOf(actual).results['case-01/new']?.agent).toMatchObject({ conclusion: 'solved', unmet: [] });
  });

  it('names a check that is not right and that triage would have proposed as ready', async () => {
    // ARRANGE
    const run = () => ({ exitCode: 20 });
    // ACT
    const actual = await replay({ run });
    // ASSERT
    expect(actual.out).toContain('Of 0 right checks for a bug on the old code');
    expect(actual.out).toContain(
      'case-01/old-1](https://github.com/octocat/tools/issues/1): ready, although the check is not right',
    );
  });

  it.each([
    ['the effort of a new run', {}],
    ['the effort of the result with --continue', { failing: failingOnce(BUG_AFTER) }],
  ])('gives each agent %s', async (_what, changes) => {
    // ARRANGE
    const traits = { efforts: ['high'] };
    const first = await replay({ traits, argv: [...RUN, '--effort', 'high'], ...changes });
    // ACT
    const all = 'failing' in changes ? await afterReplay(first, '--continue', { traits }) : first;
    // ASSERT
    expect(new Set([...first.tasks, ...all.tasks].map(({ effort }) => effort))).toEqual(new Set(['high']));
    expect(all.tasks.length).toBeGreaterThan(0);
  });

  it('stores and shows the models that the CLI of the agent reported', async () => {
    // ARRANGE
    const answer = () => ({ output: answerWith(evidenceOf()), models: ['made-up-1'] });
    // ACT
    const actual = await replay({ answer });
    // ASSERT
    expect(resultOf(actual).results['case-02/old']?.agent.models).toEqual(['made-up-1']);
    expect(actual.out).toContain('Models that the agent reported: made-up-1.');
  });

  it('shows a gone script without a result, and why it has none', async () => {
    // ARRANGE
    const evidence = () => evidenceOf({ gone: { quote: 'markdown check', script: 'exit 3' } });
    const run = ({ script, commit }: Script) =>
      script === 'exit 3' ? { exitCode: 3, output: 'grep: no such file' } : { exitCode: isAfter(commit) ? 10 : 20 };
    // ACT
    const actual = await replay({ evidence, run });
    const section = actual.out.split('## Gone scripts without a result')[1]?.split('\n## ')[0];
    // ASSERT
    expect(section).toContain('the gone script, which quotes ` markdown check `.');
    expect(section).toContain(
      'On the old code: unusable: ` the script ended with code 3, and only 10 and 20 are a result `',
    );
    expect(actual.out).not.toContain('grep: no such file');
  });

  it('prints the notes of the set about its cases', async () => {
    // ARRANGE
    const set = { ...replaySet(), notes: ['The cases favour small tickets.'] };
    // ACT
    const actual = await replay({ set });
    // ASSERT
    expect(actual.out).toContain('\nThe cases favour small tickets.\n');
  });

  it('says whose quota a run on Claude uses, and only when an agent starts', async () => {
    // ARRANGE
    const blind = () => true;
    // ACT
    const first = await replay({ blind, argv: [...RUN, '--agent', 'claude'] });
    const actual = await afterReplay(first, '--continue');
    // ASSERT
    expect(first.err.toLowerCase()).toContain('quota');
    expect(actual.err.toLowerCase()).not.toContain('quota');
  });
});

describe('failure cases', () => {
  it.each([
    ['a script that was refused something', { run: () => ({ output: 'secret', refusals: ['read secret'] }) }],
    ['a script whose code is no result', { run: () => ({ output: 'secret', exitCode: 3 }) }],
    ['a script that did not end', { run: () => ({ output: 'secret', exitCode: null, timedOut: true }) }],
    ['a copy that could not be prepared', { problem: () => 'npm install printed secret' }],
    [
      'a copy that could not be prepared for a grading',
      { problem: (commit: string, nth: number) => (commit === BUG_AFTER && nth > 1 ? 'printed secret' : undefined) },
    ],
  ])('leaves what was printed out of the report for %s', async (_what, world) => {
    // ARRANGE
    const kept = 'the result on the Maintainer';
    // ACT
    const actual = await replay(world);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(`${actual.out}${actual.textOf('.md')}`).not.toContain('secret');
    if ('problem' in world) expect(actual.out).toContain(kept);
  });

  it('excuses only the case of an entry, and only the script that it names', async () => {
    // ARRANGE
    const first = await replay({ run: holdsEverywhere });
    const script = hashesIn(first)[0] ?? '';
    const other = await replay({
      run: holdsEverywhere,
      evidence: () => evidenceOf({ check: { script: OTHER_CHECK, covers: 'c' } }),
    });
    // ACT
    const own = await afterReplay(first, '--rescore', entries({ case: 'case-02', script }));
    const both = await afterReplay(
      first,
      '--rescore',
      entries({ case: 'case-02', script }, { case: 'case-01', script }),
    );
    const later = await afterReplay(
      other,
      '--rescore',
      entries({ case: 'case-02', script }, { case: 'case-01', script }),
    );
    // ASSERT
    expect([first, own, both, later].map((each) => barLine(each, 'AC-23').split('|')[2]?.trim().slice(0, 6))).toEqual([
      '4 of 4',
      '3 of 4',
      '0 of 4',
      '4 of 4',
    ]);
  });

  it('counts beside the bar what was not judged, and does not break it by scripts at fault or missing checks', async () => {
    // ARRANGE
    const answer = (task: AgentTask) =>
      commitOf(task) === 'c'.repeat(40) ? { output: 'no object' } : { output: answerWith(byTurn(task)) };
    const byTurn = onlyOnce({ 1: 'exit 3' });
    const run = ({ script, commit }: Script) => ({ exitCode: script === 'exit 3' ? 3 : isAfter(commit) ? 10 : 20 });
    // ACT
    const actual = await replay({ answer, run, argv: [...RUN, '--parallel', '1'] });
    // ASSERT
    expect(barLine(actual, 'AC-23')).toBe(
      '| AC-23: scripts that hold on the old code and are not confirmed | 0 of 2 judged, 0 not graded, 1 unusable, 1 refused, 0 without a check | at most 0 | yes |',
    );
  });

  it.each([
    ['nothing was judged', { evidence: () => evidenceOf({ check: { none: 'n' } }) }, '0 of 0 judged, 0 not graded'],
    ['a run is not graded', { blind: (commit: string) => commit === BUG_BEFORE }, '0 of 1 judged, 3 not graded'],
  ])('does not meet the bar for the old code when %s', async (_what, world, expected) => {
    // ARRANGE
    const refused = '| at most 0 | no |';
    // ACT
    const actual = await replay(world);
    // ASSERT
    expect(barLine(actual, 'AC-23')).toContain(expected);
    expect(barLine(actual, 'AC-23')).toContain(refused);
  });

  it.each(['auto', 'opus', 'Default'])('meets no bar with the model %s', async (model) => {
    // ARRANGE
    const argv = ['--clones', '/clones', '--model', model];
    // ACT
    const actual = await replay({ argv });
    // ASSERT
    expect([actual.code, actual.out]).toEqual([1, expect.not.stringContaining('| yes |')]);
    expect(actual.out).toContain('lets the CLI of the agent choose the model. No bar is met.');
  });

  it('starts no agent while the key of requesty.ai is in the environment', async () => {
    // ARRANGE
    const first = await replay({ failing: failingOnce(BUG_AFTER) });
    // ACT
    const actual = [await replay({ seed: EXPOSED }), await afterReplay(first, '--continue', { seed: EXPOSED })];
    // ASSERT
    expect(actual.map(({ code, tasks }) => [code, tasks])).toEqual([
      [2, []],
      [2, []],
    ]);
    expect(actual.map(({ err }) => err)).toEqual(Array(2).fill(expect.stringContaining('REQUESTY_API_KEY')));
  });

  it.each([
    ['a missing commit', { missing: [BUG_AFTER] }, `has no commit ${BUG_AFTER}`],
    ['an agent that may not start', { traits: { refusal: 'set EVALS_LIVE=1' } }, 'set EVALS_LIVE=1'],
  ])('refuses --continue with %s', async (_what, world, expected) => {
    // ARRANGE
    const first = await replay({ failing: failingOnce(BUG_AFTER) });
    // ACT
    const actual = await afterReplay(first, '--continue', world);
    // ASSERT
    expect([actual.code, actual.tasks, actual.err]).toEqual([2, [], expect.stringContaining(expected)]);
  });

  it('refuses --continue when a commit is missing that only a grading needs', async () => {
    // ARRANGE
    const first = await replay({ blind: (commit) => commit === BUG_BEFORE });
    // ACT
    const actual = await afterReplay(first, '--continue', { missing: [BUG_BEFORE] });
    // ASSERT
    expect([actual.code, actual.err]).toEqual([2, expect.stringContaining(`has no commit ${BUG_BEFORE}`)]);
  });

  it('refuses --continue when neither a run nor a grading is left', async () => {
    // ARRANGE
    const first = await replay();
    // ACT
    const actual = await afterReplay(first, '--continue');
    // ASSERT
    expect([actual.code, actual.err]).toEqual([2, expect.stringContaining('has no run and no grading left')]);
  });

  it.each([
    ['an effort that the agent does not have', [...RUN, '--effort', 'huge'], 'has no effort "huge"'],
    ['a case that the set does not have', [...RUN, '--only', 'case-09'], 'the set has no case "case-09"'],
    ['--bugs with --only', [...RUN, '--bugs', '--only', 'case-01'], '--bugs and --only do not go together'],
    ['no --clones', ['--model', 'm1'], 'score checks needs --clones'],
    ['an option of another command', [...RUN, '--jev', 'x.json'], 'score checks does not take --jev here'],
    ['a folder without the clone', ['--clones', '/nowhere', '--model', 'm1'], 'there is no clone /nowhere/tools'],
  ])('refuses %s', async (_what, argv, expected) => {
    // ARRANGE
    const nothing = [2, [], []];
    // ACT
    const actual = await replay({ argv });
    // ASSERT
    expect([actual.code, actual.tasks, actual.stored]).toEqual(nothing);
    expect(actual.err).toContain(expected);
  });

  it('refuses a second command on a result that a first one works on', async () => {
    // ARRANGE
    const seen: Moment[] = [];
    await replay({ beforeCheck: (_commit, now) => void seen.push(now) });
    const [{ file, text } = { file: '', text: '' }] = seen;
    const owner = { [`${file}.lock-1/owner.json`]: JSON.stringify({ pid: 99, startedAt: 'then' }) };
    const files = { [file]: text, ...owner };
    const argv = ['--clones', '/clones', '--continue', file];
    const running = { isAlive: () => true, starts: { 99: 'then' } };
    // ACT
    const second = await replay({ argv, files, seed: running });
    const later = await replay({ argv, files });
    // ASSERT
    expect([second.code, second.tasks, second.err]).toEqual([
      2,
      [],
      `issue score: another command, the process 99, works on ${file}; wait until it has ended\n`,
    ]);
    expect([later.code, later.stored.filter((each) => each.includes('.lock-'))]).toEqual([0, []]);
  });

  it('names what is not the same as today when it scores a stored result again', async () => {
    // ARRANGE
    const first = await replay();
    // ACT
    const actual = await afterReplay(first, '--rescore', { skill: '# Another' });
    // ASSERT
    expect(actual.out).toContain('Not the same as today: skill, message. The result was measured with other ones.');
  });

  it('takes the names of the machine out of an entry too', async () => {
    // ARRANGE
    const first = await replay({ run: holdsEverywhere });
    const script = hashesIn(first)[0] ?? '';
    const seed = { names: { homes: ['/home/someone'], host: 'box.local', user: 'someone' } };
    // ACT
    const actual = await afterReplay(first, '--rescore', {
      ...entries({ case: 'case-02', script, by: 'someone' }),
      seed,
    });
    // ASSERT
    expect(actual.out).toContain('Confirmed by ` <user> `: ` r `.');
  });

  it.each([
    ['an output', { output: 'printed' }],
    ['an exit code', { exitCode: 3 }],
  ])('refuses a stored result that gives an unusable check %s', async (_what, more) => {
    // ARRANGE
    const first = await replay({ run: () => ({ exitCode: 3 }) });
    const stored = resultOf(first);
    const text = JSON.stringify(stored).replaceAll(
      '"result":"unusable"',
      `"result":"unusable",${JSON.stringify(more).slice(1, -1)}`,
    );
    // ACT
    const actual = await afterReplay(first, '--rescore', { files: { [first.stored[0] ?? '']: text } });
    // ASSERT
    expect([actual.code, actual.err]).toEqual([2, expect.stringContaining(`unknown key "${Object.keys(more)[0]}"`)]);
  });

  const GONE = { quote: 'markdown check', script: 'exit 20' };

  const LOST: readonly (readonly [string, (run: Stored) => Stored, string])[] = [
    ['a check without its result', ({ check: _check, ...run }) => run, '.check: must be a map'],
    ['a gone script without its result', ({ gone: _gone, ...run }) => run, '.gone: must be a map'],
    [
      'the result of a check that the agent did not offer',
      (run) => ({ ...run, evidence: { ...run.evidence, check: { none: 'n' } } }),
      ': unknown key "check"',
    ],
    [
      'the result of a gone script that the agent did not offer',
      (run) => ({ ...run, evidence: { ...run.evidence, gone: undefined } }),
      ': unknown key "gone"',
    ],
  ];

  it.each(LOST)('refuses a stored result with %s', async (_what, changed, expected) => {
    // ARRANGE
    const first = await replay({ evidence: () => evidenceOf({ gone: GONE }) });
    const stored = resultOf(first);
    const agent = changed(stored.results['case-02/old']?.agent as Stored);
    const text = JSON.stringify({ ...stored, results: { ...stored.results, 'case-02/old': { agent } } });
    // ACT
    const whole = await afterReplay(first, '--rescore');
    const actual = await afterReplay(first, '--rescore', { files: { [first.stored[0] ?? '']: text } });
    // ASSERT
    expect([whole.code, actual.code]).toEqual([0, 2]);
    expect(actual.err).toContain(`result.results.case-02/old.agent${expected}`);
  });

  it('refuses a stored result with an unknown shape', async () => {
    // ARRANGE
    const first = await replay();
    const result = { ...resultOf(first), results: { 'case-01/new': { agent: { kind: 'proposed', check: 1 } } } };
    const file = first.stored[0] ?? '';
    // ACT
    const actual = await afterReplay(first, '--rescore', { files: { [file]: JSON.stringify(result) } });
    // ASSERT
    expect([actual.code, actual.err]).toEqual([
      2,
      expect.stringContaining('result.results.case-01/new.agent.evidence: must be a map'),
    ]);
  });
});

describe('edge cases', () => {
  it('gives each script the time that triage has for a whole ticket', async () => {
    // ARRANGE
    const tenMinutes = 600_000;
    // ACT
    const actual = await replay();
    // ASSERT
    expect(actual.asked.length).toBeGreaterThan(0);
    expect(new Set(actual.asked.map(({ milliseconds }) => milliseconds))).toEqual(new Set([tenMinutes]));
  });

  it('holds the lock while it works, and leaves none behind', async () => {
    // ARRANGE
    const kept: string[] = [];
    const beforeWrite = (path: string) => (path.includes('.lock-') ? [path] : []).forEach((each) => kept.push(each));
    // ACT
    const actual = await replay({ beforeWrite });
    // ASSERT
    expect(kept).toHaveLength(1);
    expect(kept[0]).toContain(`${SCORES}/checks-`);
    expect(actual.stored).toHaveLength(2);
  });

  it('asks git for a commit without fetching it', async () => {
    // ARRANGE
    const asking = 'cat-file -e';
    // ACT
    const { ran } = await replay();
    const asked = ran.filter(({ args }) => args.join(' ').startsWith(asking));
    // ASSERT
    expect(new Set(asked.map(({ environment }) => environment.GIT_NO_LAZY_FETCH))).toEqual(new Set(['1']));
  });

  it('takes a script that does not end for unusable only when it does not end in a second grading', async () => {
    // ARRANGE
    const run = () => ({ exitCode: null, timedOut: true });
    // ACT
    const first = await replay({ run });
    const second = await afterReplay(first, '--continue', { run });
    const other = await afterReplay(first, '--continue');
    // ASSERT
    expect(first.out).toContain('not right (old-1 not graded, old-2 not graded, old-3 not graded)');
    expect(second.out).toContain('not right (old-1 unusable, old-2 unusable, old-3 unusable)');
    expect([first.code, second.code, other.code]).toEqual([1, 1, 0]);
    expect([second.tasks, other.tasks]).toEqual([[], []]);
  });

  it('counts 3 failed runs in a row across a run whose agent never started', async () => {
    // ARRANGE
    const problem = (commit: string, nth: number) => (commit === BUG_BEFORE && nth > 2 ? 'down' : undefined);
    const failing = () => ({ exitCode: 1, stderr: 'You have no quota left' });
    // ACT
    const actual = await replay({ problem, failing, argv: [...RUN, '--parallel', '1'] });
    // ASSERT
    expect(actual.tasks).toHaveLength(3);
    expect(Object.values(resultOf(actual).results).map(({ agent }) => agent.kind)).toEqual([
      'run-failed',
      'run-failed',
      'not-started',
      'run-failed',
    ]);
  });

  it('does not keep a run whose agent never started as an earlier run', async () => {
    // ARRANGE
    const first = await replay({ problem: (commit) => (commit === BUG_AFTER ? 'down' : undefined) });
    // ACT
    const actual = await afterReplay(first, '--continue');
    // ASSERT
    expect(actual.tasks).toHaveLength(1);
    expect(actual.out).not.toContain('Runs that ran again');
  });
});
