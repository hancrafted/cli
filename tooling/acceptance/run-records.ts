import { existsSync, globSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { runHancrafted } from './hancrafted.ts';
import { type Tree } from './layers.ts';

const RUN_RECORDS = '.hancrafted/runs';

const WORDS_TO_LOOK_FOR = 'words-to-look-for.txt';
const HOUR_MILLISECONDS = 3_600_000;
const MOST_LINES = 20;
const FIELDS = [
  'version',
  'startedAt',
  'command',
  'outcome',
  'durationMilliseconds',
  'safetyLayersOff',
  'tokens',
  'steps',
];
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

type Fields = Readonly<Record<string, unknown>>;

interface RunRecord {
  readonly folder: string;
  readonly fields: Fields;
  readonly writtenAt: number;
}

type Shown = Readonly<Record<string, (value: unknown, record: RunRecord) => string>>;

const isRecordOfFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const inOrderOfNames = (_key: string, value: unknown): unknown =>
  isRecordOfFields(value) ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1))) : value;

const asJson = (value: unknown): string => JSON.stringify(value, inOrderOfNames);

const asText = (value: unknown): string => (typeof value === 'string' ? value : asJson(value));

const isShortlyBefore = (value: unknown, writtenAt: number): boolean =>
  typeof value === 'string' && TIME.test(value) && Math.abs(writtenAt - Date.parse(value)) < HOUR_MILLISECONDS;

const isDuration = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value) && value >= 0;

const names = (value: unknown): string =>
  asJson(Array.isArray(value) && value.every((name) => typeof name === 'string') ? value.toSorted() : value);

const shownFields = (release: string): Shown => ({
  version: (value) => (value === release ? 'this release' : asText(value)),
  startedAt: (value, { writtenAt }) => (isShortlyBefore(value, writtenAt) ? 'now' : asText(value)),
  command: asText,
  outcome: asText,
  durationMilliseconds: (value) => (isDuration(value) ? 'a number' : `no number: ${asText(value)}`),
  tokens: asJson,
  steps: names,
});

const safetyFields = (): Shown => ({
  command: asText,
  outcome: asText,
  safetyLayersOff: names,
});

function lineOf(record: RunRecord, shown: Shown): string {
  const named = Object.entries(shown)
    .filter(([name]) => name in record.fields && (name !== 'steps' || 'outcome' in record.fields))
    .map(([name, show]) => `${name}: ${show(record.fields[name], record)}`);
  const others = Object.keys(record.fields).filter((name) => !FIELDS.includes(name));
  const location = record.folder === RUN_RECORDS ? '' : `${record.folder}: `;
  if (others.length > 0) named.push(`other fields: ${others.toSorted().join()}`);
  return location + named.join(', ');
}

const startOf = ({ fields }: RunRecord): string => String(fields.startedAt);

function shortened(lines: readonly string[]): readonly string[] {
  if (lines.length <= MOST_LINES) return lines;
  return [`${lines.length} records, here the oldest and the newest:`, lines[0], lines[lines.length - 1]];
}

function wordsIn(project: string, records: readonly RunRecord[]): Tree {
  const file = join(project, WORDS_TO_LOOK_FOR);
  if (!existsSync(file)) return {};
  const words = readFileSync(file, 'utf8').trim().split('\n');
  const texts = records.map(({ fields }) => JSON.stringify(fields));
  const lines = words.map((word) => `${word}: ${texts.some((text) => text.includes(word)) ? 'yes' : 'no'}\n`);
  return { 'observed/words-in-the-run-records.txt': lines.join('') };
}

function filesIn(project: string): string[] {
  const folders = globSync(`**/${RUN_RECORDS}`, { cwd: project }).filter((path) =>
    statSync(join(project, path)).isDirectory(),
  );
  return folders.flatMap((folder) => readdirSync(join(project, folder)).map((name) => join(folder, name)));
}

function readRecord(project: string, file: string): RunRecord {
  const path = join(project, file);
  const fields = JSON.parse(readFileSync(path, 'utf8')) as Fields;
  return { folder: dirname(file), fields, writtenAt: statSync(path).mtimeMs };
}

const observer =
  (shownFor: (release: string) => Shown) =>
  (project: string): Tree => {
    const files = filesIn(project);
    const records = files
      .filter((path) => path.endsWith('.json'))
      .map((path) => readRecord(project, path))
      .toSorted((a, b) => (startOf(a) < startOf(b) ? -1 : 1));
    if (records.length === 0) return {};
    const shown = shownFor(runHancrafted(['version'], { cwd: project }).stdout.trim());
    const others = files
      .filter((path) => !path.endsWith('.json'))
      .map((path) => `${path}: ${readFileSync(join(project, path), 'utf8').trim()}`);
    const lines = [...others, ...shortened(records.map((record) => lineOf(record, shown)))];
    return { 'observed/run-records.txt': `${lines.join('\n')}\n`, ...wordsIn(project, records) };
  };

export const observeRunRecords = observer(shownFields);
export const observeSafetyLayers = observer(safetyFields);
