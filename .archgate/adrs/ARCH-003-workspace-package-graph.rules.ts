/// <reference path="../rules.d.ts" />

// decision: ARCH-003 §2
const DEP_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

// spec: docs/architecture/sketch.md#1-package-graph
const SKETCH_EDGES: Readonly<Record<string, readonly string[]>> = {
  kernel: [],
  host: ['kernel'],
  slots: ['kernel'],
  markdown: ['kernel'],
  adr: ['kernel'],
  verify: ['kernel'],
  eval: ['kernel'],
  init: ['kernel', 'adr', 'verify'],
  cli: ['kernel', 'host', 'slots', 'markdown', 'adr', 'init', 'verify', 'eval'],
};

const SUFFIX = '(ARCH-003 [workspace-edges])';

type Json = Record<string, unknown>;

interface Workspace {
  key: string;
  manifest: string;
  pkg: Json;
}

function isJsonObject(raw: unknown): raw is Json {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

async function readJsonObject(ctx: RuleContext, path: string): Promise<Json | undefined> {
  const raw: unknown = await ctx.readJSON(path).catch(() => undefined);
  if (isJsonObject(raw)) return raw;
  ctx.report.violation({ message: `'${path}' is missing or is not a JSON object. ${SUFFIX}`, file: path });
  return undefined;
}

async function workspaceFolders(ctx: RuleContext, root: Json): Promise<string[]> {
  const listed = Array.isArray(root.workspaces) ? root.workspaces : [];
  const entries = listed.filter((entry): entry is string => typeof entry === 'string');
  const folders = await Promise.all(
    entries.map(async (entry) => {
      if (!entry.includes('*')) return [entry];
      const manifests = await ctx.glob(`${entry}/package.json`);
      return manifests.map((manifest) => manifest.slice(0, -'/package.json'.length));
    }),
  );
  return [...new Set(folders.flat())].sort();
}

async function workspaces(ctx: RuleContext, root: Json): Promise<Workspace[]> {
  const folders = await workspaceFolders(ctx, root);
  const members = await Promise.all(
    folders.map(async (folder) => {
      const manifest = `${folder}/package.json`;
      const pkg = await readJsonObject(ctx, manifest);
      return pkg === undefined ? [] : [{ key: folder.split('/').at(-1) ?? folder, manifest, pkg }];
    }),
  );
  return members.flat();
}

function packageOf(zone: unknown): string {
  return String(zone).split(':')[0];
}

function zoneEdges(zoneGlobs: unknown): Map<string, Set<string>> {
  const edges = new Map<string, Set<string>>();
  for (const [zone, value] of Object.entries(isJsonObject(zoneGlobs) ? zoneGlobs : {})) {
    const owner = packageOf(zone);
    const allow = isJsonObject(value) && Array.isArray(value.allow) ? value.allow : [];
    const targets = edges.get(owner) ?? new Set<string>();
    for (const target of allow) targets.add(packageOf(target));
    targets.delete(owner);
    edges.set(owner, targets);
  }
  return edges;
}

function reportZonesBeyondSketch(ctx: RuleContext, edges: Map<string, Set<string>>): void {
  for (const [owner, targets] of edges) {
    const sketch = SKETCH_EDGES[owner];
    const extra = sketch === undefined ? [] : [...targets].filter((target) => !sketch.includes(target));
    for (const target of extra) {
      ctx.report.violation({
        message: `zoneGlobs lets '${owner}' reach '${target}', an edge the ARCH-003 edge list forbids. ${SUFFIX}`,
        file: 'harness.config.json',
      });
    }
  }
}

function internalDependencies(pkg: Json, keyByName: Map<string, string>): string[] {
  return DEP_FIELDS.flatMap((field) => Object.keys(isJsonObject(pkg[field]) ? pkg[field] : {})).filter((name) =>
    keyByName.has(name),
  );
}

function memberProblem(key: string, edges: Map<string, Set<string>>): string | undefined {
  if (SKETCH_EDGES[key] === undefined) {
    return `Workspace '${key}' is not in the ARCH-003 edge list. Add it to ARCH-003 and this rule first ${SUFFIX}.`;
  }
  if (!edges.has(key)) {
    return `Workspace '${key}' has no zone in harness.config.json zoneGlobs. Add one with its allow list ${SUFFIX}.`;
  }
  return undefined;
}

function edgeAllowed(key: string, target: string, graph: Graph): boolean {
  if (target === key) return true;
  return (graph.edges.get(key)?.has(target) ?? false) && (SKETCH_EDGES[key]?.includes(target) ?? false);
}

function reportMember(ctx: RuleContext, member: Workspace, graph: Graph): void {
  const { key, manifest, pkg } = member;
  const problem = memberProblem(key, graph.edges);
  if (problem !== undefined) {
    ctx.report.violation({ message: problem, file: manifest });
    return;
  }
  for (const name of internalDependencies(pkg, graph.keyByName)) {
    const target = graph.keyByName.get(name) ?? name;
    if (edgeAllowed(key, target, graph)) continue;
    ctx.report.violation({
      message: `'${key}' depends on '${name}', an edge ARCH-003 or its zones do not allow. Drop the dependency or change the graph in ARCH-003 first ${SUFFIX}.`,
      file: manifest,
    });
  }
}

interface Graph {
  edges: Map<string, Set<string>>;
  keyByName: Map<string, string>;
}

export default {
  rules: {
    'workspace-edges': {
      description:
        'Every workspace package listed in the root package.json is in the ARCH-003 edge list and has a zone in harness.config.json zoneGlobs, zoneGlobs allows no edge the list forbids, and each workspace package a manifest depends on is an edge both allow.',
      severity: 'error',
      async check(ctx) {
        const root = await readJsonObject(ctx, 'package.json');
        const config = await readJsonObject(ctx, 'harness.config.json');
        if (root === undefined || config === undefined) return;
        const members = await workspaces(ctx, root);
        const edges = zoneEdges(config.zoneGlobs);
        reportZonesBeyondSketch(ctx, edges);
        const keyByName = new Map(members.map((member) => [String(member.pkg.name), member.key]));
        for (const member of members) reportMember(ctx, member, { edges, keyByName });
      },
    },
  },
} satisfies RuleSet;
