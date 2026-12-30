import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import {
  commandLine,
  CONFIG_FILE,
  git,
  isolatedEnvironment,
  type Outcome,
  runHancrafted,
  temporaryFolder,
  writeFiles,
} from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

const NO_OBJECT = '0'.repeat(40);

const PLAIN_TOOLS = [
  'archgate',
  'boundaries-check',
  'build-check',
  'docs-check',
  'knip',
  'mutation-check',
  'oxfmt',
  'oxlint',
  'tsc',
];

const SCRIPTS = {
  boundaries: 'boundaries-check',
  build: 'build-check',
  'check:docs': 'docs-check',
  'format:check': 'oxfmt --check .',
  knip: 'knip',
  lint: 'oxlint .',
  'test:mutation': 'mutation-check',
};

const DEFAULT_CONFIG = {
  baseBranch: 'main',
  buildGlobs: ['src/**'],
  buildScript: 'build',
  docsGlobs: ['docs/**/*.md'],
};

const PATH_WITHOUT_INSTALLED_TOOLS = (process.env.PATH ?? '')
  .split(delimiter)
  .filter((folder) => !folder.includes('node_modules'))
  .join(delimiter);

const VARIABLES = { PATH: PATH_WITHOUT_INSTALLED_TOOLS };

const LOCKFILE = '{"lockfileVersion":3,"packages":{}}\n';

export interface Project {
  readonly folder: string;
  readonly log: string;
  readonly remote: string;
}

const failsWhenAsked = (name: string): string =>
  `if [ -e "${name}.fails" ]; then echo "${name} found a problem"; exit 1; fi`;

const plainTool = (name: string, log: string): string =>
  ['#!/bin/sh', `echo "${name}" >> "${log}"`, failsWhenAsked(name), ''].join('\n');

const lintStaged = (log: string): string =>
  [
    '#!/bin/sh',
    `echo "lint-staged" >> "${log}"`,
    'if [ -e untidy.txt ]; then echo tidy > untidy.txt; git add untidy.txt; fi',
    failsWhenAsked('lint-staged'),
    '',
  ].join('\n');

const QUICK_NPM = [
  '#!/bin/sh',
  'for script in "$@"; do :; done',
  'case "$script" in',
  ...Object.entries(SCRIPTS).map(([script, command]) => `  ${script}) exec ${command} ;;`),
  'esac',
  'echo "no script $script"; exit 1',
  '',
].join('\n');

const testRunner = (log: string): string =>
  [
    '#!/bin/sh',
    'suite=fast-tests',
    'report=',
    'for argument in "$@"; do',
    '  case "$argument" in',
    '    *vitest.slow.config.ts) suite=slow-tests ;;',
    '    *vitest.build.config.ts) suite=build-tests ;;',
    '    --outputFile=* | --outputFile.json=*) report="${argument#*=}" ;;',
    '  esac',
    'done',
    `echo "$suite" >> "${log}"`,
    'if [ -n "$report" ]; then',
    '  duration=1',
    '  if [ -e test-duration.txt ]; then duration="$(cat test-duration.txt)"; fi',
    '  printf \'{"testResults":[{"name":"%s/src/sum.test.ts","assertionResults":[{"fullName":"adds numbers","duration":%s}]}]}\' "$(pwd -P)" "$duration" > "$report"',
    'fi',
    'if [ -e "$suite.fails" ]; then echo "$suite found a problem"; exit 1; fi',
    '',
  ].join('\n');

export function installTool(project: Project, name: string, script: string): void {
  const file = join(project.folder, 'node_modules/.bin', name);
  writeFiles(project.folder, { [`node_modules/.bin/${name}`]: script });
  chmodSync(file, 0o755);
}

export function configure(project: Project, config: object = {}): void {
  writeFiles(project.folder, { [CONFIG_FILE]: `${JSON.stringify({ ...DEFAULT_CONFIG, ...config })}\n` });
}

export function commitAll(project: Project, message: string): string {
  git(project.folder, 'add', '--all');
  git(project.folder, 'commit', '--quiet', '--no-verify', '-m', message);
  return git(project.folder, 'rev-parse', 'HEAD');
}

export function uncommittedProject(config: object = {}): Project {
  const folder = temporaryFolder();
  const outside = temporaryFolder();
  const project = { folder, log: join(outside, 'ran.log'), remote: join(outside, 'remote.git') };
  writeFiles(folder, {
    '.archgate/adrs/README.md': 'Decisions\n',
    '.gitignore': 'node_modules/\n',
    'docs/guide.md': 'Guide\n',
    'node_modules/.package-lock.json': LOCKFILE,
    'package-lock.json': LOCKFILE,
    'package.json': `${JSON.stringify({ name: 'project', scripts: SCRIPTS, 'lint-staged': { '*': 'true' } })}\n`,
    'src/sum.ts': 'export const sum = (a: number, b: number): number => a + b;\n',
    'vitest.build.config.ts': 'export default {};\n',
    'vitest.slow.config.ts': 'export default {};\n',
  });
  configure(project, config);
  for (const name of PLAIN_TOOLS) installTool(project, name, plainTool(name, project.log));
  installTool(project, 'npm', QUICK_NPM);
  installTool(project, 'lint-staged', lintStaged(project.log));
  installTool(project, 'vitest', testRunner(project.log));
  git(folder, 'init', '--quiet', '--initial-branch=main');
  return project;
}

export function projectOnBranch(config: object = {}): Project {
  const project = uncommittedProject(config);
  commitAll(project, 'first');
  git(project.folder, 'checkout', '--quiet', '-b', 'topic');
  return project;
}

export const verify = (project: Project, ...args: readonly string[]): Outcome =>
  runHancrafted(['verify', ...args], { cwd: project.folder, env: VARIABLES });

export const checksRun = (project: Project): string[] =>
  existsSync(project.log) ? readFileSync(project.log, 'utf8').trim().split('\n') : [];

export function forgetChecks(project: Project): void {
  writeFileSync(project.log, '');
}

export const pushLine = (commit: string, branch: string): string =>
  `refs/heads/${branch} ${commit} refs/heads/${branch} ${NO_OBJECT}\n`;

export const pushHook = (project: Project, input: string): Outcome =>
  runHancrafted(['verify', 'push', '--from-hook'], { cwd: project.folder, env: VARIABLES, input });

export function installHook(project: Project, hook: 'pre-commit' | 'pre-push'): void {
  const [node, line] = commandLine('verify', hook === 'pre-commit' ? 'commit' : 'push', '--from-hook');
  const file = join(project.folder, '.git/hooks', hook);
  const command = [node, ...line].map((word) => `'${word}'`).join(' ');
  writeFiles(project.folder, { [`.git/hooks/${hook}`]: `#!/bin/sh\nexec ${command}\n` });
  chmodSync(file, 0o755);
}

export function addRemote(project: Project): void {
  git(project.folder, 'init', '--quiet', '--bare', project.remote);
  git(project.folder, 'remote', 'add', 'origin', project.remote);
}

export function tryGit(project: Project, ...args: readonly string[]): Outcome {
  const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com'];
  const result = spawnSync('git', [...identity, ...args], {
    cwd: project.folder,
    env: isolatedEnvironment(VARIABLES),
    encoding: 'utf8',
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}
