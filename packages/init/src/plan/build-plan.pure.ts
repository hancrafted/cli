import type { Facts } from '../detect/facts.types.ts';
import { formatJson } from './json-format.pure.ts';
import type { Action, AdrSyncRecords, JsonObject, PlanInput } from './plan.types.ts';
import { ARCHGATE_CONFIG_PATH } from '../integrations/archgate.pure.ts';
import { pointerSegment } from '../update/json-pointer.pure.ts';
import { DEFAULT_HOOKS } from '../integrations/husky.pure.ts';
import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import { has } from './selection.pure.ts';
import { decideTypescript } from './typescript-policy.pure.ts';
import { registry } from './registry.pure.ts';

const NODE_RANGE = '>=24 <25 || >=26';

const DOCS_GLOBS = ['*.md', 'docs/**/*.md'];

const docsGlobsOf = (input: PlanInput): string[] => [
  ...DOCS_GLOBS,
  ...(has(input, 'skills') ? ['.agents/skills/**/*.md'] : []),
  ...(has(input, 'eval') ? ['skills/**/*.md'] : []),
];

function seedConfig(input: PlanInput): string {
  const { facts, answers, version } = input;
  const packs = answers.archgate?.packs ?? [];
  const config: JsonObject = {
    baseBranch: facts.defaultBranch,
    sourceGlobs: ['src/**/*.ts'],
    docsGlobs: docsGlobsOf(input),
    buildScript: null,
    extraVerifySteps: [],
    adrExemptions: {},
    jsdocGlobs: [],
    zoneGlobs: {},
    slots: 'off',
    adrPacks: packs,
    integrations: answers.integrations,
    oxlintRules: answers.oxlint?.rules ?? ALL_CLEAN_CODE_RULES,
    huskyHooks: answers.husky?.hooks ?? DEFAULT_HOOKS,
    hancraftedVersion: version,
  };
  return formatJson(config);
}

const tsconfig = (include: string[]): string =>
  formatJson({
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'Bundler',
      strict: true,
      esModuleInterop: true,
      skipLibCheck: true,
      forceConsistentCasingInFileNames: true,
      resolveJsonModule: true,
      allowImportingTsExtensions: true,
      noEmit: true,
    },
    include,
  });

const BASE_INCLUDE = ['src', '*.ts', '*.mts'];

const EVAL_INCLUDE = ['evals', 'skills'];

const includeOf = (input: PlanInput): string[] =>
  has(input, 'eval') ? [...BASE_INCLUDE, ...EVAL_INCLUDE] : BASE_INCLUDE;

function typescriptActions(facts: Facts): Action[] {
  const { install, notice } = decideTypescript(facts);
  const actions: Action[] = [];
  if (install) actions.push({ kind: 'installDeps', dev: [install] });
  if (notice) actions.push({ kind: 'notice', message: notice });
  return actions;
}

function packageJsonFields(npmPlaceholders: JsonObject): Action {
  const patch = { type: 'module', engines: { node: NODE_RANGE } };
  const replacing = Object.keys(npmPlaceholders).length > 0 ? { replacing: npmPlaceholders } : {};
  return { kind: 'mergeJson', path: 'package.json', patch, ...replacing };
}

const handedToAdrSync = ({ paths, domains }: AdrSyncRecords): Action[] => [
  ...paths.map((path): Action => ({ kind: 'handOff', path })),
  ...domains.map((name): Action => ({
    kind: 'handOff',
    path: ARCHGATE_CONFIG_PATH,
    pointer: `/domains/${pointerSegment(name)}`,
  })),
];

export function buildPlan(input: PlanInput): Action[] {
  const { facts } = input;
  const actions: Action[] = [
    { kind: 'managedBlock', path: '.npmrc', body: 'save-prefix=~', comment: 'hash' },
    packageJsonFields(input.npmPlaceholders),
    { kind: 'writeFile', path: '.nvmrc', contents: '24\n', overwrite: false },
    { kind: 'writeFile', path: 'harness.config.json', contents: seedConfig(input), overwrite: false },
    ...typescriptActions(facts),
    { kind: 'appendLines', path: '.gitignore', lines: ['node_modules/', '.env'] },
    { kind: 'writeFile', path: 'tsconfig.json', contents: tsconfig(includeOf(input)), overwrite: false },
  ];
  for (const integration of registry) {
    if (has(input, integration.id)) actions.push(...integration.plan(input));
  }
  return [...actions, ...handedToAdrSync(input.bundle.adrSyncRecords)];
}
