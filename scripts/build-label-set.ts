import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { labelSetsOf, REVISIONS } from './label-set-content.ts';
import { historyOf } from './label-set-history.ts';
import { caseOf, type IssueExport, type Repo } from './label-set.ts';

const FORMATTER = join('node_modules', '.bin', 'oxfmt');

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

const issuesIn = (file: string): readonly IssueExport[] => JSON.parse(readFileSync(file, 'utf8')) as IssueExport[];

function cloneOf(given: Paths, repo: Repo) {
  return { repo, folder: given[repo], revision: REVISIONS[repo], issues: issuesIn(given[`${repo}-issues`]) };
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
  const histories = [cloneOf(given, 'skills'), cloneOf(given, 'markdown-harness')].map(historyOf);
  const { pool, rest, sets } = labelSetsOf(histories);
  console.log(`pool: ${pool.length}\n${tally(pool.map(caseOf))}\nleft after the first draw: ${rest.length}`);
  for (const [folder, set] of Object.entries(sets)) {
    const file = join(given.out, folder, 'set.json');
    writeFileSync(file, `${JSON.stringify(set, undefined, 2)}\n`);
    execFileSync(FORMATTER, [file]);
    console.log(`${folder}: ${set.cases.length}\n${tally(set.cases)}`);
  }
}

build(paths());
