/// <reference path="../rules.d.ts" />

// decision: HDEP-002 §1
// decision: HDEP-002 §2
const ADR_ID = 'HDEP-002';
const PACKAGE_JSON = 'package.json';
const PNPM_WORKSPACE = 'pnpm-workspace.yaml';
const YARNRC = '.yarnrc.yml';
const NPMRC = '.npmrc';
const DEP_FIELDS = ['dependencies', 'devDependencies'] as const;
const SEMVER_CORE = String.raw`\d+\.\d+\.\d+(?:-[0-9A-Za-z-.]+)?(?:\+[0-9A-Za-z-.]+)?`;
const ALLOWED_RANGE_RE = new RegExp(`^~?${SEMVER_CORE}$`);
const CATALOG_SPEC_RE = /^catalog:/;
const WORKSPACE_SPEC_RE = /^(?:\*|workspace:[*~^])$/;
const SAVE_PREFIX_RE = /^\s*save-prefix\s*=\s*~\s*$/m;
const NPMRC_MANAGERS = ['npm', 'pnpm'];
const FOREIGN_MARKERS = '{yarn.lock,.yarnrc.yml,bun.lock,bun.lockb}';
const OWN_MARKERS = '{package-lock.json,pnpm-lock.yaml}';

type Manifest = Record<string, unknown>;
type ManifestEntry = readonly [string, Manifest | null];

const isMap = (value: unknown): value is Manifest =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function withoutDotSlash(path: string): string {
  return path.replace(/^(?:\.\/)+/, '');
}

async function isExempt(ctx: RuleContext, file: string): Promise<boolean> {
  try {
    const raw = (await ctx.readJSON('harness.config.json')) as { adrExemptions?: Record<string, unknown> };
    const globs = raw?.adrExemptions?.[ADR_ID];
    if (!Array.isArray(globs)) return false;
    if (globs.includes(file)) return true;
    const matched = await Promise.all(globs.map((glob) => ctx.glob(withoutDotSlash(String(glob)))));
    return matched.flat().includes(file);
  } catch {
    return false;
  }
}

async function readOrNull(ctx: RuleContext, path: string): Promise<string | null> {
  try {
    return await ctx.readFile(path);
  } catch {
    return null;
  }
}

function isAllowedSpec(name: string, value: unknown, workspaceNames: ReadonlySet<string>): boolean {
  const spec = String(value);
  if (ALLOWED_RANGE_RE.test(spec) || CATALOG_SPEC_RE.test(spec)) return true;
  return WORKSPACE_SPEC_RE.test(spec) && workspaceNames.has(name);
}

function fieldProblems(field: string, deps: unknown, workspaceNames: ReadonlySet<string>): string[] {
  if (deps === undefined) return [];
  if (!isMap(deps)) return [`'${field}' must be an object mapping package name to range`];
  return Object.entries(deps)
    .filter(([name, value]) => !isAllowedSpec(name, value, workspaceNames))
    .map(([name, value]) => `${field}.${name} uses '${String(value)}' — only '~x.y.z' or an exact 'x.y.z' is allowed`);
}

function rangeViolations(pkg: Manifest, workspaceNames: ReadonlySet<string>): string[] {
  return DEP_FIELDS.flatMap((field) => fieldProblems(field, pkg[field], workspaceNames));
}

function entriesOf(label: string, deps: unknown): [string, unknown][] {
  return isMap(deps) ? Object.entries(deps).map(([name, spec]) => [`${label}.${name}`, spec]) : [];
}

function catalogEntries(source: Manifest): [string, unknown][] {
  const named = isMap(source.catalogs)
    ? Object.entries(source.catalogs).flatMap(([group, deps]) => entriesOf(`catalogs.${group}`, deps))
    : [];
  return [...entriesOf('catalog', source.catalog), ...named];
}

function catalogProblems(source: Manifest): string[] {
  const inner = isMap(source.workspaces) ? catalogEntries(source.workspaces) : [];
  return [...catalogEntries(source), ...inner]
    .filter(([, spec]) => !ALLOWED_RANGE_RE.test(String(spec)))
    .map(([label, spec]) => `${label} uses '${String(spec)}' — only '~x.y.z' or an exact 'x.y.z' is allowed`);
}

const stringItems = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

function workspacePatterns(root: Manifest | null, pnpm: Manifest | null | undefined): string[] {
  const field = root?.workspaces;
  const declared = isMap(field) ? field.packages : field;
  return [...stringItems(declared), ...stringItems(pnpm?.packages)];
}

async function globQuietly(ctx: RuleContext, pattern: string): Promise<string[]> {
  try {
    return await ctx.glob(pattern);
  } catch {
    return [];
  }
}

async function workspaceManifests(ctx: RuleContext, patterns: string[]): Promise<string[]> {
  const manifest = (folder: string) => `${folder.replace(/^\.\//, '').replace(/\/+$/, '')}/${PACKAGE_JSON}`;
  const included = patterns.filter((pattern) => !pattern.startsWith('!')).map(manifest);
  const excluded = patterns.filter((pattern) => pattern.startsWith('!')).map((pattern) => manifest(pattern.slice(1)));
  const found = new Set((await Promise.all(included.map((glob) => globQuietly(ctx, glob)))).flat());
  const dropped = new Set((await Promise.all(excluded.map((glob) => globQuietly(ctx, glob)))).flat());
  return [...found].filter((file) => file !== PACKAGE_JSON && !dropped.has(file)).sort();
}

function parseManifest(raw: string): Manifest | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isMap(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function readYamlFile(ctx: RuleContext, path: string): Promise<Manifest | null | undefined> {
  if ((await readOrNull(ctx, path)) === null) return undefined;
  try {
    const { content } = await ctx.readYAML(path);
    return isMap(content) ? content : null;
  } catch {
    return null;
  }
}

async function readManifests(
  ctx: RuleContext,
  root: Manifest | null,
  files: string[],
): Promise<Map<string, Manifest | null>> {
  const manifests = new Map<string, Manifest | null>([[PACKAGE_JSON, root]]);
  for (const file of files) manifests.set(file, parseManifest((await readOrNull(ctx, file)) ?? ''));
  return manifests;
}

function workspaceNamesOf(manifests: ReadonlyMap<string, Manifest | null>): Set<string> {
  const names = [...manifests].filter(([file]) => file !== PACKAGE_JSON).map(([, manifest]) => manifest?.name);
  return new Set(names.filter((name): name is string => typeof name === 'string'));
}

function manifestProblems(file: string, pkg: Manifest | null, names: ReadonlySet<string>): string[] {
  if (pkg === null) return [`${file} is not valid JSON, so its ranges cannot be checked`];
  return [...rangeViolations(pkg, names), ...(file === PACKAGE_JSON ? catalogProblems(pkg) : [])];
}

async function reportManifest(ctx: RuleContext, [file, pkg]: ManifestEntry, names: ReadonlySet<string>) {
  if (await isExempt(ctx, file)) return;
  for (const problem of manifestProblems(file, pkg, names)) {
    ctx.report.violation({ message: `${problem} (HDEP-002 [dependency-range-form]).`, file });
  }
}

async function reportYamlCatalog(ctx: RuleContext, path: string, parsed: Manifest | null | undefined): Promise<void> {
  if (parsed === undefined || (await isExempt(ctx, path))) return;
  const problems =
    parsed === null ? [`${path} is not valid YAML, so the ranges it holds cannot be checked`] : catalogProblems(parsed);
  for (const problem of problems) {
    ctx.report.violation({ message: `${problem} (HDEP-002 [dependency-range-form]).`, file: path });
  }
}

async function readsNpmrc(ctx: RuleContext): Promise<boolean> {
  const root = parseManifest((await readOrNull(ctx, PACKAGE_JSON)) ?? '');
  const declared = typeof root?.packageManager === 'string' ? root.packageManager.split('@')[0] : undefined;
  if (declared !== undefined) return NPMRC_MANAGERS.includes(declared);
  const foreign = (await globQuietly(ctx, FOREIGN_MARKERS)).length > 0;
  return !foreign || (await globQuietly(ctx, OWN_MARKERS)).length > 0;
}

export default {
  rules: {
    'dependency-range-form': {
      description:
        'Every dependencies and devDependencies entry in the root package.json and in each workspace manifest (the workspaces field and the packages list of pnpm-workspace.yaml) is a ~x.y.z tilde range or an exact x.y.z pin; carets, wildcards, dist-tags, comparison ranges, URLs and file:/link: specs fail. A dependency on a workspace package of the same repository may be * or workspace:*, workspace:~ or workspace:^, and a catalog: reference is allowed because the catalog entry it names, in pnpm-workspace.yaml, .yarnrc.yml or the root package.json, is held to the same form.',
      severity: 'error',
      async check(ctx) {
        const rootRaw = await readOrNull(ctx, PACKAGE_JSON);
        if (rootRaw === null) return;
        const root = parseManifest(rootRaw);
        const pnpm = await readYamlFile(ctx, PNPM_WORKSPACE);
        const files = await workspaceManifests(ctx, workspacePatterns(root, pnpm));
        const manifests = await readManifests(ctx, root, files);
        const names = workspaceNamesOf(manifests);
        for (const entry of manifests) await reportManifest(ctx, entry, names);
        await reportYamlCatalog(ctx, PNPM_WORKSPACE, pnpm);
        await reportYamlCatalog(ctx, YARNRC, await readYamlFile(ctx, YARNRC));
      },
    },
    'npmrc-save-prefix': {
      description:
        'The project .npmrc sets save-prefix=~, so a plain npm or pnpm install writes a tilde range. A repository that declares yarn or bun, through packageManager or a yarn.lock, .yarnrc.yml, bun.lock or bun.lockb, does not read .npmrc for it and is skipped.',
      severity: 'error',
      async check(ctx) {
        if (await isExempt(ctx, NPMRC)) return;
        if (!(await readsNpmrc(ctx))) return;
        const npmrc = await readOrNull(ctx, NPMRC);
        if (npmrc !== null && SAVE_PREFIX_RE.test(npmrc)) return;
        ctx.report.violation({
          message: `.npmrc has no 'save-prefix=~' line — add it, so npm install writes a tilde range (HDEP-002 [npmrc-save-prefix]).`,
          file: NPMRC,
        });
      },
    },
  },
} satisfies RuleSet;
