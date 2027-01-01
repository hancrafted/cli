import { globSync } from 'node:fs';
import { join } from 'node:path';
import type { Support } from '../../../../tooling/acceptance/cases.ts';
import type { Tree } from '../../../../tooling/acceptance/layers.ts';
import { readText } from '../../../../tooling/acceptance/repository.ts';
import { observeSafetyLayers } from '../../../../tooling/acceptance/run-records.ts';
import { RESULTS } from './results.ts';
import { support as shared } from './setups.ts';

const PROTECTED = ['packages/shop/hancrafted.config.yaml', 'hancrafted.config.yaml', '.husky/pre-push'];

function observeKeptVersions(project: string): Tree {
  const results = join(project, RESULTS);
  const kept = globSync(['**/hancrafted.config.yaml', '**/.husky/pre-push'], { cwd: results }).map((path) => {
    const name = PROTECTED.find((file) => path.endsWith(`/${file}`)) ?? path;
    return `${name}: ${readText(results, path).trim().split('\n').at(-1)}`;
  });
  return kept.length === 0 ? {} : { 'observed/kept-in-the-results.txt': `${kept.toSorted().join('\n')}\n` };
}

export const permissionSupport: Support = {
  ...shared,
  observe: (project) => ({ ...observeSafetyLayers(project), ...observeKeptVersions(project) }),
};
