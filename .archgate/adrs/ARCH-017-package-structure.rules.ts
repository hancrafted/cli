/// <reference path="../rules.d.ts" />

type Story = string;

// decision: ARCH-017 §7
const OPEN_FOLDERS: Readonly<Record<Story, readonly string[]>> = {
  'package-structure': [
    'packages/evals/evals',
    'packages/init/fixtures',
    'packages/init/src/command/testing',
    'packages/init/src/integrations/testing',
    'packages/init/src/update/testing',
    'packages/markdown/fixtures',
    'packages/markdown/src/packages',
    'packages/slots/src/fixtures',
    'packages/verify/src/testing',
    'tooling/acceptance',
    'tooling/acceptance/acceptance',
    'tooling/acceptance/src',
    'tooling/boundaries/src',
    'tooling/context/src',
    'tooling/gate/src',
    'tooling/knowledge/src',
    'tooling/maintenance/src',
    'tooling/release/src',
  ],
};

// decision: ARCH-017 §1
const FOLDERS = ['src', 'acceptance', 'docs', 'assets', 'skills', 'packs'];
const FILES = ['package.json', 'GLOSSARY.md', 'README.md', 'LICENSE', '.gitignore', '.gitattributes', '.trivyignore'];

// decision: ARCH-017 §3
const ENTRY_POINT_RE = /^(?:index|contract|testing|main)\.ts$|\.generated\.ts$/;

// decision: ARCH-017 §6
const SUITE_FOLDERS = ['cases', 'projects', 'support'];

const GOVERNED_FOLDERS = ['src', 'acceptance', 'docs'];
const CASE_FOLDER_RE = /^acceptance\/(?:cases|projects)\//;

const FILE_MANAGER_FILE = '.DS_Store';

const RULES_FILE = '.archgate/adrs/ARCH-017-package-structure.rules.ts';
const SUFFIX = '(ARCH-017 [package-structure]).';

interface Breach {
  folder: string;
  problem: string;
}

interface Area {
  root: string;
  isPackage: boolean;
  files: string[];
}

function areasOf(paths: readonly string[]): Area[] {
  const areas = new Map<string, Area>();
  for (const path of [...paths].sort()) {
    const [parent, name, ...inside] = path.split('/');
    if (inside.length === 0 || inside.at(-1) === FILE_MANAGER_FILE) continue;
    const root = `${parent}/${name}`;
    const area = areas.get(root) ?? { root, isPackage: parent === 'packages', files: [] };
    area.files.push(inside.join('/'));
    areas.set(root, area);
  }
  return [...areas.values()];
}

function holdsOnlyTypes({ isPackage, files }: Area): boolean {
  const sources = files.filter((file) => file.startsWith('src/') && file !== 'src/index.ts');
  return isPackage && sources.length > 0 && sources.every((file) => file.endsWith('.types.ts'));
}

function missingEntries(area: Area): Breach[] {
  const required = [
    'src/',
    ...(holdsOnlyTypes(area) ? [] : ['acceptance/']),
    ...(area.isPackage ? ['package.json'] : []),
  ];
  return required
    .filter((entry) => !area.files.some((file) => file.startsWith(entry)))
    .map((entry) => ({ folder: `${area.root}/${entry.replace(/\/$/, '')}`, problem: 'is missing (§1)' }));
}

function entryBreach({ root }: Area, file: string): Breach[] {
  const [entry, ...below] = file.split('/');
  if (below.length > 0) {
    return FOLDERS.includes(entry) ? [] : [{ folder: `${root}/${entry}`, problem: 'is no folder that §1 names' }];
  }
  return FILES.includes(entry) ? [] : [{ folder: root, problem: `holds '${entry}', which §1 does not name` }];
}

function innerPackageBreach({ root }: Area, file: string): Breach[] {
  const [folder] = /^src\/packages(?=\/)|^src\/.*(?=\/package\.json$)/.exec(file) ?? [];
  return folder === undefined ? [] : [{ folder: `${root}/${folder}`, problem: 'is a package inside a package (§5)' }];
}

function supportBreaches({ root }: Area, file: string): Breach[] {
  const folders = file.split('/').slice(0, -1);
  if (!GOVERNED_FOLDERS.includes(folders[0]) || CASE_FOLDER_RE.test(file)) return [];
  return folders.flatMap((folder, index) =>
    folder === 'testing' || folder === 'fixtures'
      ? [
          {
            folder: [root, ...folders.slice(0, index + 1)].join('/'),
            problem: 'is a folder for test data or test support (§2, §6)',
          },
        ]
      : [],
  );
}

function entryPointBreach({ root, isPackage }: Area, file: string): Breach[] {
  const [, name] = /^src\/([^/]+)$/.exec(file) ?? [];
  if (!isPackage || name === undefined || ENTRY_POINT_RE.test(name)) return [];
  return [{ folder: `${root}/src`, problem: `holds '${name}', which is no entry point (§3)` }];
}

function suiteBreach({ root }: Area, file: string): Breach[] {
  const [suite, ...below] = file.split('/');
  const misplaced = /\.ts$/.test(file) && !/\.test\.ts$/.test(file);
  if (suite !== 'acceptance' || !misplaced || SUITE_FOLDERS.includes(below[0])) return [];
  const folder = [root, suite, ...below.slice(0, -1)].join('/');
  return [{ folder, problem: `holds '${below.at(-1)}', but test support belongs in acceptance/support/ (§6)` }];
}

function breachesIn(area: Area): Breach[] {
  const inFiles = area.files.flatMap((file) => [
    ...entryBreach(area, file),
    ...innerPackageBreach(area, file),
    ...supportBreaches(area, file),
    ...entryPointBreach(area, file),
    ...suiteBreach(area, file),
  ]);
  return [...missingEntries(area), ...inFiles];
}

export function problemsOf(
  paths: readonly string[],
  openFolders: Readonly<Record<Story, readonly string[]>>,
): { message: string; file: string }[] {
  const problems = new Map(
    areasOf(paths)
      .flatMap(breachesIn)
      .map(({ folder, problem }) => [folder, problem]),
  );
  const entries = Object.entries(openFolders).flatMap(([story, folders]) =>
    folders.map((folder) => ({ story, folder })),
  );
  const open = new Set(entries.map(({ folder }) => folder));
  return [
    ...[...problems]
      .filter(([folder]) => !open.has(folder))
      .map(([folder, problem]) => ({ message: `'${folder}' ${problem} ${SUFFIX}`, file: folder })),
    ...entries
      .filter(({ folder }) => !problems.has(folder))
      .map(({ story, folder }) => ({
        message: `'${folder}' no longer breaks the structure. Delete its entry below '${story}' ${SUFFIX}`,
        file: RULES_FILE,
      })),
  ];
}

export default {
  rules: {
    'package-structure': {
      description:
        'Every folder in packages/ and tooling/ has the structure of ARCH-017, except the folders that this file lists with the Story that removes them.',
      severity: 'error',
      async check(ctx) {
        const paths = [...(await ctx.glob('packages/**')), ...(await ctx.glob('tooling/**'))];
        for (const problem of problemsOf(paths, OPEN_FOLDERS)) ctx.report.violation(problem);
      },
    },
  },
} satisfies RuleSet;
