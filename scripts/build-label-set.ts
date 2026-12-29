import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { caseOf, draw, parseLog, populationOf, type History, type IssueExport, type Repo } from './label-set.ts';

const FORMATTER = join('node_modules', '.bin', 'oxfmt');

const SEED = 20261230;

const DRAWN = 40;

const BARS = { type: 36, domain: 36 };

const CODE_AT = 'f952c57f4e83eea507f6ca3fa286a3fd97fd50f6';

const REVISIONS: Readonly<Record<Repo, string>> = {
  skills: '34925072bc6f651e5f6d922fe88cf0dc4e0965c1',
  'markdown-harness': 'a10f6760a31276a88a22d9f196bd8a5f7f995aa5',
};

const RULES = { minimumBodyCharacters: 200, closedBefore: '2026-12-30T00:00:00Z' };

const ids = (repo: Repo, numbers: string): readonly string[] => numbers.split(' ').map((number) => `${repo}#${number}`);

const SEEN_BY_THE_BLIND_LABELS = [
  ...ids(
    'skills',
    '1 2 16 77 78 79 83 88 95 96 97 107 109 111 112 117 120 123 124 128 133 141 146 151 153 155 163 179 182 208 209 211 216 227 231 243 244 246 248 250',
  ),
  ...ids('markdown-harness', '6 10 13 19 20 40 41 42 55 56 98 139 157 158 175 189 190 193 225 229'),
];

const SEEN_BY_THE_TRIALS = [
  ...ids('skills', '98 107 108 114 130'),
  ...ids('markdown-harness', '40 59 175 176 185 186 188 189 193 244'),
];

const KEYWORDS = {
  type: {
    bug: 'bug bugs broken breaks fail fails failing failed failure crash crashes error wrong misses missed flaky fix regression'.split(
      ' ',
    ),
    feature: 'add adds new support command option flag feature allow allows let enable'.split(' '),
    maintenance:
      'refactor refactoring move rename cleanup document documents docs documentation test tests ci build dependency dependencies chore'.split(
        ' ',
      ),
  },
  domain: {
    markdown: ['markdown', 'frontmatter', 'index', 'indexes', 'body-structure', 'conformance'],
    init: ['init', 'update', 'template', 'templates', 'manifest', 'conflict', 'harness-update'],
    eval: ['eval', 'evals', 'grader', 'graders', 'promptfoo', 'judge', 'eval harness', 'trace', 'traces'],
    adr: ['adr', 'adrs', 'archgate', 'rule pack'],
    verify: ['verify', 'gate', 'hook', 'hooks', 'pre-push', 'pre-commit'],
    slots: ['slot', 'slots', 'lease', 'cpu'],
    issue: ['triage', 'hancrafted issue'],
    skills: ['skill', 'skills', 'playbook', 'playbooks', 'principles', 'refine', 'drive', 'to-review', 'learnings'],
  },
};

const USAGE =
  'usage: node scripts/build-label-set.ts --skills <clone> --skills-issues <file> --markdown-harness <clone> --markdown-harness-issues <file> --out <folder>\n' +
  'An issues file is the output of: gh issue list -R hancrafted/<name> --state all --limit 1000 --json number,title,body,state,url,closedAt\n';

const OPTIONS = ['skills', 'skills-issues', 'markdown-harness', 'markdown-harness-issues', 'out'] as const;

type Paths = Readonly<Record<(typeof OPTIONS)[number], string>>;

function paths(): Paths {
  const options = Object.fromEntries(OPTIONS.map((name) => [name, { type: 'string' as const }]));
  const { values } = parseArgs({ options });
  if (OPTIONS.some((name) => typeof values[name] !== 'string')) throw new Error(USAGE);
  return values as Paths;
}

function historyOf(repo: Repo, clone: string, issuesFile: string): History {
  const args = [
    '-C',
    clone,
    'log',
    REVISIONS[repo],
    '--no-merges',
    '-z',
    '--numstat',
    '--find-renames=50%',
    '--diff-algorithm=myers',
    '--format=%x1e%H%x1f%B%x1f',
  ];
  const raw = execFileSync('git', args, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
  return { repo, commits: parseLog(raw), issues: JSON.parse(readFileSync(issuesFile, 'utf8')) as IssueExport[] };
}

type Case = ReturnType<typeof caseOf>;

function tally(cases: readonly Case[]): string {
  const counts = new Map<string, number>();
  const count = (name: string) => counts.set(name, (counts.get(name) ?? 0) + 1);
  for (const { expected, source } of cases) {
    count(`repository ${source.url.split('/')[4]}`);
    count(`type ${expected.type.must[0]}`);
    count(`domain must ${expected.domain.must[0]}`);
    for (const domain of expected.domain.may) count(`domain may ${domain}`);
  }
  return [...counts]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([name, number]) => `  ${name}: ${number}`)
    .join('\n');
}

function build(given: Paths): void {
  const histories = [
    historyOf('skills', given.skills, given['skills-issues']),
    historyOf('markdown-harness', given['markdown-harness'], given['markdown-harness-issues']),
  ];
  const excluded = new Set([...SEEN_BY_THE_BLIND_LABELS, ...SEEN_BY_THE_TRIALS]);
  const pool = populationOf(histories, { ...RULES, excluded });
  const cases = draw(pool, DRAWN, SEED).map(caseOf);
  const set = { codeAt: CODE_AT, bars: BARS, keywords: KEYWORDS, cases };
  const file = join(given.out, 'set.json');
  writeFileSync(file, `${JSON.stringify(set, undefined, 2)}\n`);
  execFileSync(FORMATTER, [file]);
  console.log(`pool: ${pool.length}\n${tally(pool.map(caseOf))}\ndrawn: ${cases.length}\n${tally(cases)}`);
}

build(paths());
