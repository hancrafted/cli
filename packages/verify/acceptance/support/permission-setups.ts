import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { observeSafetyLayers } from '../../../../tooling/acceptance/run-records.ts';
import { commitAll, gitIn, setStepsAside, take } from './repository.ts';
import { support as shared } from './setups.ts';

const topicFromRelease: Setup = (project) => {
  gitIn(project, 'config', 'user.name', 'Test');
  gitIn(project, 'config', 'user.email', 'test@example.com');
  setStepsAside(project);
  commitAll(project, 'first');
  gitIn(project, 'switch', '--quiet', '--create', 'release');
  take(project, 'release');
  commitAll(project, 'release');
  gitIn(project, 'switch', '--quiet', '--create', 'topic');
  take(project, 'commit');
  commitAll(project, 'change');
};

export const permissionSupport: Support = {
  ...shared,
  setups: { ...shared.setups, 'branch topic starts on the branch release': topicFromRelease },
  observe: (project) => ({ ...shared.observe?.(project), ...observeSafetyLayers(project) }),
};
