/// <reference path="../rules.d.ts" />

// decision: HADR-002 §1
// decision: HADR-002 §2
// decision: HADR-002 §3
const ADR_MD_GLOB = '.archgate/adrs/*.md';
const RULES_GLOB = '.archgate/adrs/*.rules.ts';
const ADRS_DIR = '.archgate/adrs/';
const ADR_BASENAME_RE = /^([A-Z][A-Z0-9]*-\d{3})-.+\.md$/;
const RULES_BASENAME_RE = /^[A-Z][A-Z0-9]*-\d{3}-.+\.rules\.ts$/;
const RULES_TEST_BASENAME_RE = /^[A-Z][A-Z0-9]*-\d{3}-.+\.rules\.test\.ts$/;
const BUILTIN_DOMAINS = ['architecture', 'backend', 'data', 'frontend', 'general'];
const REQUIRED_KEYS = ['type', 'id', 'title', 'domain', 'rules', 'files', 'description'];
const GLOB_KEYS = ['files', 'paths'];

function basename(p: string): string {
  return p.split('/').pop() ?? p;
}

function isEditorOrOperatingSystemDropping(name: string): boolean {
  return name.startsWith('.');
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

function backingProblem(base: string, present: ReadonlySet<string>): string | null {
  const backing = `${ADRS_DIR}${base.replace(/\.rules(\.test)?\.ts$/, '.md')}`;
  if (present.has(backing)) return null;
  return `'${base}' has no backing ADR '${basename(backing)}' — remove it or restore the ADR; an ADR-less rules file is silently inert`;
}

function entryProblem(entry: string, present: ReadonlySet<string>): string | null {
  const base = basename(entry);
  if (isEditorOrOperatingSystemDropping(base)) return null;
  if (entry.slice(ADRS_DIR.length).includes('/')) {
    return `'${entry}' sits in a subdirectory — .archgate/adrs/ is flat; the contract's rules do not reach nested files`;
  }
  if (RULES_BASENAME_RE.test(base) || RULES_TEST_BASENAME_RE.test(base)) return backingProblem(base, present);
  if (ADR_BASENAME_RE.test(base)) return null;
  return `'${base}' does not match the ADR bundle shape <PREFIX>-<NNN>-<slug>.{md,rules.ts,rules.test.ts} — archgate may still discover it while this contract cannot govern it`;
}

async function registeredDomains(ctx: RuleContext): Promise<string[]> {
  try {
    const cfg = (await ctx.readJSON('.archgate/config.json')) as { domains?: Record<string, string> };
    return [...BUILTIN_DOMAINS, ...Object.keys(cfg?.domains ?? {})];
  } catch {
    return BUILTIN_DOMAINS;
  }
}

function missingKeyProblems(fm: string): string[] {
  return REQUIRED_KEYS.filter((key) => (getFrontmatterValue(fm, key) ?? '') === '').map(
    (key) => `ADR frontmatter is missing or has an empty required key '${key}'`,
  );
}

function leadProblems(fm: string): string[] {
  const firstKey = fm
    .split(/\r?\n/)
    .map((line) => line.match(/^([a-z]+)[ \t]*:/)?.[1])
    .find((key): key is string => key !== undefined);
  const type = getFrontmatterValue(fm, 'type');
  return [
    ...(firstKey === 'type' ? [] : [`ADR frontmatter must lead with 'type', found '${firstKey ?? 'none'}'`]),
    ...(type === null || type === 'adr' ? [] : [`ADR frontmatter 'type' must be 'adr', found '${type}'`]),
  ];
}

function identityProblems(file: string, fm: string, registered: readonly string[]): string[] {
  const id = getFrontmatterValue(fm, 'id');
  const domain = getFrontmatterValue(fm, 'domain');
  return [
    ...(id && !basename(file).startsWith(`${id}-`)
      ? [`ADR id '${id}' does not match the filename prefix of '${basename(file)}'`]
      : []),
    ...(domain && !registered.includes(domain) ? [`ADR domain '${domain}' is not a registered domain`] : []),
  ];
}

function siblingProblems(file: string, fm: string, allRules: readonly string[]): string[] {
  const declared = getFrontmatterValue(fm, 'rules') === 'true';
  const sibling = file.replace(/\.md$/, '.rules.ts');
  const exists = allRules.includes(sibling);
  if (declared && !exists) return [`ADR declares rules: true but sibling '${basename(sibling)}' does not exist`];
  if (!declared && exists) return [`Sibling '${basename(sibling)}' exists but the ADR does not declare rules: true`];
  return [];
}

interface Listing {
  registered: readonly string[];
  allRules: readonly string[];
}

function frontmatterProblems(file: string, fm: string, listing: Listing): string[] {
  return [
    ...missingKeyProblems(fm),
    ...leadProblems(fm),
    ...identityProblems(file, fm, listing.registered),
    ...siblingProblems(file, fm, listing.allRules),
  ];
}

export default {
  rules: {
    'adr-governed-files': {
      description:
        '.archgate/adrs/ is flat and fully ADR-shaped: every non-hidden file is a top-level <PREFIX>-<NNN>-<slug> .md / .rules.ts / .rules.test.ts, and every rules/test file has its backing ADR markdown — archgate discovers ADRs by frontmatter, so a misnamed or nested file may still act while this contract cannot see it.',
      severity: 'error',
      async check(ctx) {
        const entries = await ctx.glob(`${ADRS_DIR}**`);
        const present = new Set(entries);
        for (const entry of entries) {
          const problem = entryProblem(entry, present);
          if (problem === null) continue;
          ctx.report.violation({ message: `${problem} (HADR-002 [adr-governed-files]).`, file: entry });
        }
      },
    },

    'adr-frontmatter': {
      description:
        'ADR frontmatter: type/id/title/domain/rules/files/description present non-empty, type: adr leads, id matches filename prefix, domain registered, rules:true ⇔ sibling .rules.ts.',
      severity: 'error',
      async check(ctx) {
        const listing = { registered: await registeredDomains(ctx), allRules: await ctx.glob(RULES_GLOB) };
        for (const file of adrFiles(await ctx.glob(ADR_MD_GLOB))) {
          const fm = extractFrontmatter(await ctx.readFile(file));
          const problems = fm === null ? ['ADR has no YAML frontmatter block'] : frontmatterProblems(file, fm, listing);
          for (const problem of problems) {
            ctx.report.violation({ message: `${problem} (HADR-002 [adr-frontmatter]).`, file });
          }
        }
      },
    },

    'adr-glob-inline': {
      description:
        'files: and paths:, when present, are inline YAML flow lists (e.g. files: ["glob"]) — a bare, block-style, or null value parses as empty here and silently drops that channel\'s scope (§2). Anchored to the §2 anchor, not an item number, so renumbering cannot stale this reference.',
      severity: 'error',
      async check(ctx) {
        const files = adrFiles(await ctx.glob(ADR_MD_GLOB));
        for (const file of files) {
          const fm = extractFrontmatter(await ctx.readFile(file));
          // decision: HADR-002 §2
          if (fm === null) continue;
          for (const key of GLOB_KEYS) {
            const m = fm.match(new RegExp(`^${key}[ \\t]*:[ \\t]*(.*)$`, 'm'));
            if (m && !/^\[.*\]$/.test(m[1].trim())) {
              ctx.report.violation({
                message: `ADR '${key}:' must be an inline flow list like ${key}: ["glob"] — a bare, block-style, or null value parses as empty and silently drops the scope (HADR-002 [adr-glob-inline]).`,
                file,
              });
            }
          }
        }
      },
    },
  },
} satisfies RuleSet;
