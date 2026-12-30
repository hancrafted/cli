export type Files = ReadonlyMap<string, string>;

export interface Approval {
  readonly path: string;
  readonly sha256: string;
  readonly approvedIn: string;
}

export interface Refusal {
  readonly path: string;
  readonly what: 'changed' | 'removed';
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
const TEST_FILE = /\.test\.ts$/;
const VERBATIM = /(\/\/[^\n]*\n|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)/;
const GAP_MARK = /(?<=\b(?:it|test)(?:\.\w+)*)\.fails\b/;

export const isAcceptanceFile = (path: string): boolean => ACCEPTANCE_FILE.test(path);

const insideSuite = (path: string): string => ACCEPTANCE_FILE.exec(path)?.[2] ?? path;

const suiteOf = (path: string): string => ACCEPTANCE_FILE.exec(path)?.[1] ?? '';

const withoutLayout = (code: string): string => code.replace(/\s+/g, '').replace(/,(?=[)\]}])/g, '');

const comparable = (text: string): string =>
  text
    .split(VERBATIM)
    .map((part, index) => (index % 2 === 1 ? part : withoutLayout(part)))
    .join('');

const escaped = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');

function closesOnlyGaps(base: string, head: string): boolean {
  const parts = comparable(base).split(GAP_MARK);
  const after = comparable(head);
  if (after.split(GAP_MARK).length >= parts.length) return false;
  return new RegExp(`^${parts.map(escaped).join('(?:\\.fails)?')}$`).test(after);
}

const keeps = (path: string, base: string, head: string): boolean =>
  base === head || (TEST_FILE.test(path) && closesOnlyGaps(base, head));

const filesOf = (files: Files, suite: string): string[] => [...files.keys()].filter((path) => suiteOf(path) === suite);

function movedTo(path: string, { base, head }: Comparison): string | undefined {
  const suite = suiteOf(path);
  if (filesOf(head, suite).length > 0) return undefined;
  const newSuites = new Set([...head.keys()].map(suiteOf).filter((other) => filesOf(base, other).length === 0));
  const arrivedIn = (target: string): boolean =>
    filesOf(base, suite).every((old) => {
      const text = head.get(target + insideSuite(old));
      return text !== undefined && keeps(old, base.get(old) ?? '', text);
    });
  const target = [...newSuites].find(arrivedIn);
  return target === undefined ? undefined : head.get(target + insideSuite(path));
}

function refusalOf(path: string, before: string, comparison: Comparison): Refusal | undefined {
  const { head, approvals, sha256Of } = comparison;
  const after = head.get(path) ?? movedTo(path, comparison);
  if (after !== undefined && keeps(path, before, after)) return undefined;
  const sha256 = after === undefined ? REMOVED : sha256Of(after);
  if (approvals.some((approval) => approval.path === path && approval.sha256 === sha256)) return undefined;
  return { path, what: after === undefined ? 'removed' : 'changed', sha256 };
}

export const newApprovals = (before: readonly Approval[], now: readonly Approval[]): Approval[] =>
  now.filter(
    (entry) =>
      !before.some(
        (old) => old.path === entry.path && old.sha256 === entry.sha256 && old.approvedIn === entry.approvedIn,
      ),
  );

export const refusalsOf = (comparison: Comparison): Refusal[] =>
  [...comparison.base].flatMap(([path, before]) => refusalOf(path, before, comparison) ?? []);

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
