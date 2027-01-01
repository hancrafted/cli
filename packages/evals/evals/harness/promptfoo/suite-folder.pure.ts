import type { AbsolutePath } from '@hancrafted/kernel';

import { under } from '../absolute.pure.ts';

export const CONFIG_FILE = 'promptfooconfig.yaml';

const SMOKE_SUITE = 'fake-cli';

export function suiteFolder(
  repo: AbsolutePath,
  suite: string,
  hasConfig: (folder: AbsolutePath) => boolean,
): AbsolutePath {
  const own = under(repo, 'evals/skills', suite);
  if (suite !== SMOKE_SUITE || hasConfig(own)) return own;
  const smoke = under(repo, 'evals/harness/smoke');
  return hasConfig(smoke) ? smoke : own;
}
