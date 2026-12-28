import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { withBlock } from './agents-blocks.ts';
import { eventsOf, HOSTS, type Answer, type Host } from './short-check-hosts.ts';

const GUIDE = 'AGENTS.md';
const TIMEOUT_MILLISECONDS = 120_000;
const TENET_HEADING = /^#### ([A-Z]{2}-\d{2}) · (.+)$/gm;

interface Tenet {
  readonly id: string;
  readonly name: string;
}

interface Outcome {
  readonly verdict: 'named' | 'not named' | 'used a tool' | 'gave no answer';
  readonly evidence: string;
}

interface Row {
  readonly name: string;
  readonly attempt: number;
  readonly outcome: Outcome;
}

function lastTenetOf(guide: string): Tenet {
  const [, id, name] = [...guide.matchAll(TENET_HEADING)].at(-1) ?? [];
  if (id === undefined || name === undefined) throw new Error(`${GUIDE} holds no tenet: run npm run gen:agents`);
  return { id, name };
}

function judge({ id, name }: Tenet, { text, toolCalls }: Answer, failure: string | undefined): Outcome {
  if (failure !== undefined) return { verdict: 'gave no answer', evidence: failure };
  if (toolCalls.length > 0) return { verdict: 'used a tool', evidence: toolCalls.join(', ') };
  return { verdict: text.includes(id) && text.includes(name) ? 'named' : 'not named', evidence: text };
}

function folderWithOnly(guide: string, root: string): string {
  const folder = mkdtempSync(join(root, 'attempt-'));
  writeFileSync(join(folder, GUIDE), guide);
  symlinkSync(GUIDE, join(folder, 'CLAUDE.md'));
  return folder;
}

function ask({ binary, args, read }: Host, cwd: string, tenet: Tenet): Promise<Outcome> {
  const question = `Which tenet has the ID ${tenet.id}? Answer with the ID and its exact name. Open no file and run no command. If you do not know it, say so.`;
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    const answer = (): Answer => read(eventsOf(stdout));
    const finish = (failure?: string): void => resolve(judge(tenet, answer(), failure));
    const child = spawn(binary, args(question), {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: TIMEOUT_MILLISECONDS,
    });
    child.stdout.on('data', (chunk) => (stdout += String(chunk)));
    child.stderr.on('data', (chunk) => (stderr += String(chunk)));
    child.on('error', (error) => finish(error.message));
    child.on('exit', (_code, signal) => {
      if (signal === null) return;
      child.stdout.destroy();
      child.stderr.destroy();
      finish(`stopped by ${signal}`);
    });
    child.on('close', (code) => {
      const isAnswered = code === 0 && answer().text.trim() + answer().toolCalls.join('') !== '';
      finish(isAnswered ? undefined : `exit ${code}: ${stdout.trim().split('\n').at(-1) || stderr.trim()}`);
    });
  });
}

const oneLine = (text: string): string => text.trim().replace(/\s+/g, ' ').replaceAll('|', '/').slice(0, 160);

interface Request {
  readonly names: readonly string[];
  readonly attempts: number;
  readonly withoutVisions: boolean;
}

function readRequest(): Request {
  const { positionals: names, values } = parseArgs({
    allowPositionals: true,
    options: { attempts: { type: 'string', default: '3' }, 'without-visions': { type: 'boolean', default: false } },
  });
  const isKnown = names.length > 0 && names.every((name) => Object.hasOwn(HOSTS, name));
  if (!isKnown || !/^[1-9]\d*$/.test(values.attempts))
    throw new Error(
      `usage: node scripts/short-check.ts <host harness>... [--attempts 3] [--without-visions]; host harnesses: ${Object.keys(HOSTS).join(', ')}`,
    );
  return { names, attempts: Number(values.attempts), withoutVisions: values['without-visions'] };
}

function askAll({ names, attempts }: Request, guide: string, tenet: Tenet): Promise<Row[]> {
  const root = mkdtempSync(join(tmpdir(), 'short-check-'));
  process.once('exit', () => rmSync(root, { recursive: true, force: true }));
  process.once('SIGINT', () => process.exit(130));
  const asked = Object.entries(HOSTS).filter(([name]) => names.includes(name));
  return Promise.all(
    asked.flatMap(([name, host]) =>
      Array.from({ length: attempts }, async (_, index) => ({
        name,
        attempt: index + 1,
        outcome: await ask(host, folderWithOnly(guide, root), tenet),
      })),
    ),
  );
}

const rowOf = ({ name, attempt, outcome }: Row, expected: string): string =>
  `| ${name} | ${attempt} | ${outcome.verdict === expected ? 'pass' : 'FAIL'} | ${outcome.verdict} | ${oneLine(outcome.evidence)} |`;

async function main(): Promise<number> {
  const request = readRequest();
  const guide = readFileSync(GUIDE, 'utf8');
  const tenet = lastTenetOf(guide);
  const expected = request.withoutVisions ? 'not named' : 'named';
  const given = request.withoutVisions ? withBlock(guide, { name: 'visions', lines: [] }) : guide;
  const rows = await askAll(request, given, tenet);
  console.log(`Tenet ${tenet.id} · ${tenet.name}; expected: ${expected}. The folder holds only ${GUIDE}.\n`);
  console.log('| Host harness | Attempt | Result | Verdict | Evidence |\n| --- | --- | --- | --- | --- |');
  for (const row of rows) console.log(rowOf(row, expected));
  return rows.every(({ outcome }) => outcome.verdict === expected) ? 0 : 1;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
