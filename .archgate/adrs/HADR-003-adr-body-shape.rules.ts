/// <reference path="../rules.d.ts" />

// decision: HADR-003 §1
// decision: HADR-003 §2
// decision: HADR-003 §3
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

const isAdr = (path: string): boolean => ADR_BASENAME_RE.test(path.split('/').pop() ?? path);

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

function sectionProblems(content: string): string[] {
  const headings = content
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => REQUIRED_SECTIONS.includes(line));
  const first = [...new Set(headings)];
  const expected = REQUIRED_SECTIONS.filter((section) => headings.includes(section));
  const outOfOrder = first.find((heading, index) => heading !== expected[index]);
  return [
    ...REQUIRED_SECTIONS.filter((section) => !headings.includes(section)).map(
      (section) => `ADR is missing the mandatory section '${section}'`,
    ),
    ...first
      .filter((heading) => headings.indexOf(heading) !== headings.lastIndexOf(heading))
      .map((heading) => `ADR carries the section '${heading}' more than once`),
    ...(outOfOrder === undefined
      ? []
      : [`ADR section '${outOfOrder}' is out of order; the order is ${REQUIRED_SECTIONS.join(', ')}`]),
  ];
}

const checkSequential = (nums: number[]): boolean => nums.every((n, i) => n === i + 1);

const ANCHOR_RE = /^###\s/;
const ANCHOR_NUMBER_RE = /^###\s+(\d+)\.(?:\s|$)/;
const ANCHOR_WITHOUT_TITLE_RE = /^###\s+\d+\.\s*(?:\(📜 Rule: `[^`]*`\)\s*)*$/;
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
  const untitled = anchors
    .filter((anchor) => ANCHOR_WITHOUT_TITLE_RE.test(anchor))
    .map((anchor) => `Decision anchor '${anchor.trim()}' carries no title`);
  const found = numbers.filter((number): number is string => number !== undefined).map(Number);
  if (checkSequential(found)) return [...unnumbered, ...untitled];
  return [...unnumbered, ...untitled, `Decision anchors are not sequential from 1 (found ${found.join(',')})`];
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

async function reportEach(ctx: RuleContext, tag: string, problemsIn: (content: string) => string[]): Promise<void> {
  for (const file of (await ctx.glob(ADR_MD_GLOB)).filter(isAdr)) {
    for (const problem of problemsIn(await ctx.readFile(file))) {
      ctx.report.violation({ message: `${problem} ${tag}.`, file });
    }
  }
}

function problemsOfSection(heading: string, problemsIn: (section: string) => string[]) {
  return (content: string): string[] => {
    const section = getSection(content, heading);
    return section === null ? [] : problemsIn(section);
  };
}

export default {
  rules: {
    'adr-required-sections': {
      description:
        "Every ADR carries the six canonical H2 sections: Context, Decision, Do's and Don'ts, Consequences, Compliance and Enforcement, References, in this order and once each (fenced code blocks don't count).",
      severity: 'error',
      check: (ctx) => reportEach(ctx, '(HADR-003 [adr-required-sections])', (content) => sectionProblems(stripFences(content))),
    },

    'adr-numbered-decision': {
      description:
        "Decision anchors are '### N. <title>' sequential from 1 (or a top-level ordered list when there are no anchors); first-level items inside each anchor form a sequential ordered list, never unordered bullets.",
      severity: 'error',
      check: (ctx) => reportEach(ctx, '(HADR-003 [adr-numbered-decision])', problemsOfSection('## Decision', decisionProblems)),
    },

    'adr-numbered-dos-donts': {
      description:
        "The Do's and Don'ts section carries exactly one ### Do's and one ### Don'ts heading, Do's first; each block sits under its own heading as a sequential ordered list restarting at 1, every item keeping its bold **DO** / **DON'T** prefix.",
      severity: 'error',
      check: (ctx) => reportEach(ctx, '(HADR-003 [adr-numbered-dos-donts])', problemsOfSection("## Do's and Don'ts", dosDontsProblems)),
    },
  },
} satisfies RuleSet;
