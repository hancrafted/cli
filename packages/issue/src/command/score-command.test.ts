import { SCORES, SET_FILE } from '../fixtures/triage-world.impure.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AgentAnswer, AgentTask } from '@hancrafted/kernel';
import { sourceTreeRoot } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import { scoreSet } from '../fixtures/score-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import {
  cwd,
  configThatWrites,
  KEY,
  RIGHT,
  titleIn,
  answerFor,
  score,
  lines,
  resultOf,
  fileOf,
  noQuota,
  correct,
  SET_BLOB,
  OTHER_BLOB,
  CORRECTIONS_FILE,
} from './testing/score-world.impure.ts';
import type { Picks, World } from './testing/score-world.types.ts';

const ASKED_FIELDS =
  '{"type":{"meaning":"the kind of change","choose":"one","values":{"bug":{"meaning":"a broken promise","example":"example of a broken promise"},"feature":{"meaning":"new behaviour","example":"example of new behaviour"}}},"domain":{"meaning":"where the change lands","choose":"some-or-none","values":{"markdown":{"meaning":"the markdown command","example":"example of the markdown command"},"slots":{"meaning":"the slot pool","example":"example of the slot pool"}}},"concern":{"meaning":"what else matters","choose":"where-it-applies","values":{"performance":{"meaning":"speed","example":"example of speed"},"security":{"meaning":"secrets","example":"example of secrets"}}}}';

describe('success cases', () => {
  it('asks no tracker and records no decision, also when the config lets triage write', async () => {
    // ARRANGE
    const config = configThatWrites();
    // ACT
    const actual = await score({ config });
    // ASSERT
    expect(actual.code).toBe(0);
    expect(new Set(actual.ran.map(({ command }) => command))).toEqual(new Set(['git']));
    expect(actual.written.filter((file) => !file.startsWith(SCORES))).toEqual([]);
  });

  it('runs every case isolated at the commit of the set, four at a time, through the message of triage', async () => {
    // ARRANGE
    let running = 0;
    let most = 0;
    const answer = async (task: AgentTask) => {
      most = Math.max(most, (running += 1));
      await new Promise((done) => setImmediate(done));
      running -= 1;
      return answerFor(RIGHT, task);
    };
    const place = { kind: 'isolated', repository: cwd, commit: scoreSet().codeAt };
    const set = { ...scoreSet(), cases: [...scoreSet().cases, { ...scoreSet().cases[0], id: 'case-05' }] };
    // ACT
    const actual = await score({ answer, set });
    // ASSERT
    expect(actual.tasks).toHaveLength(5);
    expect(actual.tasks[0]).toMatchObject({ agent: 'copilot', place, timeoutMilliseconds: 600_000 });
    expect(actual.tasks[0]?.message).toContain('# Triage');
    expect(actual.tasks[0]?.message).not.toContain('github.com');
    expect(most).toBe(4);
  });

  it('exits 0 and shows the agent beside the two rules when every bar is met', async () => {
    // ARRANGE
    const expected = [
      '| type | agent | 4 of 4 | 4 of 4 | 3 of 4 | yes |',
      '| type | keyword rule | 4 of 4 | 4 of 4 | 3 of 4 | yes |',
      '| type | always the commonest | 2 of 4 | 2 of 4 | 3 of 4 | no |',
      '| domain | agent | 4 of 4 | 4 of 4 | 3 of 4 | yes |',
      '| domain | keyword rule | 3 of 4 | 3 of 4 | 3 of 4 | yes |',
      '| domain | always the commonest | 2 of 4 | 2 of 4 | 3 of 4 | no |',
      'Always the commonest names bug for type and markdown for domain in every case.',
    ];
    // ACT
    const actual = await score();
    // ASSERT
    expect([actual.code, lines(actual.out)]).toEqual([0, expect.arrayContaining(expected)]);
    expect(actual.textOf('.md')).toBe(actual.out);
  });

  it('gives the agent, the model and the effort to each run and stores them', async () => {
    // ARRANGE
    const given = { agent: 'claude', model: 'opus', effort: 'high' };
    const argv = ['--agent', 'claude', '--model', 'opus', '--effort', 'high'];
    // ACT
    const actual = await score({ argv, traits: { efforts: ['high'] } });
    // ASSERT
    expect(actual.tasks).toEqual(Array.from({ length: 4 }, () => expect.objectContaining(given)));
    expect(resultOf(actual)).toMatchObject(given);
    expect(actual.out).toContain('agent claude, model opus, effort high, hancrafted 1.2.3.');
  });

  it('stores the version and the hashes of the set, the config, the skill and the message without a ticket', async () => {
    // ARRANGE
    const hashOf = (text: string) => memoryPorts().hash.sha256(text);
    const { set, config, skill } = { set: scoreSet(), config: ASKED_FIELDS, skill: '# Triage' };
    const hash = expect.stringMatching(/^[0-9a-f]{64}$/);
    const expected = { set: hashOf(JSON.stringify(set)), config: hashOf(config), skill: hashOf(skill), message: hash };
    // ACT
    const actual = await score();
    // ASSERT
    expect(resultOf(actual)).toMatchObject({ hancrafted: '1.2.3', standIn: false });
    expect(resultOf(actual)).toHaveProperty('hashes', expected);
  });

  it('stores the labels, reasons, quotes, time and usage of each case below the project of the tracker', async () => {
    // ARRANGE
    const expected = {
      agent: 'copilot',
      model: 'm1',
      effort: null,
      codeAt: scoreSet().codeAt,
      complete: true,
      results: {
        'case-01': {
          agent: {
            kind: 'proposed',
            proposal: { fields: { type: [{ value: 'bug', reason: 'because bug' }] } },
            milliseconds: 2_000,
            usage: { inputTokens: 1_000, outputTokens: 50 },
          },
        },
      },
    };
    // ACT
    const actual = await score();
    // ASSERT
    expect(actual.stored).toEqual([expect.stringContaining(SCORES), expect.stringContaining(SCORES)]);
    expect(resultOf(actual)).toMatchObject(expected);
  });

  it('reports the tokens and the median duration, and says what the CLI does not report', async () => {
    // ARRANGE
    const expected = '| agent | 4000 | not reported | 200 | 2.0 s | not reported |';
    // ACT
    const actual = await score();
    // ASSERT
    expect(lines(actual.out)).toContain(expected);
  });

  it('reports the cost, the premium requests and the cached tokens, and how many runs told them', async () => {
    // ARRANGE
    const times: Readonly<Record<string, number>> = { 'Tidy the workflow': 9_000, 'Add an option': 3_000 };
    const answer = (task: AgentTask) => {
      const title = titleIn(task.message);
      const usage = title === 'Add an option' ? {} : { cachedInputTokens: 10, costDollars: 0.5, premiumRequests: 2 };
      return { ...answerFor(RIGHT, task), milliseconds: times[title] ?? 1_000, usage };
    };
    const expected =
      '| agent | not reported | 30 (3 of 4 runs) | not reported | 2.0 s | 1.5 (3 of 4 runs) dollars, 6 (3 of 4 runs) premium requests |';
    // ACT
    const actual = await score({ answer });
    // ASSERT
    expect(lines(actual.out)).toContain(expected);
  });

  it('names each miss with the case link, the named and the expected labels and the reason', async () => {
    // ARRANGE
    const picks: Picks = {
      ...RIGHT,
      'Add a slot command': ['feature', ['markdown']],
      'Add an option': ['bug', ['markdown']],
    };
    const expected = [
      '- [case-02](https://github.com/octocat/tools/issues/20) domain: named markdown, expected slots (may also: markdown). Reason: because markdown',
      '- [case-04](https://github.com/octocat/tools/issues/40) type: named bug, expected feature. Reason: because bug',
    ];
    // ACT
    const actual = await score({ picks });
    // ASSERT
    expect(lines(actual.out)).toEqual(expect.arrayContaining(expected));
  });

  it('scores before and after corrections and names each correction with its reason', async () => {
    // ARRANGE
    const corrections = [correct('case-03', 'type', 'feature')];
    const expected = [
      '| type | agent | 4 of 4 | 3 of 4 | 3 of 4 | yes |',
      '- [case-03](https://github.com/octocat/tools/issues/30) type: named bug, expected feature. Reason: because bug',
      '- case-03 type: expected feature, by han: it moved',
    ];
    // ACT
    const actual = await score({ corrections });
    // ASSERT
    expect(lines(actual.out)).toEqual(expect.arrayContaining(expected));
  });

  it('marks a domain without any case as unproven, corrections included', async () => {
    // ARRANGE
    const both = { must: ['markdown'], may: ['markdown', 'slots'] };
    const corrections = [{ ...correct('case-02', 'domain', 'markdown'), expected: both }];
    // ACT
    const actual = await score({ corrections });
    // ASSERT
    expect(lines(actual.out)).toContain('- domain: slots');
  });

  it('prints one object with --json', async () => {
    // ARRANGE
    const agent = expect.objectContaining({ field: 'type', scorer: 'agent', after: 4, met: true });
    const expected = { complete: true, differs: [], scores: expect.arrayContaining([agent]) };
    // ACT
    const actual = await score({ argv: ['--model', 'm1', '--json'] });
    // ASSERT
    expect(JSON.parse(actual.out)).toMatchObject(expected);
  });

  it('reads the set and the config that the options name', async () => {
    // ARRANGE
    const files = {
      '/other/set.json': JSON.stringify({ ...scoreSet(), bars: { type: 4, domain: 4 } }),
      '/other/corrections.json': '[]',
      '/project/other.yaml': stringify({ ...configDocument(), tracker: { kind: 'github', repository: 'a/b' } }),
    };
    const argv = ['--model', 'm1', '--set', '../other', '--config', 'other.yaml'];
    // ACT
    const actual = await score({ argv, files });
    // ASSERT
    expect(lines(actual.out)).toContain('| type | agent | 4 of 4 | 4 of 4 | 4 of 4 | yes |');
    expect(actual.err).toContain('/data/issue/a--b/scores/');
  });
});

describe('failure cases', () => {
  it('counts a failed and a refused case as wrong, names why and keeps the two apart', async () => {
    // ARRANGE
    const answer = (task: AgentTask) => {
      if (titleIn(task.message) === 'Add an option') return Promise.reject(new Error('cannot isolate'));
      if (titleIn(task.message) === 'Tidy the workflow') return { output: 'I cannot decide.' };
      return answerFor(RIGHT, task);
    };
    const refusedPart = [
      '## Cases with a refused answer of the agent',
      '',
      '- [case-03](https://github.com/octocat/tools/issues/30): read the answer: the answer holds no JSON object',
      '',
      '## Cases without an answer of the agent',
      '',
      '- [case-04](https://github.com/octocat/tools/issues/40): run the agent: cannot isolate',
    ].join('\n');
    // ACT
    const actual = await score({ answer });
    // ASSERT
    expect([actual.code, actual.out]).toEqual([1, expect.stringContaining(refusedPart)]);
    expect(lines(actual.out)).toContain('| type | agent | 2 of 4 | 2 of 4 | not judged | no |');
    expect(resultOf(actual)).toMatchObject({ complete: false });
  });

  it('meets no bar while a case has no answer, also when enough cases are right', async () => {
    // ARRANGE
    const answer = (task: AgentTask) =>
      titleIn(task.message) === 'Add an option' ? noQuota() : answerFor(RIGHT, task);
    const expected = [
      '| type | agent | 3 of 4 | 3 of 4 | not judged | no |',
      'Incomplete: 3 of 4 cases have an answer. A case without one is wrong, and --continue runs it. No bar is judged.',
    ];
    // ACT
    const actual = await score({ answer });
    // ASSERT
    expect([actual.code, lines(actual.out)]).toEqual([1, expect.arrayContaining(expected)]);
    expect(actual.out).not.toContain('| yes |');
  });

  it.each([
    ['alone', ''],
    ['after an object that is no proposal', '{"a":1} '],
  ])('names a brace that is never closed %s for the case', async (_where, before) => {
    // ARRANGE
    const answer = (task: AgentTask) => {
      const good = answerFor(RIGHT, task);
      return titleIn(task.message) === 'Tidy the workflow' ? { output: `${before}a { b\n${good.output}` } : good;
    };
    const expected =
      '- [case-03](https://github.com/octocat/tools/issues/30): read the answer: a brace, or a quotation mark in braces, is never closed';
    // ACT
    const actual = await score({ answer });
    // ASSERT
    expect(actual.out).toContain(expected);
    expect(resultOf(actual)).toMatchObject({ results: { 'case-03': { agent: { kind: 'refused' } } } });
  });

  it('names no unclosed brace for a refused proposal that is complete', async () => {
    // ARRANGE
    const answer = (task: AgentTask) =>
      titleIn(task.message) === 'Tidy the workflow' ? { output: '{"a":1}' } : answerFor(RIGHT, task);
    // ACT
    const actual = await score({ answer });
    // ASSERT
    expect(actual.out).toMatch(/issues\/30\): validate the proposal: /);
    expect(actual.out).not.toContain('is never closed');
  });

  const RUN = ['--model', 'm1'];

  const REFUSED: readonly (readonly [string, World, string])[] = [
    [
      'a real agent CLI without EVALS_LIVE=1',
      { traits: { refusal: 'set EVALS_LIVE=1 to opt in' } },
      'set EVALS_LIVE=1 to opt in',
    ],
    ['a key of requesty.ai in the environment', { apiKey: KEY }, 'REQUESTY_API_KEY is in the environment'],
    [
      'a key of requesty.ai, before it reads the config',
      { argv: [...RUN, '--config', 'none.yaml'], apiKey: KEY },
      'issue score: REQUESTY_API_KEY is in the environment',
    ],
    [
      'a key of requesty.ai, before it reads the result to continue',
      { argv: ['--continue', 'none.json'], apiKey: KEY },
      'issue score: REQUESTY_API_KEY is in the environment',
    ],
    ['--jev without EVALS_LIVE=1', { argv: ['--jev', 'x'], apiKey: KEY, live: false }, 'set EVALS_LIVE=1 to opt in'],
    ['--jev without a key', { argv: ['--jev', 'x'] }, 'needs a key of requesty.ai in REQUESTY_API_KEY'],
    ['--jev with a blank key', { argv: ['--jev', 'x'], apiKey: ' ' }, 'needs a key of requesty.ai in REQUESTY_API_KEY'],
    ['--jev without a result', { argv: ['--jev'], apiKey: KEY }, '--jev needs a value'],
    ['a run without a model', { argv: [] }, 'a run needs --model'],
    ['an effort that the agent does not have', { argv: [...RUN, '--effort', 'huge'] }, 'copilot has no effort "huge"'],
    ['a case that the set does not hold', { argv: [...RUN, '--only', 'case-09'] }, 'the set has no case "case-09"'],
    ['--only without a name', { argv: [...RUN, '--only', ','] }, '--only needs the names of cases'],
    ['no tracker', { config: { ...configDocument(), tracker: undefined } }, 'the config names no tracker'],
    ['no config', { argv: [...RUN, '--config', 'none.yaml'] }, 'none.yaml'],
    [
      'a commit that the repository does not have',
      { seed: { respond: () => ({ code: 128, stdout: '', stderr: 'bad object', milliseconds: 1 }) } },
      'bad object',
    ],
    ['no set', { files: { [SET_FILE]: 'not JSON' } }, 'is not valid JSON'],
    [
      'a correction with a key that is there twice',
      { files: { [CORRECTIONS_FILE]: '[{"case":"case-01","case":"case-02"}]' } },
      'corrections.json[0]: the key "case" is there twice',
    ],
    ['an unknown subcommand', { argv: ['more'] }, 'score takes one word: labels'],
    ['an option of triage', { argv: [...RUN, '--tickets', 'a.json'] }, 'score labels does not take --tickets'],
    ['an agent that cannot run isolated', { argv: [...RUN, '--agent', 'codex'] }, 'only copilot and claude'],
    ['a switch that writes', { argv: [...RUN, '--write'] }, 'score labels does not take --write'],
    ['--parallel 1x', { argv: [...RUN, '--parallel', '1x'] }, '--parallel needs a whole number above 0'],
    ['--parallel 0', { argv: [...RUN, '--parallel', '0'] }, '--parallel'],
    ['--rescore with --jev', { argv: ['--rescore', 'x', '--jev', 'x'] }, '--rescore and --jev do not go together'],
    ...['--agent', '--model', '--effort', '--parallel', '--only'].map(
      (option) =>
        [
          `--rescore with ${option}`,
          { argv: ['--rescore', 'x', option, '1'] },
          `--rescore takes no ${option}`,
        ] as const,
    ),
    ['--jev with --model', { argv: ['--jev', 'x', '--model', 'm1'], apiKey: KEY }, '--jev takes no --model'],
    ['--continue with --model', { argv: ['--continue', 'x', '--model', 'm1'] }, '--continue takes no --model'],
    ['--continue without its result', { argv: ['--continue', 'x.json'] }, 'there is no file /project/x.json'],
  ];

  it.each(REFUSED)('exits 2 and starts no agent for %s', async (_what, world, reason) => {
    // ARRANGE
    const given = world;
    // ACT
    const actual = await score(given);
    // ASSERT
    expect([actual.code, actual.tasks, actual.stored]).toEqual([2, [], []]);
    expect(actual.err).toContain(reason);
  });

  const KEY_PLACES: readonly (readonly [string, World])[] = [
    ['at its own path', { tree: { 'evals/issue/labels/set.json': OTHER_BLOB } }],
    ['with another file of the folder alone', { tree: { 'evals/issue/labels/corrections.json': OTHER_BLOB } }],
    ['at another path with the same content', { tree: { 'notes/key.txt': SET_BLOB } }],
    ['below a copy of the folder', { tree: { 'old/evals/issue/labels/v1/set.json': OTHER_BLOB } }],
    ['above the working directory', { top: '/', tree: { 'project/evals/issue/labels/set.json': OTHER_BLOB } }],
  ];

  it.each(KEY_PLACES)('refuses a commit that holds the answer key %s', async (_where, world) => {
    // ARRANGE
    const expected = 'holds the answer key';
    // ACT
    const actual = await score(world);
    // ASSERT
    expect([actual.code, actual.tasks, actual.stored]).toEqual([2, [], []]);
    expect(actual.err).toContain(expected);
  });

  const INSIDE_PLACES: readonly (World & { readonly where: string })[] = [
    { where: 'in its folder', top: '/project', tree: { 'keys/set.json': OTHER_BLOB } },
    { where: 'in the default folder', top: '/project', tree: { 'evals/issue/labels/set.json': OTHER_BLOB } },
    { where: 'in the root', top: '/project/keys', tree: { 'corrections.json': OTHER_BLOB } },
  ];

  it.each(INSIDE_PLACES)(
    'refuses a commit that holds a set $where when --set names another folder inside',
    async ({ top, tree }) => {
      // ARRANGE
      const files = { '/project/keys/set.json': JSON.stringify(scoreSet()), '/project/keys/corrections.json': '[]' };
      // ACT
      const actual = await score({ argv: ['--model', 'm1', '--set', 'keys'], files, tree, top });
      // ASSERT
      expect([actual.code, actual.tasks]).toEqual([2, []]);
      expect(actual.err).toContain('holds the answer key');
    },
  );

  it('searches the commit without the git variables of a hook', async () => {
    // ARRANGE
    const variables = { GIT_CEILING_DIRECTORIES: '/project', PATH: '/bin' };
    // ACT
    const actual = await score({ seed: { variables } });
    // ASSERT
    expect(actual.ran.map(({ environment }) => environment)).toEqual([
      { PATH: '/bin' },
      { PATH: '/bin' },
      { PATH: '/bin' },
    ]);
  });

  const OUTSIDE_PLACES: readonly (readonly [string, Readonly<Record<string, string>>])[] = [
    ['the default folder', { 'evals/issue/labels/set.json': OTHER_BLOB }],
    ['the end of the path of the set', { 'keys/set.json': OTHER_BLOB }],
  ];

  it.each(OUTSIDE_PLACES)(
    'refuses a commit that holds a set in %s when --set names a folder outside',
    async (_where, tree) => {
      // ARRANGE
      const files = { '/copy/keys/set.json': JSON.stringify(scoreSet()), '/copy/keys/corrections.json': '[]' };
      // ACT
      const actual = await score({ argv: ['--model', 'm1', '--set', '/copy/keys'], files, tree });
      // ASSERT
      expect([actual.code, actual.tasks]).toEqual([2, []]);
      expect(actual.err).toContain('holds the answer key');
    },
  );

  it('ends at once when a result cannot be written, and starts no further case', async () => {
    // ARRANGE
    let writes = 0;
    const beforeWrite = () => {
      writes += 1;
      if (writes > 1) throw new Error('ENOSPC: no space left on device');
    };
    // ACT
    const actual = await score({ argv: ['--model', 'm1', '--parallel', '1'], beforeWrite });
    // ASSERT
    expect([actual.code, actual.tasks.length, actual.out]).toEqual([2, 1, '']);
    expect(actual.err).toContain('cannot write the result');
    expect(actual.err).toContain('no space left on device');
  });

  it('starts no further case beside others when one write fails', async () => {
    // ARRANGE
    let writes = 0;
    const beforeWrite = () => {
      writes += 1;
      if (writes === 2) throw new Error('EIO: i/o error');
    };
    // ACT
    const actual = await score({ argv: ['--model', 'm1', '--parallel', '2'], beforeWrite });
    // ASSERT
    expect([actual.code, actual.tasks.length]).toEqual([2, 2]);
  });

  it('starts no agent when the first write fails', async () => {
    // ARRANGE
    const beforeWrite = () => {
      throw new Error('EACCES: permission denied');
    };
    // ACT
    const actual = await score({ beforeWrite });
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([2, []]);
    expect(actual.err).toContain('cannot write the result');
  });
});

describe('edge cases', () => {
  it('runs only the cases that --only names and judges no bar', async () => {
    // ARRANGE
    const set = { ...scoreSet(), bars: { type: 2, domain: 2 } };
    const expected = [
      'Partial run: --only ran 2 of 4 cases. No bar is judged.',
      '| type | agent | 2 of 2 | 2 of 2 | not judged | no |',
    ];
    // ACT
    const actual = await score({ argv: ['--model', 'm1', '--only', 'case-01,case-02'], set });
    // ASSERT
    expect([actual.code, actual.tasks.length]).toEqual([1, 2]);
    expect(lines(actual.out)).toEqual(expect.arrayContaining(expected));
  });

  it('reports a stand-in as a stand-in, which never meets a bar', async () => {
    // ARRANGE
    const expected = [
      'Stand-in: a script answered in place of copilot. This run measures no model, and no bar is judged.',
      '| type | agent | 4 of 4 | 4 of 4 | not judged | no |',
    ];
    // ACT
    const actual = await score({ traits: { standIn: true } });
    // ASSERT
    expect([actual.code, lines(actual.out)]).toEqual([1, expect.arrayContaining(expected)]);
    expect(resultOf(actual)).toMatchObject({ standIn: true });
  });

  it('says before it starts Claude that only the Maintainer may ask for it, as AGENTS.md here says', async () => {
    // ARRANGE
    const expected = 'AGENTS.md allows a run on Claude only when the Maintainer asks for it';
    const files = { '/project/AGENTS.md': readFileSync(join(sourceTreeRoot(), 'AGENTS.md'), 'utf8') };
    // ACT
    const claude = await score({ argv: ['--model', 'm1', '--agent', 'claude'], files });
    const copilot = await score();
    // ASSERT
    expect(claude.err.split('\n')[0]).toContain(expected);
    expect(copilot.err).not.toContain(expected);
  });

  it('starts no further case after 3 failures of the run itself in a row, and says that it is incomplete', async () => {
    // ARRANGE
    const expected = [
      'Incomplete: 0 of 4 cases have an answer. A case without one is wrong, and --continue runs it. No bar is judged.',
      '- [case-04](https://github.com/octocat/tools/issues/40): not run',
    ];
    // ACT
    const actual = await score({ argv: ['--model', 'm1', '--parallel', '1'], answer: noQuota });
    // ASSERT
    expect([actual.code, actual.tasks.length]).toEqual([1, 3]);
    expect(actual.err).toContain('3 runs failed in a row, so no further case starts');
    expect(lines(actual.out)).toEqual(expect.arrayContaining(expected));
    expect(resultOf(actual)).toMatchObject({ complete: false });
  });

  it('counts only failures in a row, and none for a refused answer', async () => {
    // ARRANGE
    const cases = Array.from({ length: 7 }, (_, index) => ({ ...scoreSet().cases[0], id: `case-1${index}` }));
    let count = 0;
    const answer = (): Partial<AgentAnswer> => {
      count += 1;
      return count % 3 === 0 ? { output: 'I cannot decide.' } : noQuota();
    };
    // ACT
    const actual = await score({ argv: ['--model', 'm1', '--parallel', '1'], set: { ...scoreSet(), cases }, answer });
    // ASSERT
    expect(actual.tasks).toHaveLength(7);
  });

  const ENDINGS: readonly (readonly [string, Partial<AgentAnswer>, string])[] = [
    ['another exit code', noQuota(), 'run-failed'],
    ['an error of the agent with code 0', { failure: 'quota exceeded' }, 'run-failed'],
    ['silence of the model with code 0', { output: '', modelAnswered: false, stderr: 'quota exceeded' }, 'run-failed'],
    ['an answer that starts like an error', { output: 'error: I cannot decide.' }, 'refused'],
    ['a timeout before the model said anything', { timedOut: true, modelAnswered: false }, 'run-failed'],
    ['a triage of more than 10 minutes', { timedOut: true, exitCode: -1, modelAnswered: true }, 'refused'],
    ['a timeout that tells nothing about the model', { timedOut: true, exitCode: -1 }, 'refused'],
    ['an answer that is no proposal', { output: '{"fields":{}}' }, 'refused'],
  ];

  it.each(ENDINGS)('stores %s as its own kind', async (_what, answer, kind) => {
    // ARRANGE
    const expected = { results: { 'case-01': { agent: { kind } } } };
    const answered = (task: AgentTask) => ({ ...answerFor(RIGHT, task), ...answer });
    // ACT
    const actual = await score({ argv: ['--model', 'm1', '--only', 'case-01'], answer: answered });
    // ASSERT
    expect(resultOf(actual)).toMatchObject(expected);
  });

  it('gives a missed bar no pass because of the rules beside the agent', async () => {
    // ARRANGE
    const picks: Picks = {
      ...RIGHT,
      'Add an option': ['bug', ['markdown']],
      'Tidy the workflow': ['feature', ['none']],
    };
    // ACT
    const actual = await score({ picks });
    // ASSERT
    expect(lines(actual.out)).toContain('| type | keyword rule | 4 of 4 | 4 of 4 | 3 of 4 | yes |');
    expect(actual.code).toBe(1);
  });

  it('writes the result after each case', async () => {
    // ARRANGE
    const written: string[] = [];
    const seen: number[] = [];
    const answer = (task: AgentTask) => {
      seen.push(written.length);
      return answerFor(RIGHT, task);
    };
    const beforeWrite = (path: string) => void written.push(path);
    // ACT
    await score({ argv: ['--model', 'm1', '--parallel', '1'], answer, beforeWrite });
    // ASSERT
    expect(seen).toEqual([1, 2, 3, 4]);
  });

  it('counts none as the commonest answer where most tickets have it', async () => {
    // ARRANGE
    const none = { must: ['none'], may: ['none'] };
    const cases = scoreSet().cases.map((each, index) =>
      index === 0 ? each : { ...each, expected: { ...each.expected, domain: none } },
    );
    // ACT
    const actual = await score({ set: { ...scoreSet(), cases } });
    // ASSERT
    expect(lines(actual.out)).toContain('| domain | always the commonest | 3 of 4 | 3 of 4 | 3 of 4 | yes |');
    expect(lines(actual.out)).toContain('Always the commonest names bug for type and none for domain in every case.');
  });

  it('names a result by its time and by a part that no other result has', async () => {
    // ARRANGE
    const expected = `${SCORES}/2026-12-30T100000000Z-00000001.json`;
    // ACT
    const actual = await score();
    // ASSERT
    expect(fileOf(actual)).toBe(expected);
  });

  it('prints the name of a case without control characters while it runs', async () => {
    // ARRANGE
    const cases = [{ ...scoreSet().cases[0], id: 'case\u001b[2J-01' }];
    const set = { ...scoreSet(), bars: { type: 1, domain: 1 }, cases };
    // ACT
    const actual = await score({ set });
    // ASSERT
    expect(actual.code).toBe(0);
    expect(`${actual.err}${actual.out}`).not.toMatch(/[^\P{Cc}\n]|\p{Cf}/u);
  });

  it('prints text from a ticket or an agent without control characters', async () => {
    // ARRANGE
    const escape = '\u001b]0;owned\u0007\u009b2J\u202e';
    const picks: Picks = { ...RIGHT, 'Add an option': ['bug', ['markdown']] };
    const answer = (task: AgentTask) => {
      if (titleIn(task.message) === 'Tidy the workflow') return { exitCode: 1, stderr: `failed${escape}` };
      const output = String(answerFor(picks, task).output).replaceAll('because', `because${escape}`);
      return { ...answerFor(picks, task), output };
    };
    const corrections = [{ ...correct('case-01', 'type', 'feature'), reason: `why${escape}` }];
    // ACT
    const plain = await score({ answer, corrections });
    const json = await score({ answer, corrections, argv: ['--model', 'm1', '--json'] });
    // ASSERT
    expect(`${plain.out}${plain.err}${json.out}`).not.toMatch(/[^\P{Cc}\n]|\p{Cf}/u);
    expect(plain.out).toContain('case-04');
  });
});
