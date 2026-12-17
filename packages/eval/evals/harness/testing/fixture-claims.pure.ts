import type { CheckRunner, ClaimTree } from './fixture-claims.types.ts';

type Fields = Readonly<Record<string, unknown>>;
type Files = ReadonlyMap<string, string>;

interface Scope {
  readonly fixture: string;
  readonly files: Files;
  readonly tree: ClaimTree;
  readonly run: CheckRunner;
}

const PHASE_CHECK = 'scripts/phase.sh';
const COVERAGE_CHECK = 'scripts/coverage.sh';
const SKILL_TEMPLATE = /^\{skill\}\/assets\/[A-Z][A-Z0-9-]*\.md$/;
const SESSION_FOLDER = /^(\.scratch\/refine\/[^/]+)\//;
const WILDCARD = /[*?[\]{}]/;
const CLAIM_KINDS: ReadonlySet<unknown> = new Set(['content', 'absence', 'comparison', 'derived']);

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const stringsOf = (value: unknown): readonly string[] | undefined =>
  Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : undefined;

const textOf = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

const quoted = (text: string): string => JSON.stringify(text);

const holdsFolder = (files: Files, folder: string): boolean =>
  [...files.keys()].some((file) => file.startsWith(`${folder}/`));

function pathProblem(path: unknown): string | undefined {
  if (typeof path !== 'string' || path === '') return 'is not a path';
  if (path.startsWith('/') || path.split('/').includes('..')) return 'leaves the fixture';
  if (/\\|(?:^|\/)\.?(?:\/|$)/.test(path)) return 'is not canonical';
  return WILDCARD.test(path) ? 'is a wildcard' : undefined;
}

function inputProblem(files: Files, input: string): string | undefined {
  const problem = pathProblem(input);
  if (problem !== undefined || files.has(input)) return problem;
  return holdsFolder(files, input) ? 'is a folder' : 'is missing';
}

function inputsProblems(files: Files, claim: Fields): string[] {
  const inputs = stringsOf(claim.inputs);
  if (inputs === undefined || inputs.length === 0) return ['lists no inputs'];
  return inputs.flatMap((input) => {
    const problem = inputProblem(files, input);
    return problem === undefined ? [] : [`input ${input} ${problem}`];
  });
}

const inputsOf = (claim: Fields): readonly string[] => stringsOf(claim.inputs) ?? [];

function judgeContent(scope: Scope, claim: Fields): string[] {
  const text = textOf(claim.text);
  if (text === undefined) return ['names no text'];
  return inputsOf(claim)
    .filter((input) => !(scope.files.get(input) ?? '').includes(text))
    .map((input) => `input ${input} lacks ${quoted(text)}`);
}

function judgeAbsence(scope: Scope, claim: Fields): string[] {
  const problem = pathProblem(claim.path);
  if (problem !== undefined) return [`path ${problem}`];
  if (claim.inputs !== undefined) return ['an absence claim covers no input'];
  const path = String(claim.path);
  return scope.files.has(path) || holdsFolder(scope.files, path) ? [`${path} exists`] : [];
}

function comparisonSides(scope: Scope, claim: Fields): readonly (readonly [string, string])[] | string {
  const sides = isFields(claim.sides) ? Object.entries(claim.sides) : [];
  if (sides.length !== 2 || !sides.every(([, input]) => typeof input === 'string')) return 'names no two sides';
  if (!sides.some(([name]) => name === scope.fixture)) return `has no side in ${scope.fixture}`;
  if (!sides.some(([name]) => name === claim.heldBy)) return 'heldBy names neither side';
  const holder = sides.find(([name]) => name === claim.heldBy) ?? sides[0];
  return [holder, ...sides.filter((side) => side !== holder)].map(([name, input]) => [name, String(input)] as const);
}

function sideProblem(scope: Scope, [name, input]: readonly [string, string]): string | undefined {
  const files = scope.tree.fixtures.get(name);
  if (files === undefined) return `side ${name} is no fixture of this eval`;
  const problem = inputProblem(files, input);
  return problem === undefined ? undefined : `side ${name}/${input} ${problem}`;
}

function judgeComparison(scope: Scope, claim: Fields): string[] {
  const sides = comparisonSides(scope, claim);
  if (typeof sides === 'string') return [sides];
  const text = textOf(claim.text);
  if (text === undefined) return ['names no text'];
  const problems = sides.map((side) => sideProblem(scope, side)).filter((problem) => problem !== undefined);
  if (problems.length > 0) return problems;
  const [[holder, held], [other, unheld]] = sides;
  const read = (name: string, input: string) => scope.tree.fixtures.get(name)?.get(input) ?? '';
  return [
    ...(read(holder, held).includes(text) ? [] : [`${holder}/${held} lacks ${quoted(text)}`]),
    ...(read(other, unheld).includes(text) ? [`${other}/${unheld} holds ${quoted(text)}`] : []),
  ];
}

function phaseMarkerProblem(session: string, claim: Fields): string | undefined {
  const line = isFields(claim.expect) ? textOf(claim.expect.line) : undefined;
  const inputs = inputsOf(claim);
  const marker = inputs[0].slice(session.length + 1);
  const phase = /^([a-z]+)\.md$/.exec(marker)?.[1];
  if (phase && inputs.length === 1 && line === `Phase: ${phase}`) return undefined;
  return 'expects only the phase marker named by the Phase: line';
}

function phaseArgsProblem(scope: Scope, args: readonly string[], claim: Fields): string | undefined {
  const [session] = args;
  if (args.length !== 1 || pathProblem(session) !== undefined) return 'takes one Session folder';
  if (!holdsFolder(scope.files, session)) return `names Session ${session}, which holds no file`;
  const outside = inputsOf(claim).find((input) => !input.startsWith(`${session}/`));
  if (outside !== undefined) return `has input ${outside} outside its Session`;
  return phaseMarkerProblem(session, claim);
}

function coverageArgsProblem(args: readonly string[], inputs: readonly string[]): string | undefined {
  const [template, spec] = args;
  if (args.length !== 2 || !SKILL_TEMPLATE.test(template)) return 'takes a {skill}/assets Template and a spec';
  return inputs.length === 1 && inputs[0] === spec ? undefined : 'has inputs other than its spec';
}

function argsProblem(scope: Scope, claim: Fields): string | undefined {
  const args = stringsOf(claim.args) ?? [];
  if (claim.check === PHASE_CHECK) return phaseArgsProblem(scope, args, claim);
  if (claim.check === COVERAGE_CHECK) return coverageArgsProblem(args, inputsOf(claim));
  return 'names no supported check';
}

function expectProblem(expect: unknown): string | undefined {
  if (!isFields(expect) || typeof expect.exit !== 'number') return 'expects no exit code';
  return expect.line === undefined || textOf(expect.line) !== undefined ? undefined : 'expects a blank line';
}

const derivedShapeProblem = (scope: Scope, claim: Fields): string | undefined =>
  argsProblem(scope, claim) ?? expectProblem(claim.expect);

async function judgeDerived(scope: Scope, claim: Fields): Promise<string[]> {
  const problem = derivedShapeProblem(scope, claim);
  if (problem !== undefined) return [problem];
  const expect = claim.expect as Fields;
  const check = String(claim.check);
  const result = await scope.run({ fixture: scope.fixture, check, args: stringsOf(claim.args) ?? [] });
  if (result.error !== undefined) return [`${check} could not run: ${result.error}`];
  const line = textOf(expect.line);
  return [
    ...(result.code === expect.exit ? [] : [`${check} exited ${String(result.code)}, not ${String(expect.exit)}`]),
    ...(line === undefined || result.stdout.split('\n').includes(line)
      ? []
      : [`${check} printed no line ${quoted(line)}`]),
  ];
}

async function judgeKind(scope: Scope, claim: Fields): Promise<string[]> {
  if (claim.kind === 'absence') return judgeAbsence(scope, claim);
  if (claim.kind === 'comparison') return judgeComparison(scope, claim);
  const inputs = inputsProblems(scope.files, claim);
  if (inputs.length > 0) return inputs;
  return claim.kind === 'content' ? judgeContent(scope, claim) : judgeDerived(scope, claim);
}

async function judgeClaim(scope: Scope, claim: unknown, position: number): Promise<string[]> {
  const label = `${scope.fixture}: claim ${position + 1}`;
  if (!isFields(claim) || !CLAIM_KINDS.has(claim.kind)) return [`${label} has no known kind`];
  return (await judgeKind(scope, claim)).map((failure) => `${label} (${String(claim.kind)}) ${failure}`);
}

function unphasedSessions(scope: Scope, claims: readonly unknown[]): string[] {
  const phased = new Set(
    claims
      .filter(isFields)
      .filter((claim) => claim.kind === 'derived' && claim.check === PHASE_CHECK)
      .map((claim) => stringsOf(claim.args)?.[0]),
  );
  const sessions = new Set([...scope.files.keys()].flatMap((file) => SESSION_FOLDER.exec(file)?.[1] ?? []));
  return [...sessions]
    .filter((session) => !phased.has(session))
    .map((session) => `${scope.fixture}/${session} has no ${PHASE_CHECK} claim`);
}

async function fixtureClaimFailures(scope: Scope, record: unknown): Promise<string[]> {
  const claims: readonly unknown[] = isFields(record) && Array.isArray(record.claims) ? record.claims : [];
  if (claims.length === 0) return [`${scope.fixture} has no claims`];
  const judged = await Promise.all(claims.map((claim, position) => judgeClaim(scope, claim, position)));
  return [...judged.flat(), ...unphasedSessions(scope, claims)];
}

export async function claimFailures(tree: ClaimTree, run: CheckRunner): Promise<string[]> {
  if (tree.fixtures.size === 0) return [];
  if (!isFields(tree.index)) return ['fixtures.json is not an object keyed by fixture name'];
  const index = tree.index;
  const judged = await Promise.all(
    [...tree.fixtures].map(([fixture, files]) => fixtureClaimFailures({ fixture, files, tree, run }, index[fixture])),
  );
  return judged.flat();
}
