import { parseAst } from 'vite';

export type FileKind = 'text' | 'executable' | 'link';

export interface Content {
  readonly kind: FileKind;
  readonly text: string;
}

export type Files = ReadonlyMap<string, Content>;

export interface Approval {
  readonly path: string;
  readonly sha256: string;
  readonly approvedIn: string;
}

export interface Refusal {
  readonly path: string;
  readonly what: 'added' | 'changed' | 'removed';
  readonly sha256: string;
}

export interface Comparison {
  readonly base: Files;
  readonly head: Files;
  readonly approvals: readonly Approval[];
  readonly sha256Of: (text: string) => string;
}

const REMOVED = 'removed';

const ACCEPTANCE_FILE =
  /^((?:(?:packages|tooling)\/(?!node_modules\/)[^/]+\/acceptance|packages\/[^/]+\/fixtures\/conformance|tooling\/acceptance)\/)(.+)$/;
const CONFORMANCE = 'fixtures/conformance/';
const TEST_FILE = /\.test\.ts$/;
const FIXTURE = /^(?:cases|projects)\//;
const SHARED_PROJECT = /^projects\/[^/]+$/;
const EXPECTED_ANSWER = /\/expected[^/]*\.json$/;
const VERBATIM = /(\/\/[^\n]*\n|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)/;
const GAP_MARK = /(?<=(?:^|[;{}]|=>)(?:it|test)(?:\.\w+)*)\.fails(?=[.(<])/;

export const isAcceptanceFile = (path: string): boolean => ACCEPTANCE_FILE.test(path);

const insideSuite = (path: string): string => ACCEPTANCE_FILE.exec(path)?.[2] ?? path;

const suiteOf = (path: string): string => ACCEPTANCE_FILE.exec(path)?.[1] ?? '';

const withoutLayout = (code: string): string => code.replace(/\s+/g, '').replace(/,(?=[)\]}])/g, '');

const isVerbatim = (index: number): boolean => index % 2 === 1;

const comparable = (text: string): string[] =>
  text.split(VERBATIM).map((part, index) => (isVerbatim(index) ? part : withoutLayout(part)));

const escaped = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');

const gapCount = (parts: readonly string[]): number =>
  parts.reduce((sum, part, index) => sum + (isVerbatim(index) ? 0 : part.split(GAP_MARK).length - 1), 0);

const keepsOrClosesGaps = (code: string, after: string): boolean =>
  new RegExp(`^${code.split(GAP_MARK).map(escaped).join('(?:\\.fails)?')}$`).test(after);

interface Member {
  readonly type: 'MemberExpression';
  readonly object: unknown;
  readonly property: { readonly name?: string };
  readonly computed: boolean;
}

const isMember = (value: unknown): value is Member =>
  value !== null && typeof value === 'object' && 'type' in value && value.type === 'MemberExpression';

function syntaxWithoutGaps(text: string): string {
  const program = parseAst(text, { lang: 'ts' });
  return JSON.stringify(program, (key, value: unknown) => {
    if (key === 'start' || key === 'end') return undefined;
    if (typeof value === 'bigint') return value.toString();
    if (isMember(value) && !value.computed && value.property.name === 'fails') return value.object;
    return value;
  });
}

function closesOnlyGaps(base: string, head: string): boolean {
  const before = comparable(base);
  const after = comparable(head);
  if (after.length !== before.length || gapCount(after) >= gapCount(before)) return false;
  const onlyGaps = before.every((part, index) => {
    const now = after[index] ?? '';
    return isVerbatim(index) ? now === part : keepsOrClosesGaps(part, now);
  });
  if (!onlyGaps) return false;
  try {
    return syntaxWithoutGaps(base) === syntaxWithoutGaps(head);
  } catch {
    return false;
  }
}

const isConformance = (suite: string): boolean => suite.endsWith(CONFORMANCE);

const holdsTests = (path: string): boolean =>
  TEST_FILE.test(path) && !isConformance(suiteOf(path)) && !FIXTURE.test(insideSuite(path));

const keeps = (path: string, base: Content, head: Content): boolean =>
  base.kind === head.kind && (base.text === head.text || (holdsTests(path) && closesOnlyGaps(base.text, head.text)));

function withOwnPath({ kind, text }: Content, from: string, to: string): Content {
  const [old, moved] = [from.slice(0, -1), to.slice(0, -1)];
  const ownPath = new RegExp(`(?<=^|[\\s'"\`:=(])${escaped(old)}(?=$|[/'"\`\\n])`, 'g');
  return { kind, text: text.replace(ownPath, () => moved) };
}

type Suites = ReadonlyMap<string, ReadonlySet<string>>;

function suitesIn(files: Files): Suites {
  const suites = new Map<string, Set<string>>();
  for (const path of files.keys()) {
    const suite = suites.get(suiteOf(path)) ?? new Set();
    suites.set(suiteOf(path), suite.add(insideSuite(path)));
  }
  return suites;
}

function movesOf({ base, head }: Comparison, before: Suites, now: Suites): Map<string, string> {
  const newSuites = [...now.keys()].filter((suite) => !before.has(suite));
  const arrivedIn = (from: string, to: string): boolean =>
    isConformance(from) === isConformance(to) &&
    [...(before.get(from) ?? [])].every((inside) => {
      const [old, moved] = [base.get(from + inside), head.get(to + inside)];
      if (old === undefined || moved === undefined) return false;
      return [old, withOwnPath(old, from, to)].some((allowed) => keeps(from + inside, allowed, moved));
    });
  const moves = new Map<string, string>();
  for (const from of [...before.keys()].filter((suite) => !now.has(suite))) {
    const taken = new Set(moves.values());
    const to = newSuites.find((suite) => !taken.has(suite) && arrivedIn(from, suite));
    if (to !== undefined) moves.set(from, to);
  }
  return moves;
}

const foldersAbove = (inside: string): string[] =>
  inside
    .split('/')
    .slice(0, -1)
    .map((_name, index, names) => names.slice(0, index + 1).join('/'));

function approvedFoldersOf(suite: string, files: ReadonlySet<string>): Set<string> {
  const isRoot = (path: string): boolean =>
    (isConformance(suite) ? EXPECTED_ANSWER : /^cases\/.*\/case\.yaml$/).test(path);
  const cases = [...files].filter(isRoot).map((path) => path.slice(0, path.lastIndexOf('/')));
  const projects = [...files].flatMap(foldersAbove).filter((folder) => SHARED_PROJECT.test(folder));
  return new Set([...cases, ...(isConformance(suite) ? [] : projects)]);
}

function addedTo(before: Suites, now: Suites, moves: ReadonlyMap<string, string>): string[] {
  return [...before].flatMap(([suite, old]) => {
    const approved = approvedFoldersOf(suite, old);
    const current = moves.get(suite) ?? suite;
    return [...(now.get(current) ?? [])]
      .filter((inside) => !old.has(inside) && foldersAbove(inside).some((folder) => approved.has(folder)))
      .map((inside) => current + inside);
  });
}

function changeOf(path: string, { base, head, sha256Of }: Comparison): Refusal {
  const now = head.get(path);
  if (now === undefined) return { path, what: 'removed', sha256: REMOVED };
  const sha256 = `${sha256Of(now.text)}${now.kind === 'text' ? '' : ` (${now.kind})`}`;
  return { path, what: base.has(path) ? 'changed' : 'added', sha256 };
}

export const newApprovals = (before: readonly Approval[], now: readonly Approval[]): Approval[] =>
  now.filter(
    (entry) =>
      !before.some(
        (old) => old.path === entry.path && old.sha256 === entry.sha256 && old.approvedIn === entry.approvedIn,
      ),
  );

export function refusalsOf(comparison: Comparison): Refusal[] {
  const { base, head, approvals } = comparison;
  const [before, now] = [suitesIn(base), suitesIn(head)];
  const moves = movesOf(comparison, before, now);
  const isKept = ([path, old]: [string, Content]): boolean => {
    const current = head.get(path);
    return moves.has(suiteOf(path)) || (current !== undefined && keeps(path, old, current));
  };
  const lost = [...base].filter((entry) => !isKept(entry)).map(([path]) => path);
  return [...lost, ...addedTo(before, now, moves)]
    .map((path) => changeOf(path, comparison))
    .filter(({ path, sha256 }) => !approvals.some((entry) => entry.path === path && entry.sha256 === sha256));
}

const APPROVED_IN = /^https:\/\/github\.com\/hancrafted\/cli\/(?:issues|pull)\/\d+(?:#[\w-]+)?$/;

export function approvalsOf(raw: unknown): Approval[] {
  if (!Array.isArray(raw)) throw new Error('the approvals must be a list');
  return raw.map((entry: Partial<Record<keyof Approval, unknown>>, index) => {
    const { path, sha256, approvedIn } = entry;
    if (typeof path !== 'string' || typeof sha256 !== 'string') throw new Error(`approval ${index}: no path or sha256`);
    if (typeof approvedIn !== 'string' || !APPROVED_IN.test(approvedIn))
      throw new Error(`approval ${index}: approvedIn must link the issue or pull request that holds the approval`);
    return { path, sha256, approvedIn };
  });
}
