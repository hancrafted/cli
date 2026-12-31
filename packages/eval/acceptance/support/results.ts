import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { stringify } from 'yaml';
import type { Tree } from '../../../../tooling/acceptance/layers.ts';

export const SUITE = 'evals/skills/greeter';
export const RESULTS = join(SUITE, 'results');
export const STORE = 'evals/.promptfoo';

const WORKSPACE = 'stand-ins/claude.workspace';
const STORED_BEFORE = /^2026-01-0\dT08-00-00Z-[0-9a-f]{8}$/;
const NAME_OF_A_RUN = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-[0-9a-f]{8}$/;

interface Component {
  readonly pass: boolean;
  readonly reason: string;
  readonly assertion: { readonly type: string; readonly value?: unknown };
}

interface Row {
  readonly success: boolean;
  readonly error?: string | null;
  readonly provider: { readonly label: string };
  readonly testCase: { readonly metadata: { readonly id: string } };
  readonly response?: { readonly output?: string; readonly metadata?: { readonly regradedFrom?: string } };
  readonly gradingResult?: { readonly componentResults?: readonly Component[] } | null;
}

interface Span {
  readonly name: string;
  readonly attributes: Readonly<Record<string, unknown>>;
}

function inOrder(items: readonly object[]): string {
  const sorted = items.map((item) => JSON.stringify(item)).toSorted();
  return stringify(
    sorted.map((text) => JSON.parse(text)),
    { lineWidth: 0 },
  );
}

const graderOf = ({ pass, reason, assertion: { type, value } }: Component) => ({
  grader: typeof value === 'string' && value.startsWith('file://') ? value : type,
  passed: pass,
  reason,
});

const rowOf = ({ success, error, provider, testCase, response, gradingResult }: Row) => ({
  case: testCase.metadata.id,
  agent: provider.label,
  reply: response?.output,
  passed: success,
  ...(gradingResult?.componentResults ? { graders: gradingResult.componentResults.map(graderOf) } : { error }),
  regradedFrom: response?.metadata?.regradedFrom,
});

const moreThanOneWord = ([, value]: [string, unknown]): boolean => typeof value === 'string' && /\S\s+\S/.test(value);

const spanOf = ({ name, attributes }: Span) => ({
  span: name,
  ...Object.fromEntries(Object.entries(attributes).filter(moreThanOneWord)),
});

const SHOWN: Readonly<Record<string, readonly [string, (text: string) => string]>> = {
  'report.md': ['report.md', (text) => text],
  'promptfoo.json': ['promptfoo.extract.yaml', (text) => inOrder(JSON.parse(text).results.results.map(rowOf))],
  'traces.json': ['traces.extract.yaml', (text) => inOrder(JSON.parse(text).spans.map(spanOf))],
};

function filesOf(folder: string): Tree {
  return Object.fromEntries(readdirSync(folder).map((name) => [name, readFileSync(join(folder, name), 'utf8')]));
}

function newRun(folder: string): Tree {
  const shown = Object.entries(filesOf(folder)).flatMap(([name, text]) => {
    const [title, extract] = SHOWN[name] ?? [];
    return title === undefined || extract === undefined ? [] : [[title, extract(text)]];
  });
  return shown.length === 0 ? { 'no-result.txt': 'the run stored no result\n' } : Object.fromEntries(shown);
}

function runs(project: string): Tree {
  const folder = join(project, RESULTS);
  const names = existsSync(folder) ? readdirSync(folder).toSorted() : [];
  const fresh = names.filter((name) => NAME_OF_A_RUN.test(name) && !STORED_BEFORE.test(name));
  return Object.fromEntries(
    names.flatMap((name) => {
      const isNew = fresh.includes(name);
      const title = isNew ? ['new-run', 'second-new-run'][fresh.indexOf(name)] : `stored/${name}`;
      const files = isNew ? newRun(join(folder, name)) : filesOf(join(folder, name));
      return Object.entries(files).map(([file, text]) => [join(title ?? name, file), text]);
    }),
  );
}

function viewer(project: string): Tree {
  const file = join(project, STORE, 'db/promptfoo.db');
  if (!existsSync(file)) return {};
  const database = new DatabaseSync(file, { readOnly: true });
  const stored = database.prepare('SELECT id FROM evals').all().length;
  database.close();
  return stored === 0 ? {} : { [join(STORE, 'db/promptfoo.db')]: `${stored} run for the viewer\n` };
}

function workspace(project: string): Tree {
  const record = join(project, WORKSPACE);
  if (!existsSync(record)) return {};
  const folder = readFileSync(record, 'utf8').trim();
  const place = folder.startsWith(project) ? 'inside the project' : 'outside the project';
  return { [WORKSPACE]: `${place}, ${existsSync(folder) ? 'still there' : 'removed after the run'}\n` };
}

export const observe = (project: string): Tree => ({ ...runs(project), ...viewer(project), ...workspace(project) });
