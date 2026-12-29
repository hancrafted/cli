import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, matchesGlob } from 'node:path';
import { parseArgs } from 'node:util';
import { eventsOf } from './short-check-events.ts';
import { HOSTS, type Answer, type Host, type SubagentAnswer } from './short-check-hosts.ts';
import { CHECKS, checkNamed, type Check, type Fact, type Trial } from './short-check-questions.ts';

const TIMEOUT_MILLISECONDS = 300_000;
const INDEX_PATH = /\bindex\b[^\s'"]*\.md/;
const CONTROLS = ['visions', 'hooks', 'document'] as const;

type Verdict =
  | 'named'
  | 'named in part'
  | 'not named'
  | 'opened every file'
  | 'did not open every file'
  | 'used a tool'
  | 'was told the answer'
  | 'did not receive every part'
  | 'started no subagent'
  | 'gave no answer';

interface Outcome {
  readonly verdict: Verdict;
  readonly evidence: string;
}

interface Row {
  readonly name: string;
  readonly attempt: number;
  readonly outcome: Outcome;
}

interface Exit {
  readonly stdout: string;
  readonly failure?: string;
}

function run(binary: string, { args, folder }: Trial): Promise<Exit> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    const child = spawn(binary, args, {
      cwd: folder,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: TIMEOUT_MILLISECONDS,
    });
    child.stdout.on('data', (chunk) => (stdout += String(chunk)));
    child.stderr.on('data', (chunk) => (stderr += String(chunk)));
    child.on('error', (error) => resolve({ stdout, failure: error.message }));
    child.on('exit', (_code, signal) => {
      if (signal === null) return;
      child.stdout.destroy();
      child.stderr.destroy();
      resolve({ stdout, failure: `stopped by ${signal}` });
    });
    child.on('close', (code) => {
      const last = `exit ${code}: ${stdout.trim().split('\n').at(-1) || stderr.trim()}`;
      resolve(code === 0 ? { stdout } : { stdout, failure: last });
    });
  });
}

async function runWithTranscript(binary: string, trial: Trial): Promise<Exit> {
  const { stdout, failure } = await run(binary, trial);
  try {
    const transcript = trial.transcriptOf?.(eventsOf(stdout));
    if (transcript === undefined) return { stdout, failure };
    return { stdout: `${stdout}\n${readFileSync(new URL(transcript), 'utf8')}`, failure };
  } catch (error) {
    return { stdout, failure: failure ?? `the subagent left no transcript: ${String(error)}` };
  }
}

function isNamed({ id, phrase }: Fact, facts: readonly Fact[], text: string): boolean {
  const position = text.indexOf(phrase);
  const idBefore = text.lastIndexOf(id, position);
  const others = facts.filter((fact) => fact.id !== id);
  return position >= 0 && text.includes(id) && others.every((other) => text.lastIndexOf(other.id, position) < idBefore);
}

function verdictOf(facts: readonly Fact[], text: string): Verdict {
  if (facts.every((fact) => isNamed(fact, facts, text))) return 'named';
  return facts.some(({ phrase }) => text.includes(phrase)) ? 'named in part' : 'not named';
}

const PATH_END = /[\s"'\\;|&)]/;

function isOpened(path: string, toolCalls: readonly string[]): boolean {
  const folder = `${dirname(path)}/`;
  const patterns = toolCalls.flatMap((call) =>
    call
      .split(folder)
      .slice(1)
      .map((rest) => folder + rest.split(PATH_END, 1).join('')),
  );
  return patterns.some((pattern) => matchesGlob(path, pattern));
}

function judgeOpened(mustOpen: readonly string[], { text, toolCalls }: Answer): Outcome {
  const missing = mustOpen.filter((path) => !isOpened(path, toolCalls));
  if (missing.length === 0) return { verdict: 'opened every file', evidence: text };
  return { verdict: 'did not open every file', evidence: `not opened: ${missing.join(', ')}` };
}

function judgeAnswer({ facts, mayUseTools }: Check, { mustOpen }: Trial, answer: Answer): Outcome {
  const { text, toolCalls } = answer;
  if (mustOpen !== undefined) return judgeOpened(mustOpen, answer);
  if (toolCalls.length > 0 && !mayUseTools) return { verdict: 'used a tool', evidence: toolCalls.join(', ') };
  const index = toolCalls.some((call) => INDEX_PATH.test(call)) ? 'an index' : 'no index';
  return { verdict: verdictOf(facts, text), evidence: mayUseTools ? `[opened ${index}] ${text}` : text };
}

function judgeSubagent(check: Check, trial: Trial, answer: SubagentAnswer): Outcome {
  const { parts, mustOpen } = trial;
  const { messages, received, isTaskHidden = false } = answer;
  if (mustOpen === undefined && check.facts.some(({ phrase }) => messages.includes(phrase)))
    return { verdict: 'was told the answer', evidence: messages };
  const missing = Object.keys(parts).filter((part) => received?.includes(parts[part] ?? '') === false);
  if (missing.length > 0)
    return { verdict: 'did not receive every part', evidence: `not whole: ${missing.join(', ')}` };
  const outcome = judgeAnswer(check, trial, answer);
  return isTaskHidden ? { ...outcome, evidence: `[its task is unreadable] ${outcome.evidence}` } : outcome;
}

function judge(check: Check, trial: Trial, { stdout, failure }: Exit): Outcome {
  if (failure !== undefined) return { verdict: 'gave no answer', evidence: failure };
  const answer = trial.read(eventsOf(stdout));
  if (answer === undefined) return { verdict: 'started no subagent', evidence: lastLineOf(stdout) };
  if (answer.text.trim() + answer.toolCalls.join('') === '')
    return { verdict: 'gave no answer', evidence: `exit 0: ${lastLineOf(stdout)}` };
  return 'messages' in answer ? judgeSubagent(check, trial, answer) : judgeAnswer(check, trial, answer);
}

const lastLineOf = (stdout: string): string => stdout.trim().split('\n').at(-1) ?? '';

const oneLine = (text: string): string => text.trim().replace(/\s+/g, ' ').replaceAll('|', '/').slice(0, 400);

interface Request {
  readonly hosts: readonly (readonly [string, Host])[];
  readonly check: string;
  readonly attempts: number;
  readonly without: string | undefined;
  readonly keep: string | undefined;
}

function readRequest(): Request {
  const { positionals: names, values } = parseArgs({
    allowPositionals: true,
    options: {
      check: { type: 'string', default: 'session' },
      attempts: { type: 'string', default: '3' },
      keep: { type: 'string' },
      'without-visions': { type: 'boolean', default: false },
      'without-hooks': { type: 'boolean', default: false },
      'without-document': { type: 'boolean', default: false },
    },
  });
  const isKnown = names.length > 0 && names.every((name) => Object.hasOwn(HOSTS, name));
  if (!isKnown || !Object.hasOwn(CHECKS, values.check) || !/^[1-9]\d*$/.test(values.attempts))
    throw new Error(
      `usage: node scripts/short-check.ts <host harness>... [--check ${Object.keys(CHECKS).join('|')}] [--attempts 3] [--keep <folder>] [--without-visions|--without-hooks|--without-document]; host harnesses: ${Object.keys(HOSTS).join(', ')}`,
    );
  return {
    hosts: Object.entries(HOSTS).filter(([name]) => names.includes(name)),
    check: values.check,
    attempts: Number(values.attempts),
    without: CONTROLS.find((control) => values[`without-${control}`]),
    keep: values.keep,
  };
}

function askAll({ hosts, attempts, check: checkName, without, keep }: Request, check: Check): Promise<Row[]> {
  const root = mkdtempSync(join(tmpdir(), 'short-check-'));
  process.once('exit', () => rmSync(root, { recursive: true, force: true }));
  process.once('SIGINT', () => process.exit(130));
  if (keep !== undefined) mkdirSync(keep, { recursive: true });
  const trials = hosts.flatMap(([name, host]) =>
    Array.from({ length: attempts }, (_, index) => ({
      name,
      host,
      attempt: index + 1,
      trial: check.prepare(host, root, without),
    })),
  );
  return Promise.all(
    trials.map(async ({ name, host, attempt, trial }): Promise<Row> => {
      const exit = await runWithTranscript(host.binary, trial);
      const file = [checkName, ...(without === undefined ? [] : ['without', without]), name, attempt].join('-');
      if (keep !== undefined) writeFileSync(join(keep, `${file}.jsonl`), exit.stdout);
      return { name: [name, trial.subagentType ?? []].flat().join(' '), attempt, outcome: judge(check, trial, exit) };
    }),
  );
}

function expectedVerdicts(without: string | undefined): Verdict[] {
  if (without === undefined) return ['named', 'opened every file'];
  return without === 'hooks' ? ['not named', 'used a tool'] : ['not named', 'did not open every file'];
}

function checkFor({ check: name, without }: Request): Check {
  const check = checkNamed(name);
  if (check === undefined) throw new Error(`there is no check ${name}`);
  if (without !== undefined && !check.controls.includes(without))
    throw new Error(`--check ${name} has no --without-${without}`);
  return check;
}

async function main(): Promise<number> {
  const request = readRequest();
  const check = checkFor(request);
  const expected = expectedVerdicts(request.without);
  const rows = await askAll(request, check);
  const facts = check.facts.map(({ id, phrase }) => `${id} · ${phrase}`).join('; ');
  const asked = facts === '' ? 'Gave an ordinary task.' : `Asked for: ${facts}.`;
  console.log(`${asked} Expected: ${expected.join(' or ')}. ${check.place}\n`);
  console.log('| Host harness | Attempt | Result | Verdict | Evidence |\n| --- | --- | --- | --- | --- |');
  for (const { name, attempt, outcome } of rows)
    console.log(
      `| ${name} | ${attempt} | ${expected.includes(outcome.verdict) ? 'pass' : 'FAIL'} | ${outcome.verdict} | ${oneLine(outcome.evidence)} |`,
    );
  return rows.every(({ outcome }) => expected.includes(outcome.verdict)) ? 0 : 1;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
