/// <reference path="../rules.d.ts" />

// decision: HADR-006 §1
const ADR_MD_GLOB = '.archgate/adrs/*.md';
const ADR_BASENAME_RE = /^([A-Z][A-Z0-9]*-\d{3})-.+\.md$/;

const basename = (p: string): string => p.split('/').pop() ?? p;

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

const isNode = (value: unknown): value is EsTreeNode =>
  typeof value === 'object' && value !== null && typeof (value as EsTreeNode).type === 'string';

const nodesIn = (value: unknown): EsTreeNode[] => (Array.isArray(value) ? value.filter(isNode) : []);

function keyOf(property: EsTreeNode): string | undefined {
  if (!isNode(property.key) || property.computed === true) return undefined;
  const key = property.key.type === 'Identifier' ? property.key.name : property.key.value;
  return typeof key === 'string' ? key : undefined;
}

function resolved(program: EsTreeProgram, node: unknown): EsTreeNode | undefined {
  if (!isNode(node) || node.type !== 'Identifier') return isNode(node) ? node : undefined;
  const declarator = program.body
    .flatMap((statement) => nodesIn(statement.declarations))
    .find(({ id }) => isNode(id) && id.name === node.name);
  return isNode(declarator?.init) ? declarator.init : undefined;
}

const propertiesOf = (node: EsTreeNode | undefined): EsTreeNode[] =>
  node?.type === 'ObjectExpression' ? nodesIn(node.properties) : [];

function exportedRuleKeys(program: EsTreeProgram): string[] {
  const exported = program.body.find(({ type }) => type === 'ExportDefaultDeclaration');
  const ruleSet = propertiesOf(resolved(program, exported?.declaration));
  const rules = resolved(program, ruleSet.find((property) => keyOf(property) === 'rules')?.value);
  return propertiesOf(rules)
    .map(keyOf)
    .filter((key) => key !== undefined);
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
            declared: source === null ? [] : exportedRuleKeys(await ctx.ast(sibling, 'typescript')),
            decisionMarks: decisionMarkers(getSection(content, '## Decision') ?? ''),
            backReferences: ddMarkers(getSection(content, "## Do's and Don'ts") ?? ''),
          });
          for (const problem of problems) {
            ctx.report.violation({ message: `${problem} (HADR-006 [adr-rule-mentions]).`, file });
          }
        }
      },
    },
  },
} satisfies RuleSet;
