/// <reference path="../rules.d.ts" />

// decision: ARCH-003 §2
const DEP_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

type Json = Record<string, unknown>;

interface Workspace {
  key: string;
  manifest: string;
  pkg: Json;
}

async function readJsonOrEmpty(ctx: RuleContext, path: string): Promise<Json> {
  try {
    const raw = await ctx.readJSON(path);
    return typeof raw === 'object' && raw !== null ? (raw as Json) : {};
  } catch {
    return {};
  }
}

async function workspaces(ctx: RuleContext): Promise<Workspace[]> {
  const listed = (await readJsonOrEmpty(ctx, 'package.json')).workspaces;
  const paths = Array.isArray(listed) ? listed.filter((path) => typeof path === 'string') : [];
  return Promise.all(
    paths.map(async (path) => ({
      key: path.split('/').at(-1) ?? path,
      manifest: `${path}/package.json`,
      pkg: await readJsonOrEmpty(ctx, `${path}/package.json`),
    })),
  );
}

async function allowedEdges(ctx: RuleContext): Promise<Map<string, Set<string>>> {
  const zones = (await readJsonOrEmpty(ctx, 'harness.config.json')).zoneGlobs;
  const edges = new Map<string, Set<string>>();
  for (const [zone, value] of Object.entries(typeof zones === 'object' && zones !== null ? zones : {})) {
    const owner = zone.split(':')[0];
    const allow = (value as { allow?: unknown }).allow;
    const targets = edges.get(owner) ?? new Set<string>();
    for (const target of Array.isArray(allow) ? allow : []) targets.add(String(target).split(':')[0]);
    targets.delete(owner);
    edges.set(owner, targets);
  }
  return edges;
}

function internalDependencies(pkg: Json, keyByName: Map<string, string>): string[] {
  return DEP_FIELDS.flatMap((field) => Object.keys((pkg[field] as Json | undefined) ?? {})).filter((name) =>
    keyByName.has(name),
  );
}

export default {
  rules: {
    'workspace-edges': {
      description:
        'Every workspace package listed in the root package.json has a zone in harness.config.json zoneGlobs, and each workspace package it depends on is a package its zones allow.',
      severity: 'error',
      async check(ctx) {
        const members = await workspaces(ctx);
        const edges = await allowedEdges(ctx);
        const keyByName = new Map(members.map((member) => [String(member.pkg.name), member.key]));
        for (const { key, manifest, pkg } of members) {
          const allowed = edges.get(key);
          if (allowed === undefined) {
            ctx.report.violation({
              message: `Workspace '${key}' has no zone in harness.config.json zoneGlobs. Add one with its allow list (ARCH-003 [workspace-edges]).`,
              file: manifest,
            });
            continue;
          }
          for (const name of internalDependencies(pkg, keyByName)) {
            const target = keyByName.get(name) ?? name;
            if (target === key || allowed.has(target)) continue;
            ctx.report.violation({
              message: `'${key}' depends on '${name}', an edge its zones do not allow. Drop the dependency or change the graph in ARCH-003 first (ARCH-003 [workspace-edges]).`,
              file: manifest,
            });
          }
        }
      },
    },
  },
} satisfies RuleSet;
