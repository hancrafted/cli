/// <reference path="../rules.d.ts" />

const PROJECT_CONFIG = 'hancrafted.config.yaml';
const FOLDERS_KEY = 'project.documentFolders';
const ROOT_DOCS = ['docs/'];
const MARKDOWN_CONFIG = 'markdown-harness.config.yaml';
const INDEX = 'index.md';

type YamlMapping = Record<string, YamlValue>;

function mappingOf(value: YamlValue | undefined): YamlMapping {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};
}

function listOf(value: YamlValue | undefined): YamlValue[] {
  return Array.isArray(value) ? value : [];
}

async function documentFolders(ctx: RuleContext): Promise<string[]> {
  if ((await ctx.glob(PROJECT_CONFIG)).length === 0) return ROOT_DOCS;
  const config = mappingOf((await ctx.readYAML(PROJECT_CONFIG)).content);
  const value = mappingOf(config.project).documentFolders ?? ROOT_DOCS;
  const isFolder = (item: YamlValue): item is string => typeof item === 'string' && item.endsWith('/');
  if (Array.isArray(value) && value.every(isFolder)) return value;
  throw new Error(`${PROJECT_CONFIG}: "${FOLDERS_KEY}" must be a list of folders, each with a trailing slash`);
}

const escaped = (text: string): string => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

const rootsPattern = (folders: readonly string[]): string =>
  `^((?:${folders.map((folder) => folder.split('*').map(escaped).join('[^/]*')).join('|')}))`;

const kindFolderPattern = (folders: readonly string[]): RegExp =>
  new RegExp(`${rootsPattern(folders)}(?:product|decision-records|reports)/`);

const DOCS_FOLDER = /(?:^|\/)(?:docs|product|decision-records|reports)\//;

function uncoveredFolders(named: readonly string[], folders: readonly string[]): string[] {
  const covered = new RegExp(rootsPattern(folders));
  return [...new Set(named)].filter((folder) => DOCS_FOLDER.test(folder) && !covered.test(folder));
}

interface KindFolder {
  readonly names: string[];
  readonly root: string;
}

async function kindFolders(ctx: RuleContext): Promise<Map<string, KindFolder>> {
  const roots = await documentFolders(ctx);
  const pattern = kindFolderPattern(roots);
  const found = (await Promise.all(roots.map((root) => ctx.glob(`${root}**/*.md`)))).flat();
  const folders = new Map<string, KindFolder>();
  for (const file of [...new Set(found)].sort()) {
    const root = pattern.exec(file)?.[1];
    if (root === undefined) continue;
    const cut = file.lastIndexOf('/') + 1;
    const folder = file.slice(0, cut);
    const names = [...(folders.get(folder)?.names ?? []), file.slice(cut)];
    folders.set(folder, { names, root });
  }
  return folders;
}

const firstDocument = (names: readonly string[]): string | undefined => names.find((name) => name !== INDEX);

function pathDownTo(folder: string, root: string): string[] {
  const steps = folder.slice(root.length).split('/').slice(0, -1);
  return [root, ...steps.map((_, index) => `${root}${steps.slice(0, index + 1).join('/')}/`)];
}

interface Configured {
  readonly documents: ReadonlySet<YamlValue>;
  readonly indexes: ReadonlySet<YamlValue>;
  readonly indexed: ReadonlySet<string>;
}

async function configuredFolders(ctx: RuleContext): Promise<Configured> {
  if ((await ctx.glob(MARKDOWN_CONFIG)).length === 0)
    return { documents: new Set(), indexes: new Set(), indexed: new Set() };
  const config = mappingOf((await ctx.readYAML(MARKDOWN_CONFIG)).content);
  const rules = listOf(mappingOf(config.frontmatter).rules).map(mappingOf);
  const reaches = (rule: YamlMapping): boolean =>
    rule.fileNames === undefined || listOf(rule.fileNames).includes(INDEX);
  const foldersOf = (some: readonly YamlMapping[]): Set<YamlValue> =>
    new Set(some.flatMap((rule) => listOf(rule.folders)));
  return {
    documents: foldersOf(rules.filter((rule) => rule.fileNames === undefined)),
    indexes: foldersOf(rules.filter(reaches)),
    indexed: new Set(Object.keys(mappingOf(mappingOf(config.indexes).directories))),
  };
}

export default {
  rules: {
    'doc-folder-first-document': {
      description:
        'A product/, decision-records/ or reports/ folder of a docs/ folder holds at least one document beside its index.md, in itself or below it.',
      severity: 'error',
      async check(ctx) {
        const folders = await kindFolders(ctx);
        for (const folder of folders.keys()) {
          const below = [...folders].filter(([other]) => other.startsWith(folder));
          if (below.some(([, { names }]) => firstDocument(names) !== undefined)) continue;
          ctx.report.violation({
            message: `${folder} holds an index and no document. Add its first document or delete the folder (HDOC-001 [doc-folder-first-document]).`,
            file: `${folder}${INDEX}`,
          });
        }
      },
    },
    'doc-folder-configured': {
      description:
        'Once the root markdown config names a docs/ folder or anything below it, it names every folder there that holds a document of a kind in a frontmatter rule for documents, and names it and every folder above it, up to docs/, under indexes: and in a rule that reaches index.md. project.documentFolders covers every docs folder that the config names.',
      severity: 'error',
      async check(ctx) {
        const { documents, indexes, indexed } = await configuredFolders(ctx);
        const named = [...indexes, ...documents, ...indexed].map(String);
        for (const folder of uncoveredFolders(named, await documentFolders(ctx))) {
          ctx.report.violation({
            message: `${folder} is named here, but no entry of "${FOLDERS_KEY}" in ${PROJECT_CONFIG} covers it, so its documents are not checked (HDOC-001 [doc-folder-configured]).`,
            file: MARKDOWN_CONFIG,
          });
        }
        for (const [folder, { names, root }] of await kindFolders(ctx)) {
          const document = firstDocument(names);
          const steps = pathDownTo(folder, root);
          const adopted = named.some((token) => token.startsWith(steps[0] ?? ''));
          if (document === undefined || !adopted) continue;
          const missing = [
            ...(documents.has(folder) ? [] : [`${folder} in the folders: of a frontmatter: rule`]),
            ...steps.filter((step) => !indexed.has(step)).map((step) => `${step} under indexes:`),
            ...steps.filter((step) => !indexes.has(step)).map((step) => `${step} in a frontmatter: rule for ${INDEX}`),
          ];
          if (missing.length === 0) continue;
          ctx.report.violation({
            message: `${folder}${document} is not checked or not found from the index: ${MARKDOWN_CONFIG} does not name ${missing.join(', ')} (HDOC-001 [doc-folder-configured]).`,
            file: `${folder}${document}`,
          });
        }
      },
    },
  },
} satisfies RuleSet;
