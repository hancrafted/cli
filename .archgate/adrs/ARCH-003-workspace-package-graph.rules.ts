/// <reference path="../rules.d.ts" />

// decision: ARCH-003 §2
const DEP_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

// spec: docs/reports/architecture-sketch.md#1-package-graph
const SKETCH_EDGES: Readonly<Record<string, readonly string[]>> = {
  kernel: [],
  host: ['kernel'],
  config: ['kernel'],
  slots: ['kernel'],
  markdown: ['kernel'],
  adr: ['kernel'],
  verify: ['kernel'],
  evals: ['kernel'],
  init: ['kernel', 'adr', 'verify'],
  cli: ['kernel', 'host', 'config', 'slots', 'markdown', 'adr', 'init', 'verify', 'evals'],
};

const CONFIG_FILE = 'hancrafted.config.yaml';
const SUFFIX = '(ARCH-003 [workspace-edges])';

const TEST_ZONE = ':test';
const TEST_EDGE = 'host';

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

async function readZones(ctx: RuleContext): Promise<Json | undefined> {
  const config: unknown = await ctx.readYAML(CONFIG_FILE).then(
    ({ content }) => content,
    () => undefined,
  );
  const project = isJsonObject(config) ? config.project : undefined;
  const zones = isJsonObject(project) ? project.zones : undefined;
  if (isJsonObject(zones)) return zones;
  ctx.report.violation({
    message: `'${CONFIG_FILE}' is missing or holds no zones under project.zones. ${SUFFIX}`,
    file: CONFIG_FILE,
  });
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

function mayImportOf(value: unknown): unknown[] {
  return isJsonObject(value) && Array.isArray(value.mayImport) ? value.mayImport : [];
}

function collectEdges(zones: Json, testZones: boolean): Map<string, Set<string>> {
  const edges = new Map<string, Set<string>>();
  for (const [zone, value] of Object.entries(zones)) {
    const owner = packageOf(zone);
    const targets = edges.get(owner) ?? new Set<string>();
    if (zone.endsWith(TEST_ZONE) === testZones) for (const target of mayImportOf(value)) targets.add(packageOf(target));
    targets.delete(owner);
    edges.set(owner, targets);
  }
  return edges;
}

function forbiddenTargets(owner: string, graph: Graph): string[] {
  const sketch = SKETCH_EDGES[owner];
  if (sketch === undefined) return [];
  const own = [...(graph.edges.get(owner) ?? [])].filter((target) => !sketch.includes(target));
  const tests = [...(graph.testEdges.get(owner) ?? [])].filter(
    (target) => target !== TEST_EDGE && !sketch.includes(target),
  );
  return [...own, ...tests];
}

function reportZonesBeyondSketch(ctx: RuleContext, graph: Graph): void {
  const owners = new Set([...graph.edges.keys(), ...graph.testEdges.keys()]);
  for (const owner of owners) {
    for (const target of forbiddenTargets(owner, graph)) {
      ctx.report.violation({
        message: `project.zones lets '${owner}' reach '${target}', an edge the ARCH-003 edge list forbids. ${SUFFIX}`,
        file: CONFIG_FILE,
      });
    }
  }
}

function internalDependencies(pkg: Json, keyByName: Map<string, string>): { field: string; name: string }[] {
  return DEP_FIELDS.flatMap((field) =>
    Object.keys(isJsonObject(pkg[field]) ? pkg[field] : {}).map((name) => ({ field, name })),
  ).filter(({ name }) => keyByName.has(name));
}

function memberProblem(key: string, edges: Map<string, Set<string>>): string | undefined {
  if (SKETCH_EDGES[key] === undefined) {
    return `Workspace '${key}' is not in the ARCH-003 edge list. Add it to ARCH-003 and this rule first ${SUFFIX}.`;
  }
  if (!edges.has(key)) {
    return `Workspace '${key}' has no zone in project.zones of hancrafted.config.yaml. Add one with its mayImport list ${SUFFIX}.`;
  }
  return undefined;
}

function testHostAllowed(key: string, dependency: Dependency, graph: Graph): boolean {
  const testsAgainstHost = graph.testEdges.get(key)?.has(TEST_EDGE) ?? false;
  return dependency.field === 'devDependencies' && dependency.target === TEST_EDGE && testsAgainstHost;
}

function listedEdge(key: string, target: string, graph: Graph): boolean {
  return (graph.edges.get(key)?.has(target) ?? false) && (SKETCH_EDGES[key]?.includes(target) ?? false);
}

function edgeAllowed(key: string, dependency: Dependency, graph: Graph): boolean {
  const { target } = dependency;
  return target === key || testHostAllowed(key, dependency, graph) || listedEdge(key, target, graph);
}

function reportMember(ctx: RuleContext, member: Workspace, graph: Graph): void {
  const { key, manifest, pkg } = member;
  const problem = memberProblem(key, graph.edges);
  if (problem !== undefined) {
    ctx.report.violation({ message: problem, file: manifest });
    return;
  }
  for (const { field, name } of internalDependencies(pkg, graph.keyByName)) {
    const target = graph.keyByName.get(name) ?? name;
    if (edgeAllowed(key, { field, target }, graph)) continue;
    ctx.report.violation({
      message: `'${key}' depends on '${name}', an edge ARCH-003 or its zones do not allow. Drop the dependency or change the graph in ARCH-003 first ${SUFFIX}.`,
      file: manifest,
    });
  }
}

interface Dependency {
  field: string;
  target: string;
}

interface Graph {
  edges: Map<string, Set<string>>;
  testEdges: Map<string, Set<string>>;
  keyByName: Map<string, string>;
}

export default {
  rules: {
    'workspace-edges': {
      description:
        'Every workspace package listed in the root package.json is in the ARCH-003 edge list and has a zone in project.zones of hancrafted.config.yaml, the zones allow no edge the list forbids, and each workspace package a manifest depends on is an edge both allow.',
      severity: 'error',
      async check(ctx) {
        const root = await readJsonObject(ctx, 'package.json');
        const zones = await readZones(ctx);
        if (root === undefined || zones === undefined) return;
        const members = await workspaces(ctx, root);
        const edges = collectEdges(zones, false);
        const keyByName = new Map(members.map((member) => [String(member.pkg.name), member.key]));
        const graph = { edges, testEdges: collectEdges(zones, true), keyByName };
        reportZonesBeyondSketch(ctx, graph);
        for (const member of members) reportMember(ctx, member, graph);
      },
    },
  },
} satisfies RuleSet;
