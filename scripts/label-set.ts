export type Repo = 'skills' | 'markdown-harness';

export interface FileChange {
  readonly path: string;
  readonly lines: number;
}

export interface Commit {
  readonly sha: string;
  readonly message: string;
  readonly files: readonly FileChange[];
  readonly skills: readonly string[];
}

export type LoggedCommit = Omit<Commit, 'skills'>;

export interface IssueExport {
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly state: string;
  readonly url: string;
  readonly closedAt: string | null;
}

export interface History {
  readonly repo: Repo;
  readonly commits: readonly Commit[];
  readonly issues: readonly IssueExport[];
}

export interface Candidate {
  readonly key: string;
  readonly repo: Repo;
  readonly issue: IssueExport;
  readonly commits: readonly Commit[];
}

export interface Expectation {
  readonly must: readonly string[];
  readonly may: readonly string[];
}

export interface PopulationRules {
  readonly excluded: ReadonlySet<string>;
  readonly minimumBodyCharacters: number;
  readonly closedBefore: string;
}

const DOMAIN_SHARE = 0.2;

const NONE: Expectation = { must: ['none'], may: ['none'] };

const LOCK_FILE = /(?:^|\/)(?:package-lock\.json|skills-lock\.json|pnpm-lock\.yaml|bun\.lockb?|[^/]+\.lock)$/;

const MARKDOWN_HARNESS_OUTSIDE = /^(?:\.[^/]*\/|scripts\/|node_modules(?:\/|$))|^[^/]+$/;

const SOURCE_LINE = /^Source:.*$/gm;

const TICKET_REFERENCE = /(?:hancrafted\/([\w-]+)\/issues\/|(?:^|[\s(,])#)(\d+)/g;

const HEADER_TYPE = /^(\w+)(?:\([^)]*\))?!?:/;

function domainInSkills(path: string, skills: Commit['skills']): string | undefined {
  const [top, folder = '', ...below] = path.split('/');
  if (top === 'skills') return 'skills';
  if (top !== 'evals' || below.length === 0) return undefined;
  return folder === 'skills' || skills.includes(folder) ? 'skills' : 'eval';
}

function domainOf(repo: Repo, path: string, skills: Commit['skills']): string | undefined {
  if (repo === 'skills') return domainInSkills(path, skills);
  return MARKDOWN_HARNESS_OUTSIDE.test(path) ? undefined : 'markdown';
}

function changedLines(added: string, deleted: string, path: string): number {
  if (added === '-' || LOCK_FILE.test(path)) return 0;
  return Number(added) + Number(deleted);
}

export function domainsOf(repo: Repo, commits: readonly Commit[]): Expectation {
  const files = commits.flatMap((commit) => commit.files.map((file) => ({ ...file, skills: commit.skills })));
  const total = files.reduce((sum, file) => sum + file.lines, 0);
  const counted = new Map<string, number>();
  for (const { path, lines, skills } of files) {
    const domain = domainOf(repo, path, skills);
    if (domain !== undefined) counted.set(domain, (counted.get(domain) ?? 0) + lines);
  }
  const ranked = [...counted].toSorted(([a, x], [b, y]) => y - x || a.localeCompare(b));
  const large = ranked.filter(([, lines]) => total > 0 && lines >= total * DOMAIN_SHARE).map(([domain]) => domain);
  const [main] = large;
  return main === undefined ? NONE : { must: [main], may: large.toSorted() };
}

export function typeOf(commits: readonly Commit[]): string {
  const types = new Set(commits.map(({ message }) => HEADER_TYPE.exec(message)?.[1]));
  if (types.has('feat')) return 'feature';
  return types.has('fix') ? 'bug' : 'maintenance';
}

export function ticketsNamed(repo: Repo, message: string): ReadonlySet<string> {
  const named = new Set<string>();
  for (const [line] of message.matchAll(SOURCE_LINE)) {
    for (const [, other, number] of line.matchAll(TICKET_REFERENCE)) named.add(`${other ?? repo}#${number}`);
  }
  return named;
}

function commitsByTicket({ repo, commits, issues }: History): ReadonlyMap<string, readonly Commit[]> {
  const known = new Set(issues.map((issue) => `${repo}#${issue.number}`));
  const found = new Map<string, Commit[]>();
  for (const commit of commits) {
    const named = [...ticketsNamed(repo, commit.message)].filter(
      (key) => known.has(key) || !key.startsWith(`${repo}#`),
    );
    const [key] = named;
    if (named.length === 1 && key !== undefined) found.set(key, [...(found.get(key) ?? []), commit]);
  }
  return found;
}

const eligible = (key: string, issue: IssueExport, rules: PopulationRules): boolean =>
  issue.state === 'CLOSED' &&
  issue.closedAt !== null &&
  issue.closedAt < rules.closedBefore &&
  issue.body.length >= rules.minimumBodyCharacters &&
  !rules.excluded.has(key);

export function populationOf(histories: readonly History[], rules: PopulationRules): readonly Candidate[] {
  const candidates = histories.flatMap((history) => {
    const byTicket = commitsByTicket(history);
    return history.issues.flatMap((issue) => {
      const key = `${history.repo}#${issue.number}`;
      const commits = byTicket.get(key);
      if (commits === undefined || !eligible(key, issue, rules)) return [];
      return [{ key, repo: history.repo, issue, commits }];
    });
  });
  return candidates.toSorted((a, b) => a.repo.localeCompare(b.repo) || a.issue.number - b.issue.number);
}

function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function draw<Item>(pool: readonly Item[], count: number, seed: number): readonly Item[] {
  if (pool.length < count) throw new Error(`the pool holds ${pool.length} tickets, fewer than ${count}`);
  const random = randomFrom(seed);
  const rest = [...pool];
  return Array.from({ length: count }, () => rest.splice(Math.floor(random() * rest.length), 1)[0]);
}

export function caseOf({ repo, issue, commits }: Candidate, position: number) {
  const number = String(position + 1);
  const type = typeOf(commits);
  return {
    id: `case-${number.padStart(2, '0')}`,
    ticket: {
      id: number,
      title: issue.title,
      body: issue.body,
      labels: ['needs-triage'],
      open: true,
      author: 'maintainer',
      updatedAt: '',
      comments: [],
    },
    expected: {
      type: { must: [type], may: [type] },
      domain: domainsOf(repo, commits),
    },
    source: { url: issue.url, commits: commits.map((commit) => commit.sha).toSorted() },
  };
}

export function parseLog(raw: string): readonly LoggedCommit[] {
  return raw
    .split('\x1e')
    .slice(1)
    .map((record) => {
      const [sha = '', message = '', numstat = ''] = record.split('\x1f');
      return { sha, message, files: filesOf(numstat) };
    });
}

function filesOf(numstat: string): readonly FileChange[] {
  const parts = numstat
    .replace(/^[\n\0]+/, '')
    .split('\0')
    .values();
  const files: FileChange[] = [];
  for (const part of parts) {
    const [added = '', deleted = '', inline] = part.split('\t');
    if (inline === undefined) continue;
    const path = inline === '' ? renamedTo(parts) : inline;
    files.push({ path, lines: changedLines(added, deleted, path) });
  }
  return files;
}

function renamedTo(parts: Iterator<string>): string {
  parts.next();
  return String(parts.next().value);
}
