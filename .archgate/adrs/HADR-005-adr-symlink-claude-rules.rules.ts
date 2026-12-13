/// <reference path="../rules.d.ts" />

// decision: HADR-005 §1
const ADR_MD_GLOB = '.archgate/adrs/*.md';
const CLAUDE_RULES_GLOB = '.claude/rules/*.md';
const ADR_BASENAME_RE = /^([A-Z][A-Z0-9]*-\d{3})-.+\.md$/;
const CLAUDE_ADR_LINK_RE = /^[a-z][a-z0-9]*-\d{3}-.+\.md$/;

function basename(p: string): string {
  return p.split('/').pop() ?? p;
}

function adrFiles(files: string[]): string[] {
  return files.filter((f) => ADR_BASENAME_RE.test(basename(f)));
}

function extractFrontmatter(content: string): string | null {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return m ? m[1] : null;
}

function getFrontmatterValue(fm: string, key: string): string | null {
  const re = new RegExp(`^${key}[ \\t]*:[ \\t]*(.*)$`, 'm');
  const m = fm.match(re);
  if (!m) return null;
  return m[1]
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

// decision: HADR-002 §3
function hasNonEmptyPaths(fm: string): boolean {
  const val = getFrontmatterValue(fm, 'paths');
  return val !== null && val !== '' && !/^\[\s*\]$/.test(val);
}

function isAdrNamedRuleLink(entry: string): boolean {
  return CLAUDE_ADR_LINK_RE.test(basename(entry));
}

function symlinkPathFor(file: string): string {
  return `.claude/rules/${basename(file).toLowerCase()}`;
}

function linkProblem(file: string, scoped: boolean, entries: ReadonlySet<string>): string | null {
  const link = symlinkPathFor(file);
  if (scoped && !entries.has(link)) {
    return `ADR declares paths: but has no runtime symlink — create '${link}' as a symlink to the ADR`;
  }
  if (!scoped && entries.has(link)) {
    return `ADR has empty/absent paths: but a runtime entry exists at '${link}' — remove it, or write paths: as an inline flow list if the ADR was meant to be scoped`;
  }
  return null;
}

const orphanEntries = (entries: ReadonlySet<string>, expected: ReadonlySet<string>): string[] =>
  [...entries].filter((entry) => !expected.has(entry) && isAdrNamedRuleLink(entry));

export default {
  rules: {
    'adr-claude-rules-symlink': {
      description:
        'Every ADR with a non-empty paths: has a .claude/rules/<basename-lowercased>.md runtime entry; an ADR with empty/absent paths: has none; no orphaned ADR-named entry lingers. Presence only — the reader resolves symlinks, so a copied body is indistinguishable from a pointer.',
      severity: 'error',
      async check(ctx) {
        const files = adrFiles(await ctx.glob(ADR_MD_GLOB));
        const entries = new Set(await ctx.glob(CLAUDE_RULES_GLOB));
        const expected = new Set<string>();
        for (const file of files) {
          const scoped = hasNonEmptyPaths(extractFrontmatter(await ctx.readFile(file)) ?? '');
          if (scoped) expected.add(symlinkPathFor(file));
          const problem = linkProblem(file, scoped, entries);
          if (problem === null) continue;
          ctx.report.violation({ message: `${problem} (HADR-005 [adr-claude-rules-symlink]).`, file });
        }
        for (const entry of orphanEntries(entries, expected)) {
          ctx.report.violation({
            message: `Runtime symlink '${entry}' has no backing ADR with a non-empty paths: — remove the orphan (HADR-005 [adr-claude-rules-symlink]).`,
            file: entry,
          });
        }
      },
    },
  },
} satisfies RuleSet;
