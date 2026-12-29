import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inTemporaryFolder, invoke, platformShape, withoutVariables, writeStubTool } from './binary-smoke-tools.ts';

const MARKDOWN_CONFIG = `body-structure:
  rules:
    - ruleId: notes
      folders: [docs/notes/]
      intent: A note opens with a title.
      maxLevel: 2
      headings:
        - { purpose: heading, level: 1 }
`;

interface MarkdownReport {
  result?: { summary?: { governedFiles?: number }; files?: { path?: string }[] };
}

function markdownCheck(binary: string, cwd: string) {
  const answer = invoke({ command: binary, args: ['markdown', 'check'], cwd });
  let report: MarkdownReport = {};
  try {
    report = JSON.parse(answer.stdout) as MarkdownReport;
  } catch {
    report = {};
  }
  const paths = report.result?.files?.map((file) => file.path) ?? [];
  const seen = `exit ${answer.code}: ${answer.stdout.trim()} ${answer.stderr.trim()}`;
  return { code: answer.code, governed: report.result?.summary?.governedFiles, paths, seen };
}

function markdownProblems(binary: string, cwd: string): string[] {
  const notes = join(cwd, 'docs', 'notes');
  mkdirSync(notes, { recursive: true });
  writeFileSync(join(cwd, 'markdown-harness.config.yaml'), MARKDOWN_CONFIG);
  writeFileSync(join(notes, 'good.md'), '# Good\n');
  const clean = markdownCheck(binary, cwd);
  writeFileSync(join(notes, 'bad.md'), 'no title\n');
  const dirty = markdownCheck(binary, cwd);
  const problems: string[] = [];
  if (clean.code !== 0 || clean.governed !== 1) problems.push(`markdown check on a good note: ${clean.seen}`);
  if (dirty.code !== 1 || dirty.paths.join() !== 'docs/notes/bad.md')
    problems.push(`markdown check with a bad note: ${dirty.seen}`);
  return problems;
}

const INHERITED_PREFIXES = ['STUB_', 'GIT_', 'HANCRAFTED_'];

const isolatedEnvironment = (): NodeJS.ProcessEnv =>
  INHERITED_PREFIXES.reduce((environment, prefix) => withoutVariables(prefix, environment), process.env);

const TINY_PACKAGE = { name: 'tiny', private: true, scripts: { lint: 'node -e "process.exit(0)"' } };

function tinyProject(cwd: string, environment: NodeJS.ProcessEnv): string[] {
  const bin = join(cwd, 'node_modules', '.bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(cwd, 'package.json'), JSON.stringify(TINY_PACKAGE));
  writeStubTool(bin, 'vitest');
  writeStubTool(bin, 'tsc', 'STUB_TSC_EXIT');
  const init = invoke({ command: 'git', args: ['init', '--quiet'], cwd, env: environment });
  return init.code === 0 ? [] : [`git init: exit ${init.code}: ${init.stderr.trim()}`];
}

interface Verdict {
  stubExit: number;
  code: number;
  line: string;
}

const VERDICTS: readonly Verdict[] = [
  { stubExit: 0, code: 0, line: 'verify:all: PASS' },
  { stubExit: 1, code: 1, line: 'verify:all: FAIL in test' },
];

function verdictProblems(binary: string, cwd: string, expected: Verdict): string[] {
  const log = join(cwd, 'calls.log');
  writeFileSync(log, '');
  const env = {
    ...isolatedEnvironment(),
    HANCRAFTED_SLOTS: 'off',
    STUB_LOG: log,
    STUB_EXIT: String(expected.stubExit),
  };
  const answer = invoke({ command: binary, args: ['verify', 'all'], cwd, env });
  const output = `${answer.stdout}${answer.stderr}`;
  const label = `verify all with vitest exiting ${expected.stubExit}`;
  const problems: string[] = [];
  if (answer.code !== expected.code || !output.includes(expected.line))
    problems.push(`${label}: exit ${answer.code}, expected ${expected.code} and '${expected.line}': ${output.trim()}`);
  if (!/^vitest run\b/m.test(readFileSync(log, 'utf8'))) problems.push(`${label}: vitest run was never called`);
  return problems;
}

function verifyProblems(binary: string, cwd: string): string[] {
  const setup = tinyProject(cwd, isolatedEnvironment());
  if (setup.length > 0) return setup;
  return VERDICTS.flatMap((expected) => verdictProblems(binary, cwd, expected));
}

function slotProblems(binary: string, state: string): string[] {
  const env = { ...isolatedEnvironment(), HANCRAFTED_SLOTS: 'on', HANCRAFTED_STATE_DIRECTORY: state };
  const answer = invoke({ command: binary, args: ['slot'], cwd: state, env });
  const [first = ''] = answer.stdout.split('\n');
  const saysOff = first.startsWith('slot pool: off');
  const expected = first.startsWith('slot pool: ') && saysOff === !platformShape.boundsSlots;
  if (answer.code === 0 && expected) return [];
  return [`slot: exit ${answer.code}: first line ${JSON.stringify(first)}: ${answer.stderr.trim()}`];
}

export function projectProblems(binary: string): string[] {
  return [markdownProblems, verifyProblems, slotProblems].flatMap((check) =>
    inTemporaryFolder('binary-smoke-project-', (folder) => check(binary, folder)),
  );
}
