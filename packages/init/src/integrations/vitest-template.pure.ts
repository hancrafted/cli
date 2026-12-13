import { HARNESS_IGNORES } from './oxlint-template.pure.ts';

const REPOSITORY_VARIABLES = [
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_CONFIG',
  'GIT_CONFIG_PARAMETERS',
  'GIT_CONFIG_COUNT',
  'GIT_OBJECT_DIRECTORY',
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_IMPLICIT_WORK_TREE',
  'GIT_GRAFT_FILE',
  'GIT_INDEX_FILE',
  'GIT_NO_REPLACE_OBJECTS',
  'GIT_REPLACE_REF_BASE',
  'GIT_PREFIX',
  'GIT_SHALLOW_FILE',
  'GIT_COMMON_DIR',
];

const LANE_GLOBS = ['**/*.slow.test.ts', '**/*.build.test.ts'];
const PRINT_WIDTH = 120;

const TIMEOUT_SCALE_VARIABLE = 'HANCRAFTED_TIMEOUT_SCALE';

const TIMEOUTS = `    testTimeout: Math.round(30_000 * timeoutScale),
    hookTimeout: Math.round(10_000 * timeoutScale),`;

const SCALE_IMPORT = "import { timeoutScale } from './vitest.timeout-scale';";

function excludeList(globs: string[]): string {
  const entries = globs.map((glob) => `'${glob}'`);
  const oneLine = `    exclude: [...configDefaults.exclude, ${entries.join(', ')}],`;
  if (oneLine.length <= PRINT_WIDTH) return oneLine;
  return `    exclude: [\n      ...configDefaults.exclude,\n${entries.map((entry) => `      ${entry},`).join('\n')}\n    ],`;
}

export function vitestSetup(): string {
  const names = REPOSITORY_VARIABLES.map((name) => `  '${name}',`).join('\n');
  const runtime = 'globalThis as unknown as { process: { env: Record<string, string | undefined> } }';
  return `const REPOSITORY_VARIABLES = [\n${names}\n];\n\nconst { env } = (${runtime}).process;\n\nfor (const name of REPOSITORY_VARIABLES) delete env[name];\n`;
}

export function vitestTimeoutScale(): string {
  return `const MAXIMUM_TIMEOUT_SCALE = 100;

const { env } = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process;

function timeoutScaleFrom(value: string | undefined): number {
  const scale = value === undefined || value.trim() === '' ? Number.NaN : Number(value);
  if (!Number.isFinite(scale) || scale < 1) return 1;
  return Math.min(scale, MAXIMUM_TIMEOUT_SCALE);
}

export const timeoutScale = timeoutScaleFrom(env.${TIMEOUT_SCALE_VARIABLE});
`;
}

function laneConfig(include: string): string {
  return `import { configDefaults, defineConfig } from 'vitest/config';

${SCALE_IMPORT}

export default defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
    include: ['${include}'],
${excludeList(HARNESS_IGNORES)}
${TIMEOUTS}
  },
});
`;
}

export function vitestSlowConfig(): string {
  return laneConfig('**/*.slow.test.ts');
}

export function vitestBuildConfig(): string {
  return laneConfig('**/*.build.test.ts');
}

export function vitestConfig(): string {
  return `import { configDefaults, defineConfig } from 'vitest/config';

${SCALE_IMPORT}

export default defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
    include: ['**/*.{test,spec}.ts'],
${excludeList([...HARNESS_IGNORES, ...LANE_GLOBS])}
    testTimeout: Math.round(5_000 * timeoutScale),
    hookTimeout: Math.round(10_000 * timeoutScale),
    coverage: {
      provider: 'v8',
    },
  },
});
`;
}
