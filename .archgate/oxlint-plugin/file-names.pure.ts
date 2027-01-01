import { isGenerated } from './governed-files.pure.ts';
import { KEBAB_NAME, placesBesidePackages, placesInPackages } from './package-folders.pure.ts';
import type { CodeRule, SourceFile } from './plugin.types.ts';

// decision: HMOD-002 §1.2
// decision: HMOD-002 §1.4
const CLASSIFIERS = [
  'pure',
  'impure',
  'types',
  'testing',
  'test',
  'slow.test',
  'build.test',
  'acceptance.test',
  'live.test',
];
// decision: HMOD-002 §2.2
const MECHANISM_NAMES = new Set(['utils', 'util', 'common', 'helpers', 'helper', 'misc']);
const KEBAB = '[a-z0-9]+(?:-[a-z0-9]+)*';
const EXTENSION = '(?:[cm]?[jt]s|[jt]sx)';
const ENTRY_POINT = new RegExp(`^${KEBAB}\\.${EXTENSION}$`);
const CLASSIFIED = new RegExp(`^${KEBAB}\\.(?:${CLASSIFIERS.join('|').replaceAll('.', '\\.')})\\.${EXTENSION}$`);

const mechanismProblem = (name: string): string | null =>
  MECHANISM_NAMES.has(name.split('.')[0]) ? `'${name}' names a mechanism — name the file after its subject` : null;

function shapeProblem(name: string, atPackageRoot: boolean): string | null {
  if ((atPackageRoot ? ENTRY_POINT : CLASSIFIED).test(name)) return null;
  return atPackageRoot
    ? `Package root file '${name}' is an entry point: kebab-case with no classifier`
    : `'${name}' needs exactly one classifier: .pure, .impure, .types, .testing or .test (lanes: .slow.test, .build.test, .acceptance.test, .live.test)`;
}

function nameProblem({ path, settings: { packageFolders } }: SourceFile): string | null {
  const [inside] = placesInPackages(path, packageFolders);
  if (inside === undefined) {
    const [beside] = placesBesidePackages(path, packageFolders);
    return beside === undefined ? null : mechanismProblem(beside.path);
  }
  const folders = inside.path.split('/');
  const name = folders.pop() ?? '';
  const odd = [...inside.names, ...folders].find((folder) => !KEBAB_NAME.test(folder) || MECHANISM_NAMES.has(folder));
  if (odd !== undefined) return `folder '${odd}' must be a kebab-case subject name, never a mechanism like utils`;
  return mechanismProblem(name) ?? shapeProblem(name, folders.length === 0);
}

export const fileNames: CodeRule = {
  covers: ({ path }) => !isGenerated(path),
  check(file) {
    const problem = nameProblem(file);
    return problem === null ? [] : [{ line: 1, message: `${problem} (HMOD-002 [hmod-file-names]).` }];
  },
};
