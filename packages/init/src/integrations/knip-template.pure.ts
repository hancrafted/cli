import { formatJson } from '../plan/json-format.pure.ts';
import type { IntegrationId, JsonObject } from '../plan/plan.types.ts';

const RUN_BY_THE_BINARY: readonly IntegrationId[] = ['verify', 'mutation', 'markdown-harness'];

const binariesOutsideTheProject = (selected: IntegrationId[]): JsonObject =>
  RUN_BY_THE_BINARY.some((id) => selected.includes(id)) ? { ignoreBinaries: ['hancrafted'] } : {};

function toolsRunByScriptsOfOthers(selected: IntegrationId[]): string[] {
  return [
    ...(selected.includes('archgate') ? ['archgate'] : []),
    ...(selected.includes('husky') ? ['lint-staged'] : []),
    ...(selected.includes('mutation') ? ['fallow-type-aware'] : []),
  ];
}

export function knipConfig(selected: IntegrationId[]): string {
  const withArchgate = selected.includes('archgate');
  const project = ['src/**/*.ts', '*.ts'];
  if (withArchgate) project.push('.archgate/**/*.ts');

  const entry = [
    ...(withArchgate ? ['.archgate/adrs/*.rules.ts'] : []),
    ...(selected.includes('vitest') ? ['vitest.slow.config.ts', 'vitest.build.config.ts'] : []),
    ...(selected.includes('vitest') && selected.includes('mutation') ? ['vitest.mutation.config.ts'] : []),
  ];
  const config: JsonObject = {
    $schema: 'https://unpkg.com/knip@6/schema.json',
    ...(entry.length > 0 ? { entry } : {}),
    project,
    ignore: ['.agents/**'],
    ignoreDependencies: toolsRunByScriptsOfOthers(selected),
    ...binariesOutsideTheProject(selected),
    ignoreExportsUsedInFile: true,
  };
  return formatJson(config);
}
