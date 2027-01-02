/// <reference path="../rules.d.ts" />

const SUITE_IN_A_DEFAULT_PLACE = /^(?:.*?\/)??evals\/(?:skills\/[^/]+|harness\/smoke)\//;
const SUITE_WITH_A_CONFIG = /^.+\/(?=promptfooconfig\.yaml$)/;
const NO_SUITE = /(?:^|\/)(?:acceptance\/.|evals\/skills\/$)/;
const SUITE_DATA = /^(?:cases|fixtures|graders)\//;
const SUITE_CASE_FILE = /^cases\/[^/]+\/[^/]+\.json$/;
const FIXTURE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;
const RESERVED_NAMES = new Set(['fresh', 'stale', 'salt', 'recorded']);
const INDEX_FILE = 'fixtures.json';
const CLAIM_KINDS = new Set(['content', 'absence', 'comparison', 'derived']);
const SUPPORTED_CHECKS = new Set(['scripts/phase.sh', 'scripts/coverage.sh']);
const WILDCARD = /[*?[\]{}]/;

type Fields = Record<string, unknown>;
type EvalTree = ReturnType<typeof treeOf>;

type Ruled = { ctx: RuleContext; tree: EvalTree; provenance: string };

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const stringsOf = (value: unknown): string[] | undefined =>
  Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : undefined;
const textOf = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

function report(ruled: Ruled, message: string, file = `${ruled.tree.folder}/fixtures/${INDEX_FILE}`): void {
  ruled.ctx.report.violation({ message: `${message} ${ruled.provenance}.`, file });
}

type Suite = { folder: string; files: string[] };

function suitesIn(files: readonly string[]): Suite[] {
  const found = files.flatMap(
    (file) => (SUITE_IN_A_DEFAULT_PLACE.exec(file) ?? SUITE_WITH_A_CONFIG.exec(file))?.[0] ?? [],
  );
  const folders = [...new Set(found)].filter((folder) => !NO_SUITE.test(folder));
  const isData = (folder: string): boolean =>
    folders.some((suite) => folder.startsWith(suite) && SUITE_DATA.test(folder.slice(suite.length)));
  const inside = (folder: string): string[] =>
    files.filter((file) => file.startsWith(folder)).map((file) => file.slice(folder.length));
  return folders.filter((folder) => !isData(folder)).map((folder) => ({ folder, files: inside(folder) }));
}

function treeOf({ folder, files }: Suite) {
  const indexPath = `fixtures/${INDEX_FILE}`;
  const inFixtures = files.filter((file) => file.startsWith('fixtures/') && file !== indexPath);
  const fixtures = new Map<string, Set<string>>();
  for (const [, name, ...rest] of inFixtures.map((file) => file.split('/'))) {
    if (rest.length > 0) fixtures.set(name, (fixtures.get(name) ?? new Set()).add(rest.join('/')));
  }
  const loose = inFixtures.map((file) => file.slice('fixtures/'.length)).filter((file) => !file.includes('/'));
  const cases = files.filter((file) => SUITE_CASE_FILE.test(file)).map((file) => `${folder}${file}`);
  return { folder: folder.slice(0, -1), fixtures, loose, cases, hasIndex: files.includes(indexPath) };
}

const evalTrees = async (ctx: RuleContext): Promise<EvalTree[]> =>
  suitesIn((await ctx.glob('**/*')).sort()).map(treeOf);

async function indexOf(ruled: Ruled): Promise<Fields | undefined> {
  if (!ruled.tree.hasIndex) return undefined;
  const index: unknown = await ruled.ctx.readJSON(`${ruled.tree.folder}/fixtures/${INDEX_FILE}`).catch(() => undefined);
  return isFields(index) ? index : undefined;
}

function nameProblems(ruled: Ruled): void {
  for (const file of ruled.tree.loose) report(ruled, `fixtures/${file} sits outside a fixture folder`);
  for (const name of ruled.tree.fixtures.keys()) {
    if (RESERVED_NAMES.has(name)) report(ruled, `fixture ${name} uses a reserved name`);
    else if (!FIXTURE_NAME.test(name)) report(ruled, `fixture ${name} is not named <subject>-<state>`);
  }
}

const casesOf = (record: unknown): string[] => (isFields(record) ? (stringsOf(record.cases) ?? []) : []);
const claimsOf = (record: unknown): unknown[] =>
  isFields(record) && Array.isArray(record.claims) ? record.claims : [];

function recordProblems(ruled: Ruled, index: Fields): void {
  const unindexed = [...ruled.tree.fixtures.keys()].filter((name) => !Object.hasOwn(index, name));
  for (const name of unindexed) report(ruled, `fixture ${name} has no record in ${INDEX_FILE}`);
  for (const [name, record] of Object.entries(index)) {
    if (!ruled.tree.fixtures.has(name)) report(ruled, `${INDEX_FILE} indexes ${name}, which is no fixture`);
    if (casesOf(record).length === 0) report(ruled, `record ${name} lists no case`);
    if (claimsOf(record).length === 0) report(ruled, `record ${name} lists no claim`);
  }
}

async function selectionsOf(ruled: Ruled): Promise<Map<string, unknown>> {
  const selections = new Map<string, unknown>();
  for (const file of ruled.tree.cases) {
    const cases: unknown = await ruled.ctx.readJSON(file).catch(() => []);
    for (const found of Array.isArray(cases) ? cases.filter(isFields) : []) {
      const id = isFields(found.metadata) ? found.metadata.id : undefined;
      if (typeof id === 'string') selections.set(id, isFields(found.vars) ? found.vars.fixture : undefined);
    }
  }
  return selections;
}

function selectedProblem(ruled: Ruled, index: Fields, [id, fixture]: [string, unknown]): string | undefined {
  if (fixture === undefined) return undefined;
  if (typeof fixture !== 'string' || !ruled.tree.fixtures.has(fixture)) {
    return `case ${id} selects ${JSON.stringify(fixture)}, which is no fixture`;
  }
  const count = casesOf(index[fixture]).filter((entry) => entry === id).length;
  return count === 1 ? undefined : `case ${id} is not listed exactly once by record ${fixture}`;
}

function listedProblem(selections: Map<string, unknown>, name: string, id: string): string | undefined {
  if (!selections.has(id)) return `record ${name} lists unknown case ${id}`;
  return selections.get(id) === name ? undefined : `record ${name} lists case ${id}, which does not select it`;
}

function selectionProblems(ruled: Ruled, index: Fields, selections: Map<string, unknown>): void {
  const problems = [
    ...[...selections].map((selection) => selectedProblem(ruled, index, selection)),
    ...Object.keys(index).flatMap((name) => casesOf(index[name]).map((id) => listedProblem(selections, name, id))),
  ];
  for (const problem of problems) if (problem !== undefined) report(ruled, problem);
}

function fixturePathProblem(input: unknown): string | undefined {
  if (typeof input !== 'string' || input === '') return 'is not a path';
  if (input.startsWith('/') || input.split('/').includes('..')) return 'leaves its fixture';
  if (/\\|(?:^|\/)\.?(?:\/|$)/.test(input)) return 'is not canonical';
  return WILDCARD.test(input) ? 'is a wildcard' : undefined;
}

function pathProblem(files: Set<string>, input: unknown): string | undefined {
  const problem = fixturePathProblem(input);
  if (problem !== undefined || files.has(String(input))) return problem;
  return [...files].some((file) => file.startsWith(`${String(input)}/`)) ? 'is a folder' : 'is missing';
}

function inputProblems(files: Set<string>, claim: Fields): string[] {
  const inputs = stringsOf(claim.inputs);
  if (inputs === undefined || inputs.length === 0) return ['lists no inputs'];
  return inputs.flatMap((input) =>
    pathProblem(files, input) === undefined ? [] : [`input ${input} ${pathProblem(files, input)}`],
  );
}

function absenceProblems(files: Set<string>, claim: Fields): string[] {
  if (claim.inputs !== undefined) return ['must not list inputs'];
  const problem = pathProblem(files, claim.path);
  if (problem === 'is missing') return [];
  return [problem === undefined || problem === 'is a folder' ? `path ${String(claim.path)} exists` : `path ${problem}`];
}

function comparisonProblems(tree: EvalTree, owner: string, claim: Fields): string[] {
  const sides = isFields(claim.sides) ? Object.entries(claim.sides) : [];
  if (sides.length !== 2 || !Object.hasOwn(claim.sides as Fields, owner))
    return [`must name ${owner} and one other fixture in sides`];
  const problems = sides.flatMap(([name, input]) => {
    const files = tree.fixtures.get(name);
    if (files === undefined) return [`side ${name} is no fixture of this eval`];
    const problem = pathProblem(files, input);
    return problem === undefined ? [] : [`side ${name}/${String(input)} ${problem}`];
  });
  if (!sides.some(([name]) => name === claim.heldBy)) problems.push('heldBy names neither side');
  return textOf(claim.text) === undefined ? [...problems, 'names no text'] : problems;
}

function derivedProblems(files: Set<string>, claim: Fields): string[] {
  const problems = inputProblems(files, claim);
  if (typeof claim.check !== 'string' || !SUPPORTED_CHECKS.has(claim.check)) problems.push('names no supported check');
  if (!isFields(claim.expect) || typeof claim.expect.exit !== 'number') problems.push('expects no exit code');
  return problems;
}

const knownClaim = (claim: unknown): Fields | undefined =>
  isFields(claim) && typeof claim.kind === 'string' && CLAIM_KINDS.has(claim.kind) ? claim : undefined;

function contentProblems(files: Set<string>, claim: Fields): string[] {
  return [...inputProblems(files, claim), ...(textOf(claim.text) === undefined ? ['names no text'] : [])];
}

function claimProblems(tree: EvalTree, owner: string, claim: unknown): string[] {
  const known = knownClaim(claim);
  if (known === undefined) return ['has no known kind'];
  const files = tree.fixtures.get(owner) ?? new Set<string>();
  if (known.kind === 'comparison') return comparisonProblems(tree, owner, known);
  const judge = { absence: absenceProblems, derived: derivedProblems, content: contentProblems }[String(known.kind)];
  return judge?.(files, known) ?? [];
}

function coveredSpec(claim: Fields): string[] {
  const spec = stringsOf(claim.args)?.[1];
  return claim.check === 'scripts/coverage.sh' && spec && stringsOf(claim.inputs)?.includes(spec) ? [spec] : [];
}

function coveredBy(owner: string, claim: unknown): string[] {
  const known = knownClaim(claim);
  if (known === undefined || known.kind === 'absence') return [];
  if (known.kind === 'content') return stringsOf(known.inputs) ?? [];
  if (known.kind === 'derived') return coveredSpec(known);
  return comparisonInput(known.sides, owner);
}

function comparisonInput(sides: unknown, owner: string): string[] {
  return isFields(sides) && typeof sides[owner] === 'string' ? [sides[owner]] : [];
}

function coverageProblems(ruled: Ruled, index: Fields): void {
  for (const [owner, files] of ruled.tree.fixtures) {
    const claims = claimsOf(index[owner]);
    claims.forEach((claim, position) => {
      for (const problem of claimProblems(ruled.tree, owner, claim))
        report(ruled, `${owner} claim ${position + 1} ${problem}`);
    });
    const covered = new Set(claims.flatMap((claim) => coveredBy(owner, claim)));
    const uncovered = [...files].filter((file) => !covered.has(file));
    for (const file of uncovered)
      report(ruled, `${owner}/${file} is an input to no claim`, `${ruled.tree.folder}/fixtures/${owner}/${file}`);
  }
}

export default {
  rules: {
    'case-fixture': {
      description:
        'Each fixture is a <subject>-<state> folder under fixtures/, indexed by fixtures/fixtures.json with its case IDs and claims; every vars.fixture names an existing fixture whose record lists that case exactly once, and every listed case selects it.',
      severity: 'error',
      async check(ctx) {
        for (const tree of await evalTrees(ctx)) {
          const ruled = { ctx, tree, provenance: '(EVL-003 [case-fixture])' };
          nameProblems(ruled);
          const index = await indexOf(ruled);
          if (tree.fixtures.size > 0 && index === undefined)
            report(ruled, `${INDEX_FILE} is missing or not an object keyed by fixture name`);
          if (index !== undefined) recordProblems(ruled, index);
          selectionProblems(ruled, index ?? {}, await selectionsOf(ruled));
        }
      },
    },
    'fixture-coverage': {
      description:
        'Every fixture file, hidden files included, is an explicit input to a content, comparison or derived claim in fixtures/fixtures.json; each claim names its observation, an absence names a path that does not exist, and a derived claim names a supported check.',
      severity: 'error',
      async check(ctx) {
        for (const tree of await evalTrees(ctx)) {
          const ruled = { ctx, tree, provenance: '(EVL-003 [fixture-coverage])' };
          const index = await indexOf(ruled);
          if (index !== undefined) coverageProblems(ruled, index);
        }
      },
    },
  },
} satisfies RuleSet;
