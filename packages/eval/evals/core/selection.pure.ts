import type { Case, Cli, Selection, Suite } from './types.ts';

export interface PlannedRun {
  readonly suite: Suite;
  readonly testCase: Case;
  readonly cli: Cli;
  readonly ref: string;
}

const shortName = (suite: Suite): string => suite.id.split('/').at(-1) ?? suite.id;
const matchesSuite = (suite: Suite, name: string): boolean => suite.id === name || shortName(suite) === name;

function matchesCase(suite: Suite, testCase: Case, name: string): boolean {
  const [scope, id] = name.includes(':') ? name.split(':') : [undefined, name];
  return testCase.id === id && (scope === undefined || matchesSuite(suite, scope));
}

function requireKnown(suites: readonly Suite[], selection: Selection): void {
  const unknownSuite = selection.suites.find((name) => !suites.some((suite) => matchesSuite(suite, name)));
  if (unknownSuite !== undefined) {
    throw new Error(`no suite "${unknownSuite}"; suites: ${suites.map(({ id }) => id).join(', ')}`);
  }
  const every = suites.flatMap((suite) => suite.cases.map((testCase) => ({ suite, testCase })));
  const unknownCase = selection.cases.find(
    (name) => !every.some(({ suite, testCase }) => matchesCase(suite, testCase, name)),
  );
  if (unknownCase !== undefined) {
    throw new Error(`no case "${unknownCase}"; cases: ${every.map(({ testCase }) => testCase.id).join(', ')}`);
  }
}

export function planRuns(suites: readonly Suite[], selection: Selection, refs: readonly string[]): PlannedRun[] {
  requireKnown(suites, selection);
  const wanted = suites.filter(
    (suite) => selection.suites.length === 0 || selection.suites.some((name) => matchesSuite(suite, name)),
  );
  return wanted.flatMap((suite) =>
    suite.cases
      .filter(
        (testCase) =>
          selection.cases.length === 0 || selection.cases.some((name) => matchesCase(suite, testCase, name)),
      )
      .flatMap((testCase) =>
        selection.clis
          .filter((cli) => testCase.clis === undefined || testCase.clis.includes(cli))
          .flatMap((cli) => refs.map((ref) => ({ suite, testCase, cli, ref }))),
      ),
  );
}
