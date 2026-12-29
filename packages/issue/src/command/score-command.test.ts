import { memoryAgentHarness, memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, AgentAnswer, AgentHarness, AgentTask, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import { scoreSet } from '../fixtures/score-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { createIssueCommand } from '../index.ts';

const cwd = '/project' as AbsolutePath;
const CONFIG_FILE = '/project/issue-triage.config.yaml';
const SET_FILE = '/project/evals/issue/labels/set.json';
const CORRECTIONS_FILE = '/project/evals/issue/labels/corrections.json';
const SCORES = '/state/issue/octocat/tools/scores';
const SKILL_ASSET = 'packages/issue/assets/triage/SKILL.md';
const KEY = 'sk-made-up-key';

type Picks = Readonly<Record<string, readonly [string, readonly string[]]>>;

const RIGHT: Picks = {
  'The markdown check is broken': ['bug', ['markdown']],
  'Add a slot command': ['feature', ['slots', 'markdown']],
  'Tidy the workflow': ['bug', ['none']],
  'Add an option': ['feature', ['markdown']],
};

const titleIn = (message: string): string => Object.keys(RIGHT).find((title) => message.includes(title)) ?? '';

function answerFor(picks: Picks, task: AgentTask): Partial<AgentAnswer> {
  const title = titleIn(task.message);
  const [type, domains] = picks[title] ?? ['bug', ['none']];
  const choice = (value: string) => ({ value, reason: `because ${value}`, quote: title });
  const fields = { type: [choice(type)], domain: domains.map(choice), concern: [] };
  return {
    output: JSON.stringify({ fields }),
    milliseconds: 2_000,
    usage: { inputTokens: 1_000, outputTokens: 50 },
  };
}

interface World {
  readonly argv?: readonly string[];
  readonly set?: unknown;
  readonly corrections?: unknown;
  readonly config?: unknown;
  readonly picks?: Picks;
  readonly answer?: (task: AgentTask) => Partial<AgentAnswer> | Promise<Partial<AgentAnswer>>;
  readonly refusal?: string;
  readonly seed?: MemorySeed;
  readonly live?: boolean;
  readonly apiKey?: string;
  readonly fetch?: typeof fetch;
  readonly files?: Readonly<Record<string, string>>;
}

const committed =
  (held: string): NonNullable<MemorySeed['respond']> =>
  () => ({ code: 0, stdout: held, stderr: '', milliseconds: 1 });

function filesOf({ set = scoreSet(), corrections = [], config = configDocument(), files = {} }: World) {
  return {
    [CONFIG_FILE]: stringify(config),
    [SET_FILE]: JSON.stringify(set),
    [CORRECTIONS_FILE]: JSON.stringify(corrections),
    ...files,
  };
}

const offline: typeof fetch = () => Promise.reject(new Error('no network in a test'));

function harnessOf({ picks = RIGHT, answer, refusal }: World) {
  const run = answer ?? ((task: AgentTask) => answerFor(picks, task));
  return memoryAgentHarness({ run, traits: refusal === undefined ? {} : { refusal } });
}

async function score(world: World = {}) {
  const ports = memoryPorts({
    files: filesOf(world),
    assets: { [SKILL_ASSET]: '# Triage' },
    startedAt: Date.UTC(2026, 11, 30, 10),
    ...world.seed,
  });
  const agentHarness = harnessOf(world);
  const written = { out: '', err: '' };
  const io: Io = {
    out: (text) => void (written.out += text),
    err: (text) => void (written.err += text),
    readStdin: async () => '',
  };
  const jev = { live: world.live ?? true, apiKey: world.apiKey, fetch: world.fetch ?? offline };
  const command = createIssueCommand({ ...ports, agentHarness: unused(), scoreHarness: agentHarness, jev });
  const code = await command.run(['score', 'labels', ...(world.argv ?? [])], io, cwd);
  const stored = (ports.fs.list(SCORES as AbsolutePath) ?? []).map((entry) => `${SCORES}/${entry.name}`).toSorted();
  const textOf = (suffix: string): string => {
    const read = ports.fs.read((stored.find((file) => file.endsWith(suffix)) ?? '/nothing') as AbsolutePath);
    return read.kind === 'text' ? read.text : '';
  };
  return { code, ...written, tasks: agentHarness.tasks(), stored, textOf, ran: ports.ran() };
}

const unused = (): AgentHarness => memoryAgentHarness({ run: () => Promise.reject(new Error('the wrong harness')) });

const lines = (text: string): string[] => text.split('\n');

const resultOf = (actual: Awaited<ReturnType<typeof score>>) => JSON.parse(actual.textOf('.json')) as never;

interface Asked {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: { model: string; state: string; questions: Record<string, Question> };
}

interface Question {
  readonly type: 'choice' | 'noul';
  readonly instructions: string;
  readonly criteria?: Record<string, string>;
}

const answerOfQuestion = (question: Question) =>
  question.type === 'choice'
    ? { type: 'choice', choice: 'bug' }
    : { type: 'noul', noul: question.instructions.includes('"markdown"') ? 0.5 : 0.49 };

const answersTo = ({ questions }: Asked['body']) =>
  Object.fromEntries(Object.entries(questions).map(([id, question]) => [id, answerOfQuestion(question)]));

function jevStandIn(respond?: (asked: Asked, count: number) => Response) {
  const asked: Asked[] = [];
  const fetched: typeof fetch = async (input, init) => {
    const body = JSON.parse(init?.body as string) as Asked['body'];
    const request = { url: input as string, headers: init?.headers as Record<string, string>, body };
    asked.push(request);
    if (respond !== undefined) return respond(request, asked.length);
    return Response.json({ answers: answersTo(body), usage: { input_tokens: 1_000_000, output_tokens: 0 } });
  };
  return { fetch: fetched, asked };
}

describe('success cases', () => {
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

  it('exits 0 and shows the agent beside the keyword rule when every bar is met', async () => {
    // ARRANGE
    const expected = [
      '| type | agent | 4 of 4 | 4 of 4 | 3 of 4 | yes |',
      '| type | keyword rule | 4 of 4 | 4 of 4 | 3 of 4 | yes |',
      '| domain | keyword rule | 3 of 4 | 3 of 4 | 3 of 4 | yes |',
      '| domain | agent | 4 of 4 | 4 of 4 | 3 of 4 | yes |',
    ];
    // ACT
    const actual = await score();
    // ASSERT
    expect([actual.code, lines(actual.out)]).toEqual([0, expect.arrayContaining(expected)]);
    expect(actual.textOf('.md')).toBe(actual.out);
  });

  it('stores the labels, reasons, quotes, time and usage of each case below the project of the tracker', async () => {
    // ARRANGE
    const expected = {
      agent: 'copilot',
      model: 'm',
      effort: null,
      codeAt: scoreSet().codeAt,
      complete: true,
      results: {
        'case-01': {
          agent: {
            proposal: { fields: { type: [{ value: 'bug', reason: 'because bug' }] } },
            milliseconds: 2_000,
            usage: { inputTokens: 1_000, outputTokens: 50 },
          },
        },
      },
    };
    // ACT
    const actual = await score({ argv: ['--model', 'm'] });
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

  it('asks Jev one choice for a field with one value and one yes or no for each other value', async () => {
    // ARRANGE
    const jev = jevStandIn();
    const expected = {
      url: 'https://router.requesty.ai/v1/systemone',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    };
    // ACT
    const actual = await score({ argv: ['--jev', '--parallel', '1'], apiKey: KEY, fetch: jev.fetch });
    const questions = Object.values(jev.asked[0]?.body.questions ?? {});
    // ASSERT
    expect(jev.asked[0]).toMatchObject(expected);
    expect(jev.asked[0]?.body.model).toBe('typesafe/jev-1.14.0');
    expect(jev.asked[0]?.body.state).toBe('The markdown check is broken\n\nBody of The markdown check is broken.');
    expect(questions.map((question) => question.type)).toEqual(['choice', 'noul', 'noul', 'noul', 'noul']);
    expect(questions[0]?.criteria).toEqual({ bug: 'a broken promise', feature: 'new behaviour' });
    expect(resultOf(actual)).toMatchObject({
      results: { 'case-01': { jev: { labels: { type: ['bug'], domain: ['markdown'], concern: [] } } } },
    });
    expect(lines(actual.out)).toContain('| type | Jev | 2 of 4 | 2 of 4 | 3 of 4 | no |');
  });

  it('computes the cost of Jev from the input tokens and says so', async () => {
    // ARRANGE
    const jev = jevStandIn();
    const expected = '0.176400 dollars, computed from 0.042 dollars per million input tokens plus 5%';
    // ACT
    const actual = await score({ argv: ['--jev'], apiKey: KEY, fetch: jev.fetch });
    // ASSERT
    expect(actual.out).toContain(expected);
    expect(actual.code).toBe(0);
  });

  it('names each miss with the case link, the named and the expected labels and the reason', async () => {
    // ARRANGE
    const picks: Picks = { ...RIGHT, 'Add an option': ['bug', ['slots']] };
    const expected = [
      '- [case-04](https://github.com/octocat/tools/issues/40) type: named bug, expected feature. Reason: because bug',
      '- [case-04](https://github.com/octocat/tools/issues/40) domain: named slots, expected markdown. Reason: because slots',
    ];
    // ACT
    const actual = await score({ picks });
    // ASSERT
    expect(lines(actual.out)).toEqual(expect.arrayContaining(expected));
  });

  it('scores before and after corrections and names each correction with its reason', async () => {
    // ARRANGE
    const corrections = [
      {
        case: 'case-03',
        field: 'type',
        expected: { must: ['feature'], may: ['feature'] },
        reason: 'it adds',
        by: 'han',
      },
    ];
    const expected = [
      '| type | agent | 4 of 4 | 3 of 4 | 3 of 4 | yes |',
      '- case-03 type: expected feature, by han: it adds',
    ];
    // ACT
    const actual = await score({ corrections });
    // ASSERT
    expect(lines(actual.out)).toEqual(expect.arrayContaining(expected));
  });

  it('marks a domain without any case as unproven', async () => {
    // ARRANGE
    const set = { ...scoreSet(), cases: scoreSet().cases.filter((each) => each.id !== 'case-02') };
    // ACT
    const actual = await score({ set });
    // ASSERT
    expect(lines(actual.out)).toContain('- domain: slots');
  });

  it('applies the corrections of today to a stored result without starting an agent', async () => {
    // ARRANGE
    const first = await score();
    const stored = first.stored.find((file) => file.endsWith('.json')) ?? '';
    const corrections = ['case-01', 'case-04'].map((id) => ({
      case: id,
      field: 'domain',
      expected: { must: ['slots'], may: ['slots'] },
      reason: 'moved',
      by: 'han',
    }));
    const files = { [stored]: first.textOf('.json') };
    // ACT
    const actual = await score({ argv: ['--rescore', stored], corrections, files, live: false, refusal: 'no' });
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([1, []]);
    expect(lines(actual.out)).toContain('| domain | agent | 4 of 4 | 2 of 4 | 3 of 4 | no |');
  });

  it('prints one object with --json', async () => {
    // ARRANGE
    const agent = expect.objectContaining({ field: 'type', scorer: 'agent', after: 4, met: true });
    const expected = { complete: true, scores: expect.arrayContaining([agent]) };
    // ACT
    const actual = await score({ argv: ['--json'] });
    // ASSERT
    expect(JSON.parse(actual.out)).toMatchObject(expected);
  });

  it('waits as Retry-After says when Jev answers 429, at most three times', async () => {
    // ARRANGE
    const later = () => new Response('', { status: 429, headers: { 'Retry-After': '7' } });
    const jev = jevStandIn(later);
    // ACT
    const actual = await score({ argv: ['--jev', '--only', 'case-01'], apiKey: KEY, fetch: jev.fetch });
    // ASSERT
    expect(jev.asked).toHaveLength(4);
    expect(resultOf(actual)).toMatchObject({
      results: { 'case-01': { jev: { problems: ['requesty.ai answered 429'], milliseconds: 21_000 } } },
    });
  });
});

describe('failure cases', () => {
  it('counts a failed and a refused case as wrong and names why', async () => {
    // ARRANGE
    const answer = (task: AgentTask) => {
      if (titleIn(task.message) === 'Add an option') return Promise.reject(new Error('cannot isolate'));
      if (titleIn(task.message) === 'Tidy the workflow') return { output: 'I cannot decide.' };
      return answerFor(RIGHT, task);
    };
    const expected = [
      '| type | agent | 2 of 4 | 2 of 4 | 3 of 4 | no |',
      '- [case-03](https://github.com/octocat/tools/issues/30): read the answer: the answer holds no JSON object',
      '- [case-04](https://github.com/octocat/tools/issues/40): run the agent: cannot isolate',
    ];
    // ACT
    const actual = await score({ answer });
    // ASSERT
    expect([actual.code, lines(actual.out)]).toEqual([1, expect.arrayContaining(expected)]);
  });

  it('counts a case that Jev refuses as wrong for Jev and lists it', async () => {
    // ARRANGE
    const refuse = () => Response.json({ answers: { q0: { type: 'refusal' } } });
    const jev = jevStandIn(refuse);
    // ACT
    const actual = await score({ argv: ['--jev'], apiKey: KEY, fetch: jev.fetch });
    // ASSERT
    expect(actual.out).toContain('| type | Jev | 0 of 4 |');
    expect(actual.out).toContain('Jev refused to answer');
    expect(actual.code).toBe(0);
  });

  it.each([
    ['the request fails', () => Promise.reject(new Error(`invalid header "Bearer ${KEY}"`))],
    ['requesty.ai refuses the key', () => Promise.resolve(new Response(KEY, { status: 401 }))],
  ])('prints and stores no key when %s', async (_when, fetched) => {
    // ARRANGE
    const argv = ['--jev', '--only', 'case-01'];
    // ACT
    const actual = await score({ argv, apiKey: KEY, fetch: fetched });
    const everything = `${actual.out}${actual.err}${actual.textOf('.json')}${actual.textOf('.md')}`;
    // ASSERT
    expect(everything).toContain('requesty.ai');
    expect(everything).not.toContain(KEY);
  });

  it.each([
    ['a real agent CLI without EVALS_LIVE=1', { refusal: 'set EVALS_LIVE=1 to opt in' }, 'set EVALS_LIVE=1 to opt in'],
    ['--jev without EVALS_LIVE=1', { argv: ['--jev'], apiKey: KEY, live: false }, 'set EVALS_LIVE=1 to opt in'],
    ['--jev without a key', { argv: ['--jev'] }, 'REQUESTY_API_KEY'],
    ['a case that the set does not hold', { argv: ['--only', 'case-09'] }, 'the set has no case "case-09"'],
    ['no tracker', { config: { ...configDocument(), tracker: undefined } }, 'the config names no tracker'],
    [
      'a commit that holds the answer key',
      { seed: { respond: committed('evals/issue/labels/set.json\n') } },
      'holds the answer key',
    ],
    [
      'a commit that the repository does not have',
      { seed: { respond: () => ({ code: 128, stdout: '', stderr: 'bad object', milliseconds: 1 }) } },
      'bad object',
    ],
    ['no set', { files: { [SET_FILE]: 'not JSON' } }, 'is not valid JSON'],
    ['an unknown subcommand', { argv: ['more'] }, 'score takes one word: labels'],
    ['--parallel 0', { argv: ['--parallel', '0'] }, '--parallel'],
    ['--rescore with --jev', { argv: ['--rescore', 'x.json', '--jev'] }, '--rescore starts no run'],
  ])('exits 2 and starts no agent for %s', async (_what, world: World, reason) => {
    // ARRANGE
    const given = world;
    // ACT
    const actual = await score(given);
    // ASSERT
    expect([actual.code, actual.tasks, actual.stored]).toEqual([2, [], []]);
    expect(actual.err).toContain(reason);
  });

  const correction = {
    case: 'case-01',
    field: 'type',
    expected: { must: ['bug'], may: ['bug'] },
    reason: 'r',
    by: 'han',
  };

  it.each([
    ['without a reason', { ...correction, reason: '' }, 'corrections[0].reason: must be a text that is not empty'],
    ['for an unknown case', { ...correction, case: 'case-09' }, 'corrections[0].case: the set has no case "case-09"'],
    [
      'for an unknown field',
      { ...correction, field: 'concern' },
      'corrections[0].field: the set scores no field "concern"',
    ],
    [
      'for an unknown value',
      { ...correction, expected: { must: ['chore'], may: ['chore'] } },
      'corrections[0].expected: the field has no value "chore"',
    ],
  ])('refuses a correction %s', async (_how, refused, problem) => {
    // ARRANGE
    const corrections = [refused];
    // ACT
    const actual = await score({ corrections });
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([2, []]);
    expect(lines(actual.err)).toContain(`issue score: ${problem}`);
  });

  it('refuses to rescore a result of another set', async () => {
    // ARRANGE
    const first = await score();
    const stored = first.stored.find((file) => file.endsWith('.json')) ?? '';
    const files = { [stored]: first.textOf('.json') };
    const set = { ...scoreSet(), bars: { type: 1, domain: 1 } };
    // ACT
    const actual = await score({ argv: ['--rescore', stored], files, set });
    // ASSERT
    expect(actual.code).toBe(2);
    expect(actual.err).toContain('was measured on another set');
  });
});

describe('edge cases', () => {
  it('runs only the cases that --only names and judges no bar', async () => {
    // ARRANGE
    const expected = 'Partial run: --only ran 2 of 4 cases. No bar is judged.';
    // ACT
    const actual = await score({ argv: ['--only', 'case-01,case-02'] });
    // ASSERT
    expect([actual.code, actual.tasks.length]).toEqual([1, 2]);
    expect(lines(actual.out)).toContain(expected);
    expect(lines(actual.out)).toContain('| type | agent | 2 of 2 | 2 of 2 | not judged | no |');
  });

  it('keeps each case as it ends, and a stopped run says that it is incomplete', async () => {
    // ARRANGE
    const first = await score({ argv: ['--parallel', '1'] });
    const stored = first.stored.find((file) => file.endsWith('.json')) ?? '';
    const whole = resultOf(first) as { results: Record<string, unknown> };
    const stopped = { ...whole, complete: false, results: { 'case-01': whole.results['case-01'] } };
    const files = { [stored]: JSON.stringify(stopped) };
    // ACT
    const actual = await score({ argv: ['--rescore', stored], files });
    // ASSERT
    expect(actual.code).toBe(1);
    expect(lines(actual.out)).toContain('Incomplete: 1 of 4 cases have a result. A case without one is wrong.');
    expect(lines(actual.out)).toContain('| type | agent | 1 of 4 | 1 of 4 | 3 of 4 | no |');
  });

  it('writes the result after each case', async () => {
    // ARRANGE
    let seen: number | undefined;
    const ports = memoryPorts({ files: filesOf({}), assets: { [SKILL_ASSET]: '# Triage' } });
    const resultsNow = () => {
      const [file] = ports.fs.list(SCORES as AbsolutePath) ?? [];
      const read = ports.fs.read(`${SCORES}/${file?.name}` as AbsolutePath);
      return read.kind === 'text' ? Object.keys((JSON.parse(read.text) as { results: object }).results).length : 0;
    };
    const run = (task: AgentTask) => {
      if (titleIn(task.message) === 'Add an option') seen = resultsNow();
      return answerFor(RIGHT, task);
    };
    const io: Io = { out: () => undefined, err: () => undefined, readStdin: async () => '' };
    const command = createIssueCommand({ ...ports, agentHarness: memoryAgentHarness({ run }) });
    // ACT
    await command.run(['score', 'labels', '--parallel', '1'], io, cwd);
    // ASSERT
    expect(seen).toBe(3);
  });

  it('prints text from a ticket or an agent without control characters', async () => {
    // ARRANGE
    const escape = '\u001b]0;owned\u0007\u009b2J\u202e';
    const picks: Picks = { ...RIGHT, 'Add an option': ['bug', ['markdown']] };
    const answer = (task: AgentTask) => ({
      ...answerFor(picks, task),
      output: String(answerFor(picks, task).output).replaceAll('because', `because${escape}`),
    });
    // ACT
    const plain = await score({ answer });
    const json = await score({ answer, argv: ['--json'] });
    // ASSERT
    expect(`${plain.out}${json.out}`).not.toMatch(/[^\P{Cc}\n]|\p{Cf}/u);
    expect(plain.out).toContain('case-04');
  });
});
