/// <reference path="../rules.d.ts" />

// decision: HADR-003 §1
// decision: HADR-003 §2
// decision: HADR-003 §3
// decision: HADR-003 §4
const ADR_MD_GLOB = '.archgate/adrs/*.md';
const ADR_BASENAME_RE = /^([A-Z][A-Z0-9]*-\d{3})-.+\.md$/;
const REQUIRED_SECTIONS = [
  '## Context',
  '## Decision',
  "## Do's and Don'ts",
  '## Consequences',
  '## Compliance and Enforcement',
  '## References',
];
const DOS_HEADING_RE = /^### Do's[ \t]*$/;
const DONTS_HEADING_RE = /^### Don'ts[ \t]*$/;

function basename(p: string): string {
  return p.split('/').pop() ?? p;
}

function adrFiles(files: string[]): string[] {
  return files.filter((f) => ADR_BASENAME_RE.test(basename(f)));
}

async function tryReadFile(ctx: RuleContext, path: string): Promise<string | null> {
  try {
    return await ctx.readFile(path);
  } catch {
    return null;
  }
}

function stripFences(content: string): string {
  let inFence = false;
  return content
    .split(/\r?\n/)
    .map((line) => {
      if (/^(```|~~~)/.test(line.trim())) {
        inFence = !inFence;
        return '';
      }
      return inFence ? '' : line;
    })
    .join('\n');
}

function getSection(content: string, heading: string): string | null {
  const lines = stripFences(content).split('\n');
  const esc = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = lines.findIndex((l) => new RegExp(`^${esc}[ \\t]*$`).test(l));
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^## /.test(lines[i])) {
      end = i;
      break;
    }
  }
  return lines.slice(start + 1, end).join('\n');
}

const DECISION_MARKER_RE = /\(📜 Rule: `([a-z0-9-]+)`\)/g;
const DD_MARKER_RE = /\(Decision (\d+), 📜 Rule: `([a-z0-9-]+)`\)/g;

function decisionMarkers(section: string): Map<string, number[]> {
  const found = new Map<string, number[]>();
  const lines = section.split('\n');
  const hasAnchors = lines.some((l) => /^###\s/.test(l));
  let current = 0;
  for (const line of lines) {
    const anchor = hasAnchors ? line.match(/^###\s+(\d+)\.\s/) : line.match(/^(\d+)\.\s/);
    if (anchor) current = Number(anchor[1]);
    for (const m of line.matchAll(DECISION_MARKER_RE)) {
      const list = found.get(m[1]) ?? [];
      list.push(current);
      found.set(m[1], list);
    }
  }
  return found;
}

function ddMarkers(section: string): Map<string, number[]> {
  const found = new Map<string, number[]>();
  for (const m of section.matchAll(DD_MARKER_RE)) {
    const list = found.get(m[2]) ?? [];
    list.push(Number(m[1]));
    found.set(m[2], list);
  }
  return found;
}

function ruleKeysOf(rulesSource: string): string[] {
  const keys: string[] = [];
  const re = /["']([a-z0-9-]+)["'][ \t]*:[ \t]*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rulesSource)) !== null) keys.push(m[1]);
  return keys;
}

function checkSequential(nums: number[]): boolean {
  return nums.every((n, i) => n === i + 1);
}

const ANCHOR_RE = /^###\s/;
const ANCHOR_NUMBER_RE = /^###\s+(\d+)\.\s/;
const ORDERED_RE = /^(\d+)\.\s/;
const BULLET_RE = /^[-*+]\s/;
const UNORDERED_ITEM_RE = /^[-*+]\s+\*\*(DO|DON'T)\*\*/;
const ORDERED_ITEM_RE = /^(\d+)\.\s+\*\*(DO|DON'T)\*\*/;

const orderedNumbers = (lines: string[]): number[] =>
  lines.flatMap((line) => ORDERED_RE.exec(line)?.[1] ?? []).map(Number);

function anchorHeadingProblems(anchors: string[]): string[] {
  const numbers = anchors.map((anchor) => ANCHOR_NUMBER_RE.exec(anchor)?.[1]);
  const unnumbered = anchors
    .filter((_, index) => numbers[index] === undefined)
    .map((anchor) => `Decision anchor '${anchor.trim()}' is not numbered 'N.'`);
  const found = numbers.filter((number): number is string => number !== undefined).map(Number);
  if (checkSequential(found)) return unnumbered;
  return [...unnumbered, `Decision anchors are not sequential from 1 (found ${found.join(',')})`];
}

function anchorBlocks(lines: string[]): string[][] {
  const blocks: string[][] = [];
  for (const line of lines) {
    if (ANCHOR_RE.test(line)) blocks.push([]);
    else blocks.at(-1)?.push(line);
  }
  return blocks;
}

function blockProblems(block: string[]): string[] {
  const bullets = block
    .filter((line) => BULLET_RE.test(line))
    .map((line) => `unordered first-level bullet '${line.trim().slice(0, 40)}' inside a Decision anchor`);
  const numbers = orderedNumbers(block);
  if (numbers.length === 0 || checkSequential(numbers)) return bullets;
  return [...bullets, `ordered items not sequential (found ${numbers.join(',')})`];
}

function listShapeProblems(items: number[]): string[] {
  if (items.length === 0) return ["Decision has neither numbered '### N.' anchors nor a top-level ordered list"];
  if (checkSequential(items)) return [];
  return [`top-level ordered list not sequential from 1 (found ${items.join(',')})`];
}

function listFormProblems(lines: string[]): string[] {
  const items = orderedNumbers(lines);
  const mixed = items.length > 0 && lines.some((line) => BULLET_RE.test(line));
  return [...listShapeProblems(items), ...(mixed ? ['unordered top-level bullets mixed into list-form Decision'] : [])];
}

function decisionProblems(section: string): string[] {
  const lines = section.split('\n');
  const anchors = lines.filter((line) => ANCHOR_RE.test(line));
  if (anchors.length === 0) return listFormProblems(lines);
  return [...anchorHeadingProblems(anchors), ...anchorBlocks(lines).flatMap(blockProblems)];
}

type Zone = 'none' | 'dos' | 'donts' | 'other';

interface ItemScan {
  headingsOk: boolean;
  zone: Zone;
  problems: string[];
  doNums: number[];
  dontNums: number[];
}

const indexesOf = (lines: string[], pattern: RegExp): number[] =>
  lines.flatMap((line, i) => (pattern.test(line) ? [i] : []));

function dosDontsHeadingProblems(lines: string[]): string[] {
  const dosAt = indexesOf(lines, DOS_HEADING_RE);
  const dontsAt = indexesOf(lines, DONTS_HEADING_RE);
  const counts = [
    ["Do's", dosAt.length],
    ["Don'ts", dontsAt.length],
  ] as const;
  const wrong = counts
    .filter(([, count]) => count !== 1)
    .map(
      ([name, count]) =>
        `Do's and Don'ts needs exactly one "### ${name}" subsection heading, found ${count} — without the heading break the rendered numbering never restarts`,
    );
  if (wrong.length > 0) return wrong;
  return dosAt[0] > dontsAt[0] ? [`"### Do's" must precede "### Don'ts" in the Do's and Don'ts section`] : [];
}

function zoneOf(heading: string): Zone {
  if (DOS_HEADING_RE.test(heading)) return 'dos';
  return DONTS_HEADING_RE.test(heading) ? 'donts' : 'other';
}

function misplacement(scan: ItemScan, kind: string, line: string): string[] {
  const isDo = kind === 'DO';
  if (!scan.headingsOk || scan.zone === (isDo ? 'dos' : 'donts')) return [];
  const heading = isDo ? "Do's" : "Don'ts";
  return [`A **${kind}** item sits outside the "### ${heading}" subsection: '${line.trim().slice(0, 50)}'`];
}

function scanItem(scan: ItemScan, line: string): void {
  if (UNORDERED_ITEM_RE.test(line)) {
    scan.problems.push(
      `Do's and Don'ts item '${line.trim().slice(0, 50)}' is an unordered bullet — blocks must be ordered lists`,
    );
    return;
  }
  const item = ORDERED_ITEM_RE.exec(line);
  if (!item) return;
  (item[2] === 'DO' ? scan.doNums : scan.dontNums).push(Number(item[1]));
  scan.problems.push(...misplacement(scan, item[2], line));
}

function numberingProblems(scan: ItemScan): string[] {
  return [
    ...(checkSequential(scan.doNums)
      ? []
      : [`DO block numbering must be sequential from 1, found ${scan.doNums.join(',')}`]),
    ...(checkSequential(scan.dontNums)
      ? []
      : [`DON'T block numbering must restart at 1 and be sequential, found ${scan.dontNums.join(',')}`]),
  ];
}

function dosDontsProblems(section: string): string[] {
  const lines = section.split('\n');
  const headings = dosDontsHeadingProblems(lines);
  const scan: ItemScan = { headingsOk: headings.length === 0, zone: 'none', problems: [], doNums: [], dontNums: [] };
  for (const line of lines) {
    if (ANCHOR_RE.test(line)) scan.zone = zoneOf(line);
    else scanItem(scan, line);
  }
  const found = [...headings, ...scan.problems];
  return scan.problems.length > 0 ? found : [...found, ...numberingProblems(scan)];
}

interface Mentions {
  sibling: string;
  declared: string[];
  decisionMarks: Map<string, number[]>;
  backReferences: Map<string, number[]>;
}

function undeclaredProblems(mentions: Mentions): string[] {
  const declared = new Set(mentions.declared);
  const where = `no such rule exists in '${basename(mentions.sibling)}' — implement it or remove the marker`;
  return [
    ...[...mentions.decisionMarks.keys()]
      .filter((ruleId) => !declared.has(ruleId))
      .map((ruleId) => `Decision-side marker names rule '${ruleId}' but ${where}`),
    ...[...mentions.backReferences.keys()]
      .filter((ruleId) => !declared.has(ruleId))
      .map((ruleId) => `Do's/Don'ts marker names rule '${ruleId}' but ${where}`),
  ];
}

function declaredRuleProblems(ruleId: string, anchors: number[], refs: number[]): string[] {
  const found: string[] = [];
  if (anchors.length !== 1) {
    found.push(
      `Rule '${ruleId}' needs its Decision-side marker (📜 Rule: \`${ruleId}\`) exactly once in ## Decision, found ${anchors.length}`,
    );
  }
  if (refs.length !== 1) {
    found.push(
      `Rule '${ruleId}' needs its marker (Decision <N>, 📜 Rule: \`${ruleId}\`) exactly once in ## Do's and Don'ts, found ${refs.length}`,
    );
  }
  if (anchors.length === 1 && refs.length === 1 && refs[0] !== anchors[0]) {
    found.push(
      `Rule '${ruleId}' Do's/Don'ts back-reference points at Decision ${refs[0]} but its Decision-side marker sits in anchor ${anchors[0]}`,
    );
  }
  return found;
}

function ruleMentionProblems(mentions: Mentions): string[] {
  return [
    ...undeclaredProblems(mentions),
    ...mentions.declared.flatMap((ruleId) =>
      declaredRuleProblems(ruleId, mentions.decisionMarks.get(ruleId) ?? [], mentions.backReferences.get(ruleId) ?? []),
    ),
  ];
}

export default {
  rules: {
    'adr-required-sections': {
      description:
        "Every ADR carries the six canonical H2 sections: Context, Decision, Do's and Don'ts, Consequences, Compliance and Enforcement, References (presence only, fenced code blocks don't count).",
      severity: 'error',
      async check(ctx) {
        const files = adrFiles(await ctx.glob(ADR_MD_GLOB));
        for (const file of files) {
          const content = stripFences(await ctx.readFile(file));
          for (const heading of REQUIRED_SECTIONS) {
            const esc = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (!new RegExp(`^${esc}[ \\t]*$`, 'm').test(content)) {
              ctx.report.violation({
                message: `ADR is missing the mandatory section '${heading}' (HADR-003 [adr-required-sections]).`,
                file,
              });
            }
          }
        }
      },
    },

    'adr-numbered-decision': {
      description:
        "Decision anchors are '### N.' sequential from 1 (or a top-level ordered list when there are no anchors); first-level items inside each anchor form a sequential ordered list, never unordered bullets.",
      severity: 'error',
      async check(ctx) {
        const files = adrFiles(await ctx.glob(ADR_MD_GLOB));
        for (const file of files) {
          const decision = getSection(await ctx.readFile(file), '## Decision');
          // decision: HADR-003 §1
          if (decision === null) continue;
          for (const problem of decisionProblems(decision)) {
            ctx.report.violation({ message: `${problem} (HADR-003 [adr-numbered-decision]).`, file });
          }
        }
      },
    },

    'adr-numbered-dos-donts': {
      description:
        "The Do's and Don'ts section carries exactly one ### Do's and one ### Don'ts heading, Do's first; each block sits under its own heading as a sequential ordered list restarting at 1, every item keeping its bold **DO** / **DON'T** prefix.",
      severity: 'error',
      async check(ctx) {
        const files = adrFiles(await ctx.glob(ADR_MD_GLOB));
        for (const file of files) {
          const section = getSection(await ctx.readFile(file), "## Do's and Don'ts");
          if (section === null) continue;
          for (const problem of dosDontsProblems(section)) {
            ctx.report.violation({ message: `${problem} (HADR-003 [adr-numbered-dos-donts]).`, file });
          }
        }
      },
    },

    'adr-rule-mentions': {
      description:
        "Each companion rule carries exactly one Decision-side marker (📜 Rule: `<id>`) in ## Decision and exactly one Do's/Don'ts-side marker (Decision <N>, 📜 Rule: `<id>`) whose N back-references the marked anchor; conversely, every marker must name a rule the companion rules file declares.",
      severity: 'error',
      async check(ctx) {
        const files = adrFiles(await ctx.glob(ADR_MD_GLOB));
        for (const file of files) {
          const sibling = file.replace(/\.md$/, '.rules.ts');
          const source = await tryReadFile(ctx, sibling);
          const content = await ctx.readFile(file);
          const problems = ruleMentionProblems({
            sibling,
            declared: source === null ? [] : ruleKeysOf(source),
            decisionMarks: decisionMarkers(getSection(content, '## Decision') ?? ''),
            backReferences: ddMarkers(getSection(content, "## Do's and Don'ts") ?? ''),
          });
          for (const problem of problems) {
            ctx.report.violation({ message: `${problem} (HADR-003 [adr-rule-mentions]).`, file });
          }
        }
      },
    },
  },
} satisfies RuleSet;
