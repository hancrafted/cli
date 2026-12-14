import type { ZoneGlobs } from '../detect/facts.types.ts';
import { formatJson } from '../plan/json-format.pure.ts';
import type { Action, Integration, JsonObject, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { binariesOutsideTheProject, ignoredPaths } from './ignores.pure.ts';
import { classifierModel, TEST_GLOBS, zoneModel } from './fallow-zones.pure.ts';

export const FALLOW_VERSION = '3.51.0';

const RULE_PACK_FILE = 'harness-hmod.rulepack.json';
const CLASSIFIER_CONFIG_FILE = '.fallowrc.classifiers.json';

const KNIP_OWNED = [
  'unused-exports',
  'unused-types',
  'unused-dependencies',
  'unused-dev-dependencies',
  'unused-optional-dependencies',
  'unused-enum-members',
  'unused-class-members',
  'duplicate-exports',
];

const BASE_RULES = [
  'circular-dependencies',
  'unused-files',
  'unresolved-imports',
  'unlisted-dependencies',
  'dev-dependencies-in-production',
  'boundary-violation',
];

const UNZONED_ROOT_FILES = [
  '*.config.{ts,mts,cts,js,mjs,cjs}',
  'vitest.setup.ts',
  'vitest.timeout-scale.ts',
  'vitest.live.setup.ts',
];

const PACKAGE_ENTRIES = 'src/packages/*/*.{ts,tsx,mts,cts}';

const ALL_OFF = [...KNIP_OWNED, ...BASE_RULES.filter((rule) => rule !== 'boundary-violation')];

const severities = (names: string[], severity: string): [string, string][] => names.map((name) => [name, severity]);

const EVAL_UNZONED = ['evals/**', 'skills/**'];

const EVAL_ENTRIES = ['evals/harness/**/*.ts'];

const isHmod = (input: PlanInput): boolean => (input.answers.archgate?.packs ?? []).includes('hmod');

function boundaries(input: PlanInput, hmod: boolean): JsonObject {
  const model = zoneModel(input.facts.zoneGlobs, hmod);
  const unzoned = has(input, 'eval') ? [...UNZONED_ROOT_FILES, ...EVAL_UNZONED] : UNZONED_ROOT_FILES;
  return {
    zones: model.zones,
    rules: model.rules,
    coverage: { requireAllFiles: true, allowUnmatched: unzoned },
  };
}

function fallowConfig(input: PlanInput): string {
  const hmod = isHmod(input);
  const config: JsonObject = {
    $schema: './node_modules/fallow/schema.json',
    minimumVersion: FALLOW_VERSION,
    entry: [
      ...(hmod ? [PACKAGE_ENTRIES] : []),
      ...TEST_GLOBS,
      'vitest.slow.config.ts',
      'vitest.build.config.ts',
      'vitest.live.config.ts',
      'vitest.live.setup.ts',
      'vitest.mutation.config.ts',
      ...(has(input, 'eval') ? EVAL_ENTRIES : []),
    ],
    ignorePatterns: ignoredPaths(input),
    rules: Object.fromEntries([
      ...severities(KNIP_OWNED, 'off'),
      ...severities(BASE_RULES, 'error'),
      ...(hmod ? [['policy-violation', 'error']] : []),
    ]),
    boundaries: boundaries(input, hmod),
    ...(hmod ? { rulePacks: [`./${RULE_PACK_FILE}`] } : {}),
    ...binariesOutsideTheProject(input),
  };
  return formatJson(config);
}

function classifierConfig(ignores: string[]): string {
  const model = classifierModel();
  const config: JsonObject = {
    $schema: './node_modules/fallow/schema.json',
    minimumVersion: FALLOW_VERSION,
    entry: [PACKAGE_ENTRIES, ...TEST_GLOBS],
    ignorePatterns: ignores,
    rules: Object.fromEntries([...severities(ALL_OFF, 'off'), ['boundary-violation', 'error']]),
    boundaries: { zones: model.zones, rules: model.rules },
  };
  return formatJson(config);
}

const NODE_BUILTIN_NAMES = [
  'assert',
  'async_hooks',
  'buffer',
  'child_process',
  'cluster',
  'console',
  'constants',
  'crypto',
  'dgram',
  'diagnostics_channel',
  'dns',
  'domain',
  'events',
  'ffi',
  'fs',
  'http',
  'http2',
  'https',
  'inspector',
  'module',
  'net',
  'os',
  'path',
  'perf_hooks',
  'process',
  'punycode',
  'querystring',
  'readline',
  'repl',
  'sea',
  'sqlite',
  'stream',
  'string_decoder',
  'sys',
  'test',
  'timers',
  'tls',
  'trace_events',
  'tty',
  'url',
  'util',
  'v8',
  'vm',
  'wasi',
  'worker_threads',
  'zlib',
];

function builtinSpecifiers(): string[] {
  return NODE_BUILTIN_NAMES.flatMap((name) => [name, `node:${name}`]);
}

function hmodRulePack(zoneGlobs: ZoneGlobs | undefined): string {
  const { noBuiltinZones } = zoneModel(zoneGlobs, true);
  const specifiers = builtinSpecifiers();
  const rules: JsonObject[] = [
    {
      id: 'hmod-pure-no-builtins',
      kind: 'banned-import',
      specifiers,
      files: ['**/*.pure.{ts,tsx,mts,cts}'],
      message: 'HMOD-004: a .pure file imports no Node builtin; take the value as an argument.',
      severity: 'error',
    },
  ];
  if (noBuiltinZones.length) {
    rules.push({
      id: 'hmod-no-builtins-outside-gate',
      kind: 'banned-import',
      specifiers,
      zones: noBuiltinZones,
      exclude: TEST_GLOBS,
      message: 'HMOD-006: only a gate Package imports a Node builtin; reach it through the gate entry points.',
      severity: 'error',
    });
  }
  return formatJson({ version: 1, name: 'harness', rules });
}

const CHECK = 'fallow dead-code';

const boundariesScript = (hmod: boolean): string =>
  hmod ? `${CHECK} && ${CHECK} --config ${CLASSIFIER_CONFIG_FILE}` : CHECK;

function hmodActions(zoneGlobs: ZoneGlobs | undefined, ignores: string[]): Action[] {
  return [
    { kind: 'writeFile', path: RULE_PACK_FILE, contents: hmodRulePack(zoneGlobs), overwrite: true },
    { kind: 'writeFile', path: CLASSIFIER_CONFIG_FILE, contents: classifierConfig(ignores), overwrite: true },
  ];
}

export const fallow: Integration = {
  id: 'fallow',
  label: 'fallow — dependency graph & module boundaries',

  plan(input) {
    const hmod = isHmod(input);
    const { zoneGlobs } = input.facts;
    const ignores = ignoredPaths(input);
    return [
      { kind: 'installDeps', dev: [`fallow@${FALLOW_VERSION}`] },
      { kind: 'writeFile', path: '.fallowrc.json', contents: fallowConfig(input), overwrite: true },
      ...(hmod ? hmodActions(zoneGlobs, ignores) : []),
      { kind: 'appendLines', path: '.gitignore', lines: ['.fallow/'] },
      { kind: 'mergePackageJson', patch: { scripts: { boundaries: boundariesScript(hmod) } } },
    ];
  },
};
