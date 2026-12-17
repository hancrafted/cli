import { PRINT_WIDTH } from '../plan/json-format.pure.ts';
import type { Integration } from '../plan/plan.types.ts';
import { HARNESS_IGNORES } from './ignores.pure.ts';

export const VITEST_RANGE = '>=5.1.2 <5.2.0';

export const PUBLISHED_IN_LOCKSTEP_WITH: Readonly<Record<string, string>> = { '@vitest/coverage-v8': 'vitest' };

export const VITE_RANGE = '^6.4.0 || ^7.0.0 || ^8.0.0';

export const VITE_DEPENDENCY = `vite@${VITE_RANGE}`;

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

const LIVE_GLOB = '**/*.live.test.ts';

const LANE_GLOBS = ['**/*.slow.test.ts', '**/*.build.test.ts', LIVE_GLOB];

const LIVE_VARIABLE = 'HANCRAFTED_LIVE';

const TIMEOUT_SCALE_VARIABLE = 'HANCRAFTED_TIMEOUT_SCALE';

const PROCESS_DECLARATION = 'declare const process: { env: Record<string, string | undefined> };';

const TIMEOUTS = `    testTimeout: Math.round(30_000 * timeoutScale),
    hookTimeout: Math.round(10_000 * timeoutScale),`;

const SCALE_IMPORT = "import { timeoutScale } from './vitest.timeout-scale.ts';";

function excludeList(globs: string[]): string {
  const entries = globs.map((glob) => `'${glob}'`);
  const oneLine = `    exclude: [...configDefaults.exclude, ${entries.join(', ')}],`;
  if (oneLine.length <= PRINT_WIDTH) return oneLine;
  return `    exclude: [\n      ...configDefaults.exclude,\n${entries.map((entry) => `      ${entry},`).join('\n')}\n    ],`;
}

const SETUP_NAMES = REPOSITORY_VARIABLES.map((name) => `  '${name}',`).join('\n');

const SETUP = `const REPOSITORY_VARIABLES = [\n${SETUP_NAMES}\n];\n\n${PROCESS_DECLARATION}\n\nconst { env } = process;\n\nfor (const name of REPOSITORY_VARIABLES) delete env[name];\n\nexport {};\n`;

const TIMEOUT_SCALE = `const MAXIMUM_TIMEOUT_SCALE = 100;

${PROCESS_DECLARATION}

const { env } = process;

function timeoutScaleFrom(value: string | undefined): number {
  const scale = value === undefined || value.trim() === '' ? Number.NaN : Number(value);
  if (!Number.isFinite(scale) || scale < 1) return 1;
  return Math.min(scale, MAXIMUM_TIMEOUT_SCALE);
}

export const timeoutScale = timeoutScaleFrom(env.${TIMEOUT_SCALE_VARIABLE});
`;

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

const CONFIG = `import { configDefaults, defineConfig } from 'vitest/config';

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

const LIVE_SETUP = `${PROCESS_DECLARATION}

const { env } = process;

export function setup(): void {
  if (env.${LIVE_VARIABLE} !== '1') {
    throw new Error('the live lane calls paid agents and APIs; set ${LIVE_VARIABLE}=1 to opt in');
  }
}
`;

const LANE_LIVE = `import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./vitest.live.setup.ts'],
    setupFiles: ['./vitest.setup.ts'],
    include: ['${LIVE_GLOB}'],
${excludeList(HARNESS_IGNORES)}
    testTimeout: 300_000,
    hookTimeout: 60_000,
  },
});
`;

const LANE_SLOW = laneConfig('**/*.slow.test.ts');

const LANE_BUILD = laneConfig('**/*.build.test.ts');

export const vitest: Integration = {
  id: 'vitest',
  label: 'vitest — testing',

  plan() {
    return [
      { kind: 'installDeps', dev: [`vitest@${VITEST_RANGE}`, `@vitest/coverage-v8@${VITEST_RANGE}`, VITE_DEPENDENCY] },
      { kind: 'writeFile', path: 'vitest.setup.ts', contents: SETUP, overwrite: true },
      { kind: 'writeFile', path: 'vitest.timeout-scale.ts', contents: TIMEOUT_SCALE, overwrite: true },
      { kind: 'writeFile', path: 'vitest.config.ts', contents: CONFIG, overwrite: true },
      { kind: 'writeFile', path: 'vitest.slow.config.ts', contents: LANE_SLOW, overwrite: true },
      { kind: 'writeFile', path: 'vitest.build.config.ts', contents: LANE_BUILD, overwrite: true },
      { kind: 'writeFile', path: 'vitest.live.config.ts', contents: LANE_LIVE, overwrite: true },
      { kind: 'writeFile', path: 'vitest.live.setup.ts', contents: LIVE_SETUP, overwrite: true },
      {
        kind: 'mergePackageJson',
        patch: {
          scripts: {
            test: 'vitest run',
            'test:watch': 'vitest watch',
            'test:live': 'vitest run --config vitest.live.config.ts',
          },
        },
      },
      { kind: 'appendLines', path: '.gitignore', lines: ['coverage/'] },
    ];
  },
};
