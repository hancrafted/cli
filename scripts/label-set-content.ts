import { caseOf, draw, populationOf, type Candidate, type History, type Repo } from './label-set.ts';

const SEEDS = { seen: 20261230, unseen: 20261231 };

const DRAWN = 40;

const BARS = { type: 36, domain: 36 };

const CODE_AT = 'f952c57f4e83eea507f6ca3fa286a3fd97fd50f6';

export const REVISIONS: Readonly<Record<Repo, string>> = {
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

const setOf = (drawn: readonly Candidate[]) => ({
  codeAt: CODE_AT,
  bars: BARS,
  keywords: KEYWORDS,
  cases: drawn.map(caseOf),
});

export function labelSetsOf(histories: readonly History[]) {
  const excluded = new Set([...SEEN_BY_THE_BLIND_LABELS, ...SEEN_BY_THE_TRIALS]);
  const pool = populationOf(histories, { ...RULES, excluded });
  const seen = draw(pool, DRAWN, SEEDS.seen);
  const rest = pool.filter((candidate) => !seen.includes(candidate));
  const unseen = draw(rest, DRAWN, SEEDS.unseen);
  return { pool, rest, sets: { 'labels-seen': setOf(seen), labels: setOf(unseen) } };
}
