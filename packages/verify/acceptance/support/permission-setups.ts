import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { observeSafetyLayers } from '../../../../tooling/acceptance/run-records.ts';
import { commitAll, gitIn, setStepsAside, take } from './repository.ts';
import { support as shared } from './setups.ts';

function commitOnMain(project: string): void {
  gitIn(project, 'switch', '--quiet', 'main');
  take(project, 'main');
  commitAll(project, 'later');
  gitIn(project, 'switch', '--quiet', 'topic');
}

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

const topic: Setup = (project) => shared.setups?.['branch topic']?.(project);

const followedBy =
  (setup: Setup, last: (project: string) => void): Setup =>
  (project) => {
    setup(project);
    last(project);
  };

function deleteTheConfig(project: string): void {
  gitIn(project, 'rm', '--quiet', 'hancrafted.config.yaml');
  commitAll(project, 'delete');
}

export const permissionSupport: Support = {
  ...shared,
  setups: {
    ...shared.setups,
    'branch topic starts on the branch release': topicFromRelease,
    'branch topic starts on the branch release, then main moves on': followedBy(topicFromRelease, commitOnMain),
    'branch topic, then main moves on': followedBy(topic, commitOnMain),
    'branch topic, the config is deleted in a commit': followedBy(topic, deleteTheConfig),
  },
  observe: (project) => ({ ...shared.observe?.(project), ...observeSafetyLayers(project) }),
};
