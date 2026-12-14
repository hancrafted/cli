import type { ProcessEnvironment } from '@hancrafted/kernel';

const REPOSITORY_VARIABLES: ReadonlySet<string> = new Set([
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_CONFIG',
  'GIT_CONFIG_PARAMETERS',
  'GIT_CONFIG_COUNT',
  'GIT_OBJECT_DIRECTORY',
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_IMPLICIT_WORK_TREE',
  'GIT_GRAFT_FILE',
  'GIT_INDEX_FILE',
  'GIT_NO_REPLACE_OBJECTS',
  'GIT_REPLACE_REF_BASE',
  'GIT_PREFIX',
  'GIT_SHALLOW_FILE',
  'GIT_COMMON_DIR',
]);

export function baseEnvironmentOf(
  variables: Readonly<Record<string, string | undefined>>,
  extra: Readonly<Record<string, string>>,
  omit: (name: string) => boolean = () => false,
): ProcessEnvironment {
  const kept = Object.entries(variables).filter(
    (entry): entry is [string, string] =>
      entry[1] !== undefined && !REPOSITORY_VARIABLES.has(entry[0]) && !omit(entry[0]),
  );
  return { ...Object.fromEntries(kept), ...extra } as ProcessEnvironment;
}
