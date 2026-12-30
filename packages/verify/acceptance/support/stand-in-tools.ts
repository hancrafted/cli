export const SCRIPTS = {
  boundaries: 'boundaries-check',
  build: 'build-check',
  'check:docs': 'docs-check',
  'format:check': 'oxfmt --check .',
  knip: 'knip',
  lint: 'oxlint .',
  'test:mutation': 'mutation-check',
};

const PLAIN_TOOLS = ['boundaries-check', 'build-check', 'docs-check', 'knip', 'mutation-check', 'oxfmt'];

const failsWhenAsked = (name: string): string =>
  `if [ -e "${name}.fails" ]; then echo "${name} found a problem"; echo "${name} gave up" >&2; exit 1; fi`;

const script = (...lines: readonly string[]): string => ['#!/bin/sh', ...lines, ''].join('\n');

const plainTool = (name: string, log: string): string => script(`echo "${name}" >> "${log}"`, failsWhenAsked(name));

const toolForWholeProject = (name: string, log: string): string =>
  script(
    'narrowed=',
    'for argument in "$@"; do',
    '  case "$argument" in',
    '    . | --noEmit | --pretty* | --incremental | --type-aware) ;;',
    '    *) narrowed="$narrowed $argument" ;;',
    '  esac',
    'done',
    `echo "${name}$narrowed" >> "${log}"`,
    failsWhenAsked(name),
  );

const archgate = (log: string): string =>
  script(
    'scope=changed-adrs',
    'previous=',
    'for argument in "$@"; do',
    '  base=',
    '  case "$argument" in --base=*) base="${argument#--base=}" ;; esac',
    '  if [ "$previous" = --base ]; then base="$argument"; fi',
    '  if [ -n "$base" ] && ! git rev-parse --verify --quiet "$base" > /dev/null; then scope=every-adr; fi',
    '  previous="$argument"',
    'done',
    `echo "archgate $1 $scope" >> "${log}"`,
    failsWhenAsked('archgate'),
  );

const lintStaged = (log: string): string =>
  script(
    `echo "lint-staged" >> "${log}"`,
    'if [ -e untidy.txt ]; then echo tidy > untidy.txt; git add untidy.txt; fi',
    failsWhenAsked('lint-staged'),
  );

const REPORT =
  '{"testResults":[{"name":"%s/src/sum.test.ts","assertionResults":[{"fullName":"adds numbers","duration":%s}]}]}';

const testRunner = (log: string): string =>
  script(
    'suite=fast-tests',
    'report=',
    'scope=',
    'previous=',
    'for argument in "$@"; do',
    '  if [ "$previous" = --changed ]; then case "$argument" in -*) ;; *) scope=" since $argument" ;; esac; fi',
    '  case "$argument" in',
    '    *vitest.slow.config.ts) suite=slow-tests ;;',
    '    *vitest.build.config.ts) suite=build-tests ;;',
    '    --changed) scope=" of changed files" ;;',
    '    --changed=*) scope=" since ${argument#*=}" ;;',
    '    --outputFile=* | --outputFile.json=*) report="${argument#*=}" ;;',
    '  esac',
    '  previous="$argument"',
    'done',
    `echo "$suite$scope" >> "${log}"`,
    'if [ -n "$report" ]; then',
    '  duration=1',
    '  if [ -e test-duration.txt ]; then duration="$(cat test-duration.txt)"; fi',
    `  printf '${REPORT}' "$(pwd -P)" "$duration" > "$report"`,
    'fi',
    failsWhenAsked('$suite'),
  );

const QUICK_NPM = script(
  'for script in "$@"; do :; done',
  'case "$script" in',
  ...Object.entries(SCRIPTS).map(([name, command]) => `  ${name}) exec ${command} ;;`),
  'esac',
  'echo "no script $script"; exit 1',
);

export const standInTools = (log: string): Readonly<Record<string, string>> => ({
  ...Object.fromEntries(PLAIN_TOOLS.map((name) => [name, plainTool(name, log)])),
  archgate: archgate(log),
  'lint-staged': lintStaged(log),
  npm: QUICK_NPM,
  oxlint: toolForWholeProject('oxlint', log),
  tsc: toolForWholeProject('tsc', log),
  vitest: testRunner(log),
});
