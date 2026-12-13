import type { Facts } from '../plan/facts.types.ts';
import type { Action, Answers, Ctx, Target } from '../plan/plan.types.ts';
import { decideTypescript } from '../plan/typescript-policy.pure.ts';
import { registry } from './registry.pure.ts';

const NODE_RANGE = '>=24 <25 || >=26';

interface SeedInputs {
  facts: Facts;
  version: string;
  packs: readonly string[];
}

function seedConfig({ facts, version, packs }: SeedInputs): string {
  const adrPacks = packs.length > 0 ? `  "adrPacks": ${JSON.stringify(packs)},\n` : '';
  return `{
  "baseBranch": ${JSON.stringify(facts.defaultBranch)},
  "sourceGlobs": ["src/**/*.ts"],
  "buildScript": null,
  "extraVerifySteps": [],
  "adrExemptions": {},
  "jsdocGlobs": [],
  "zoneGlobs": {},
  "slots": "off",
${adrPacks}  "hancraftedVersion": ${JSON.stringify(version)}
}
`;
}

const TSCONFIG = `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "allowImportingTsExtensions": true,
    "noEmit": true
  },
  "include": ["src", "*.ts", "*.mts"]
}
`;

function typescriptActions(facts: Facts): Action[] {
  const { install, notice } = decideTypescript(facts);
  const actions: Action[] = [];
  if (install) actions.push({ kind: 'installDeps', dev: [install] });
  if (notice) actions.push({ kind: 'notice', message: notice });
  return actions;
}

export function buildPlan(answers: Answers, target: Target): Action[] {
  const selected = answers.integrations;
  const { facts, version } = target;
  const packs = answers.archgate?.packs ?? [];
  const ctx: Ctx = { ...target, selected, answers, packs };
  const actions: Action[] = [
    { kind: 'managedBlock', path: '.npmrc', body: 'save-prefix=~', comment: 'hash' },
    { kind: 'mergeJson', path: 'package.json', patch: { type: 'module', engines: { node: NODE_RANGE } } },
    { kind: 'writeFile', path: '.nvmrc', contents: '24\n', overwrite: false },
    {
      kind: 'writeFile',
      path: 'harness.config.json',
      contents: seedConfig({ facts, version, packs }),
      overwrite: false,
    },
    ...typescriptActions(facts),
    { kind: 'appendLines', path: '.gitignore', lines: ['node_modules/', '.env'] },
    { kind: 'writeFile', path: 'tsconfig.json', contents: TSCONFIG, overwrite: false },
  ];
  for (const integration of registry) {
    if (!selected.includes(integration.id)) continue;
    actions.push(...integration.plan(ctx));
  }
  return actions;
}
