import { formatJson } from '../plan/json-format.pure.ts';
import type { IntegrationId, Integration, JsonObject, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { ARCHGATE_TS } from './ignores.pure.ts';

const RUN_BY_THE_BINARY: readonly IntegrationId[] = ['verify', 'mutation', 'markdown-harness'];

const binariesOutsideTheProject = (input: PlanInput): JsonObject =>
  RUN_BY_THE_BINARY.some((id) => has(input, id)) ? { ignoreBinaries: ['hancrafted'] } : {};

function toolsRunByScriptsOfOthers(input: PlanInput): string[] {
  return [
    ...(has(input, 'archgate') ? ['archgate'] : []),
    ...(has(input, 'husky') ? ['lint-staged'] : []),
    ...(has(input, 'mutation') ? ['fallow-type-aware'] : []),
  ];
}

function knipConfig(input: PlanInput): string {
  const withArchgate = has(input, 'archgate');
  const project = ['src/**/*.ts', '*.ts'];
  if (withArchgate) project.push(ARCHGATE_TS);

  const entry = [
    ...(withArchgate ? ['.archgate/adrs/*.rules.ts'] : []),
    ...(has(input, 'vitest') ? ['vitest.slow.config.ts', 'vitest.build.config.ts'] : []),
    ...(has(input, 'vitest') && has(input, 'mutation') ? ['vitest.mutation.config.ts'] : []),
  ];
  const config: JsonObject = {
    $schema: 'https://unpkg.com/knip@6/schema.json',
    ...(entry.length > 0 ? { entry } : {}),
    project,
    ignore: ['.agents/**'],
    ignoreDependencies: toolsRunByScriptsOfOthers(input),
    ...binariesOutsideTheProject(input),
    ignoreExportsUsedInFile: true,
  };
  return formatJson(config);
}

export const knip: Integration = {
  id: 'knip',
  label: 'knip — unused files, deps & exports',

  plan(input) {
    return [
      { kind: 'installDeps', dev: ['knip'] },
      { kind: 'writeFile', path: 'knip.json', contents: knipConfig(input), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { knip: 'knip' } } },
    ];
  },
};
