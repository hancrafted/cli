export interface TreeEntry {
  kind: 'file' | 'symlink';
  text: string;
  mode: number;
}

export type Tree = ReadonlyMap<string, TreeEntry>;

export interface Report {
  harnessVersion: string;
  packs: readonly string[];
  facts: Readonly<Record<string, unknown>>;
  existing: readonly { where: string; what: string }[];
  files: readonly ({ path: string; block?: string } & Record<string, unknown>)[];
  scripts: Readonly<Record<string, string>>;
  devDependencies: readonly string[];
  commands: readonly string[];
  retiredAdrs: readonly string[];
  labels: readonly { name: string }[];
  notices: readonly string[];
}

export interface Allowed {
  difference: string;
  reason: string;
}

const same = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right);

function entryDifferences(path: string, old: TreeEntry, fresh: TreeEntry): string[] {
  if (old.kind !== fresh.kind) return [`tree ${path}: kind`];
  const found: string[] = [];
  if (old.text !== fresh.text) found.push(`tree ${path}: ${old.kind === 'symlink' ? 'link' : 'content'}`);
  if (old.mode !== fresh.mode) found.push(`tree ${path}: mode`);
  return found;
}

export function treeDifferences(old: Tree, fresh: Tree): string[] {
  const paths = [...new Set([...old.keys(), ...fresh.keys()])].sort();
  return paths.flatMap((path) => {
    const before = old.get(path);
    const after = fresh.get(path);
    if (before === undefined) return [`tree ${path}: added`];
    if (after === undefined) return [`tree ${path}: removed`];
    return entryDifferences(path, before, after);
  });
}

function setDifferences(label: string, old: readonly string[], fresh: readonly string[]): string[] {
  const before = new Set(old);
  const after = new Set(fresh);
  return [
    ...old.filter((item) => !after.has(item)).map((item) => `${label}: -${item}`),
    ...fresh.filter((item) => !before.has(item)).map((item) => `${label}: +${item}`),
  ];
}

function keyedDifferences(label: string, old: ReadonlyMap<string, unknown>, fresh: ReadonlyMap<string, unknown>) {
  const keys = [...new Set([...old.keys(), ...fresh.keys()])].sort();
  return keys.flatMap((key) => {
    if (!old.has(key)) return [`${label}[${key}]: added`];
    if (!fresh.has(key)) return [`${label}[${key}]: removed`];
    return same(old.get(key), fresh.get(key)) ? [] : [`${label}[${key}]: changed`];
  });
}

const OLD_OWNERS: Readonly<Record<string, { kind: string; policy: string }>> = {
  tool: { kind: 'file', policy: 'tool' },
  seeded: { kind: 'file', policy: 'seed' },
  script: { kind: 'file', policy: 'seed' },
  block: { kind: 'block', policy: 'tool' },
  merged: { kind: 'json', policy: 'tool' },
  lines: { kind: 'line', policy: 'union' },
  symlink: { kind: 'link', policy: 'tool' },
};

function comparable(file: Report['files'][number]): Record<string, unknown> {
  const { command: _command, ...rest } = file;
  const owner = typeof rest.owner === 'string' ? (OLD_OWNERS[rest.owner] ?? rest.owner) : rest.owner;
  return { ...rest, owner };
}

const byPath = (files: Report['files']): Map<string, unknown> =>
  new Map(files.map((file) => [`${file.path}${file.block === undefined ? '' : `#${file.block}`}`, comparable(file)]));

const entriesOf = (record: Readonly<Record<string, unknown>>): Map<string, unknown> => new Map(Object.entries(record));

export function reportDifferences(old: Report, fresh: Report): string[] {
  const scalar = old.harnessVersion === fresh.harnessVersion ? [] : ['report harnessVersion: changed'];
  return [
    ...scalar,
    ...setDifferences('report packs', old.packs, fresh.packs),
    ...keyedDifferences('report facts', entriesOf(old.facts), entriesOf(fresh.facts)),
    ...setDifferences(
      'report existing',
      old.existing.map((finding) => finding.where),
      fresh.existing.map((finding) => finding.where),
    ),
    ...keyedDifferences('report files', byPath(old.files), byPath(fresh.files)),
    ...keyedDifferences('report scripts', entriesOf(old.scripts), entriesOf(fresh.scripts)),
    ...setDifferences('report devDependencies', old.devDependencies, fresh.devDependencies),
    ...setDifferences('report commands', old.commands, fresh.commands),
    ...setDifferences('report retiredAdrs', old.retiredAdrs, fresh.retiredAdrs),
    ...setDifferences(
      'report labels',
      old.labels.map((label) => label.name),
      fresh.labels.map((label) => label.name),
    ),
    ...setDifferences('report notices', old.notices, fresh.notices),
  ];
}

export interface Judgement {
  unallowed: string[];
  unused: Allowed[];
  allowed: { difference: string; reason: string }[];
}

export function judge(differences: readonly string[], allowlist: readonly Allowed[]): Judgement {
  const reasons = new Map(allowlist.map((entry) => [entry.difference, entry.reason]));
  const found = new Set(differences);
  return {
    unallowed: differences.filter((difference) => !reasons.has(difference)),
    unused: allowlist.filter((entry) => !found.has(entry.difference)),
    allowed: differences.flatMap((difference) => {
      const reason = reasons.get(difference);
      return reason === undefined ? [] : [{ difference, reason }];
    }),
  };
}

export function allowlistProblems(allowlist: readonly Allowed[]): string[] {
  const seen = new Set<string>();
  return allowlist.flatMap((entry) => {
    const problems: string[] = [];
    if (entry.reason.trim() === '') problems.push(`${entry.difference}: no reason`);
    if (seen.has(entry.difference)) problems.push(`${entry.difference}: listed twice`);
    seen.add(entry.difference);
    return problems;
  });
}
