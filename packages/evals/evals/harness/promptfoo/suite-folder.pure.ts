import type { AbsolutePath } from '@hancrafted/kernel';

import { relativeTo, under } from '../absolute.pure.ts';
import { InvalidCall } from '../invalid-call.pure.ts';
import type { SuitePlaces } from './suite-folder.types.ts';

export const CONFIG_FILE = 'promptfooconfig.yaml';

const SMOKE_SUITE = 'fake-cli';

const foldersOf = ({ repo, suiteFolders }: SuitePlaces, suite: string): AbsolutePath[] => [
  ...new Set(suiteFolders.map((folder) => under(repo, folder, suite))),
];

export function suiteFolder(
  places: SuitePlaces,
  suite: string,
  hasConfig: (folder: AbsolutePath) => boolean,
): AbsolutePath {
  const { repo } = places;
  const folders = foldersOf(places, suite);
  const [found, ...others] = folders.filter(hasConfig);
  if (others.length > 0) {
    const names = [found, ...others].map((folder) => relativeTo(repo, folder)).join(' and ');
    throw new InvalidCall(`${suite} names more than one suite: ${names}; give each a name of its own`);
  }
  if (found !== undefined) return found;
  const smoke = under(repo, 'evals/harness/smoke');
  return suite === SMOKE_SUITE && hasConfig(smoke) ? smoke : folders[0];
}

export function missingSuiteText(places: SuitePlaces, suite: string): string {
  const configs = foldersOf(places, suite).map((folder) => relativeTo(places.repo, under(folder, CONFIG_FILE)));
  return `no ${configs.join(' or ')} in ${places.repo}`;
}
