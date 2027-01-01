import type { Support } from '../../../../tooling/acceptance/cases.ts';
import { observeSafetyLayers } from '../../../../tooling/acceptance/run-records.ts';
import { support as shared } from './setups.ts';

export const support: Support = {
  ...shared,
  observe: (project) => ({ ...shared.observe?.(project), ...observeSafetyLayers(project) }),
};
