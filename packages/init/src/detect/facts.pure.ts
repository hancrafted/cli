import type {
  DepMap,
  Finding,
  GitSetting,
  HarnessSigns,
  HooksTarget,
  Host,
  HuskyFolders,
  PackageManager,
  RootHuskyDeclaration,
  TsupFacts,
  ZoneGlobs,
} from './facts.types.ts';

const GIT_DEFAULT_COMMENT = '#';

export const effectiveComment = (settingsInReadOrder: readonly GitSetting[]): string =>
  settingsInReadOrder.at(-1)?.value ?? GIT_DEFAULT_COMMENT;

export function hooksTargetOf(realPath: string, husky: HuskyFolders): HooksTarget {
  if (realPath === husky.ownHooks) return { kind: 'husky' };
  if (realPath === husky.husky8Hooks) return { kind: 'husky8' };
  if (realPath === husky.rootHooks) return { kind: 'rootHusky', hooks: husky.rootHooks, folder: husky.folder };
  if (realPath === husky.rootHusky8Hooks)
    return { kind: 'rootHusky', hooks: husky.rootHusky8Hooks, folder: husky.folder };
  return { kind: 'other' };
}

const HUSKY_RUN = /(?:^|[\s;&|(])husky(?:\s+install)?(?=$|[\s;&|)])(?:\s+([^\s;&|)]+))?/;

const DEFAULT_HUSKY_FOLDER = '.husky';

function huskyRunTarget(script: string): string | undefined {
  const run = HUSKY_RUN.exec(script);
  if (run === null) return undefined;
  const target = (run[1] ?? DEFAULT_HUSKY_FOLDER).replace(/^(["'])(.*)\1$/, '$2');
  return target.replace(/^\.\//, '').replace(/\/+$/, '');
}

function huskyPrepare(scripts: unknown): { prepare: string; target: string } | undefined {
  const prepare = scripts && typeof scripts === 'object' ? (scripts as Record<string, unknown>).prepare : undefined;
  if (typeof prepare !== 'string') return undefined;
  const target = huskyRunTarget(prepare);
  return target === undefined ? undefined : { prepare, target };
}

export function rootHuskyDeclarationOf(
  huskyFolder: string | undefined,
  scripts: unknown,
  folder: string,
): RootHuskyDeclaration | undefined {
  const run = huskyPrepare(scripts);
  if (run?.target === `${folder}/${DEFAULT_HUSKY_FOLDER}`) return undefined;
  if (huskyFolder === undefined && run === undefined) return undefined;
  return { huskyFolder, prepare: run?.prepare };
}

const UNSUPPORTED_LOCKFILES: [string, PackageManager][] = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lock', 'bun'],
  ['bun.lockb', 'bun'],
];

const API_DEPENDENT = [
  'ts-jest',
  'typedoc',
  'vue-tsc',
  '@angular/core',
  '@angular/cli',
  'next',
  'ts-node',
  'ts-loader',
  'ts-morph',
  '@rollup/plugin-typescript',
  'rollup-plugin-dts',
  'svelte-check',
  'astro',
  'fork-ts-checker-webpack-plugin',
];

const ESLINT_CONFIG = /^(eslint\.config\.[cm]?[jt]s|\.eslintrc(\..+)?)$/;

const KNOWN_HOSTS: Record<string, Host> = {
  'github.com': 'github',
  'gitlab.com': 'gitlab',
  'bitbucket.org': 'bitbucket',
};

export function hostnameOf(url: string | undefined): string | undefined {
  return url ? /^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?([^/:]+)/i.exec(url)?.[1]?.toLowerCase() : undefined;
}

export function hostOf(url: string | undefined): Host {
  if (!url) return 'none';
  return KNOWN_HOSTS[hostnameOf(url) ?? ''] ?? 'other';
}

export function packageManagerOf(files: readonly string[]): PackageManager {
  const found = UNSUPPORTED_LOCKFILES.find(([file]) => files.includes(file));
  return found ? found[1] : 'npm';
}

export function parseJsonObject(text: string | undefined): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(text ?? '');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function asDepMap(value: unknown): DepMap {
  return value && typeof value === 'object' ? (value as DepMap) : {};
}

export function declaredDeps(pkg: Record<string, unknown>): DepMap {
  return { ...asDepMap(pkg.dependencies), ...asDepMap(pkg.devDependencies) };
}

const NEWEST = Number.MAX_SAFE_INTEGER;

export function typescriptMajorOf(installed: unknown, deps: DepMap): number | undefined {
  const spec = typeof installed === 'string' ? installed : deps.typescript;
  if (spec === undefined) return undefined;
  const major = /\d+/.exec(spec)?.[0];
  return major === undefined ? NEWEST : Number(major);
}

const DTS_ENABLED = /(?<![\w$])dts\s*:\s*(?!false\b)\S/;

function emitsDeclarations(configSource: string): boolean {
  const withoutComments = configSource.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  return DTS_ENABLED.test(withoutComments);
}

export const isTsupConfig = (name: string): boolean => /^tsup\.config\.[cm]?[jt]s$/.test(name);

function tsupBuildsTypes(deps: DepMap, { configSources, scripts }: TsupFacts): boolean {
  if (!('tsup' in deps)) return false;
  return configSources.some(emitsDeclarations) || /--dts\b/.test(JSON.stringify(scripts ?? {}));
}

export function apiDependentTools(deps: DepMap, tsup: TsupFacts): string[] {
  const found = API_DEPENDENT.filter((tool) => tool in deps);
  if (tsupBuildsTypes(deps, tsup)) found.push('tsup (dts)');
  return found.sort();
}

export function zoneGlobsOf(config: Record<string, unknown>): ZoneGlobs | undefined {
  const value = config.zoneGlobs;
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as ZoneGlobs) : undefined;
}

export function existingHarness(signs: HarnessSigns): Finding[] {
  const found: Finding[] = [];
  if (signs.hasArchgateFolder) found.push({ where: '.archgate/', what: 'archgate harness' });
  for (const name of signs.files.filter((file) => ESLINT_CONFIG.test(file))) {
    found.push({ where: name, what: 'ESLint config' });
  }
  if ('typescript-eslint' in signs.deps || signs.hasInstalledTypescriptEslint) {
    found.push({ where: 'typescript-eslint', what: 'installed package' });
  }
  return found;
}
