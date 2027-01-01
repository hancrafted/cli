/// <reference path="../rules.d.ts" />

const CONFIG_FILE = 'harness.config.json';
const TODO_FILE = '.audit/hancrafted-monorepo.todo.md';
const DEBT_FILE = '.audit/hancrafted-monorepo.debt.md';
const SUFFIX = '(ARCH-025 [exemption-names-removing-unit])';
const DEBT_SUFFIX = '(ARCH-025 [debt-record-names-open-unit])';
const OVERRIDE_SUFFIX = '(ARCH-025 [override-names-its-ticket])';
const OXLINT_FILE = '.oxlintrc.json';
const PLUGIN_RULE = 'hancrafted/';
const SWITCHED_ON = new Set<unknown>(['error', 'deny', 2]);
const TICKET_RE = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+/g;
const REASON_RE = /\p{L}{2}/u;
const JSON_TOKEN_RE = /"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\/|[[\]{}]/g;
const DEBT_HEADING_RE = /^## (D\d+)\b.*$/gm;
const REMOVING_UNIT_RE = /^- Removing unit:(.*)$/m;
const LEADING_UNITS_RE = /^\s*(U-?\d+(?:[a-z]\d*)?(?:\s*(?:,|and)\s*U-?\d+(?:[a-z]\d*)?)*)(?![A-Za-z0-9])/;
const UNIT_MENTION_RE = /U-?\d+(?:[a-z]\d*)?/g;
const UNIT_ID_RE = /^U-?\d+(?:[a-z]\d*)?$/;

// decision: ARCH-025 §2
const UNIT_LINE_RE = /^[ \t]*- \[([ x])\] (U-?\d+(?:[a-z]\d*)?)(?![A-Za-z0-9])/gm;

type Json = Record<string, unknown>;

function isJsonObject(raw: unknown): raw is Json {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function exemptedIds(raw: unknown): string[] {
  const entries = isJsonObject(raw) ? Object.entries(raw) : [];
  return entries.filter(([, globs]) => Array.isArray(globs) && globs.length > 0).map(([id]) => id);
}

function unitStates(todo: string): Map<string, boolean> {
  const states = new Map<string, boolean>();
  for (const [, box, unit] of todo.matchAll(UNIT_LINE_RE)) states.set(unit, (states.get(unit) ?? false) || box === ' ');
  return states;
}

async function readConfig(ctx: RuleContext): Promise<Json | undefined> {
  const raw: unknown = await ctx.readJSON(CONFIG_FILE).catch(() => undefined);
  if (isJsonObject(raw)) return raw;
  ctx.report.violation({
    message: `'${CONFIG_FILE}' is missing or is not a JSON object. ${SUFFIX}`,
    file: CONFIG_FILE,
  });
  return undefined;
}

async function readUnitStates(ctx: RuleContext): Promise<Map<string, boolean> | undefined> {
  const todo = await ctx.readFile(TODO_FILE).catch(() => undefined);
  if (todo !== undefined) return unitStates(todo);
  ctx.report.violation({
    message: `'${TODO_FILE}' is missing, so no exemption can name an open unit. ${SUFFIX}`,
    file: TODO_FILE,
  });
  return undefined;
}

function unitProblem(unit: unknown, states: Map<string, boolean>): string | undefined {
  if (typeof unit !== 'string' || !UNIT_ID_RE.test(unit)) return `is '${String(unit)}', not a unit id such as U3f`;
  const open = states.get(unit);
  if (open === undefined) return `names ${unit}, which no line of ${TODO_FILE} starts with`;
  if (open) return undefined;
  return `names ${unit}, which is ticked while the exemption stays; remove the exemption or reopen the unit`;
}

interface Declared {
  exempted: string[];
  units: Json;
  states: Map<string, boolean>;
}

function exemptionProblem(id: string, { units, states }: Declared): string | undefined {
  if (!(id in units)) {
    return `adrExemptions lists globs for '${id}' but adrExemptionUnits has no unit for it; name the unit that removes the exemption`;
  }
  const problem = unitProblem(units[id], states);
  return problem === undefined ? undefined : `adrExemptionUnits['${id}'] ${problem}`;
}

function staleProblem(id: string): string {
  return `adrExemptionUnits has '${id}' but adrExemptions lists no glob for it; delete the entry`;
}

function problemsOf(declared: Declared): string[] {
  const stale = Object.keys(declared.units).filter((id) => !declared.exempted.includes(id));
  const problems = [...declared.exempted.map((id) => exemptionProblem(id, declared)), ...stale.map(staleProblem)];
  return problems.filter((problem): problem is string => problem !== undefined);
}

interface DebtRecord {
  id: string;
  body: string;
}

function debtRecords(text: string): DebtRecord[] {
  const headings = [...text.matchAll(DEBT_HEADING_RE)];
  return headings.map((heading, index) => ({
    id: heading[1],
    body: text.slice(heading.index, headings[index + 1]?.index ?? text.length),
  }));
}

function leadingUnits(line: string): string[] {
  const leading = LEADING_UNITS_RE.exec(line);
  return leading === null ? [] : (leading[1].match(UNIT_MENTION_RE) ?? []);
}

function debtProblem({ id, body }: DebtRecord, states: Map<string, boolean>): string | undefined {
  const line = REMOVING_UNIT_RE.exec(body)?.[1];
  if (line === undefined) return `${id} has no '- Removing unit:' line`;
  const units = leadingUnits(line);
  if (units.length === 0) return `${id} names no unit id such as U5e at the start of its removing-unit line`;
  const stale = units.find((unit) => states.get(unit) !== true);
  if (stale === undefined) return undefined;
  if (!states.has(stale)) return `${id} names ${stale}, which no line of ${TODO_FILE} starts with`;
  return `${id} names ${stale}, which is ticked while the record stays; remove the record with its fence or reopen the unit`;
}

interface Override {
  line: number;
  files: unknown;
  switchedOff: string[];
  comments: string;
}

const isComment = (token: string): boolean => token.startsWith('/');

const withoutComments = (text: string): string =>
  text.replace(JSON_TOKEN_RE, (token) => (isComment(token) ? token.replace(/[^\n]/g, ' ') : token));

const DEPTH_CHANGE: Readonly<Record<string, number>> = { '[': 1, '{': 1, ']': -1, '}': -1 };

function elementRanges(json: string, from: number): [number, number][] {
  let depth = 0;
  const steps = [...json.slice(from).matchAll(JSON_TOKEN_RE)].map(({ 0: token, index }) => {
    const before = depth;
    depth += DEPTH_CHANGE[token] ?? 0;
    return { at: from + index, before, after: depth };
  });
  const inList = steps.slice(
    0,
    steps.findIndex(({ after }) => after === 0),
  );
  const starts = inList.filter(({ before, after }) => before === 1 && after === 2);
  const ends = inList.filter(({ before, after }) => before === 2 && after === 1);
  return starts.map(({ at }, index) => [at, ends[index].at + 1]);
}

function switchedOffRules(rules: unknown): string[] {
  const entries = isJsonObject(rules) ? Object.entries(rules) : [];
  const severity = (value: unknown): unknown => (Array.isArray(value) ? value[0] : value);
  return entries
    .filter(([id, value]) => id.startsWith(PLUGIN_RULE) && !SWITCHED_ON.has(severity(value)))
    .map(([id]) => id);
}

function overridesIn(text: string): Override[] {
  const json = withoutComments(text);
  const at = /"overrides"\s*:\s*\[/.exec(json);
  if (at === null) return [];
  return elementRanges(json, at.index + at[0].length - 1).map(([start, end]) => {
    const { files, rules } = JSON.parse(json.slice(start, end)) as Json;
    const comments = (text.slice(start, end).match(JSON_TOKEN_RE) ?? []).filter(isComment).join('\n');
    return { line: text.slice(0, start).split('\n').length, files, switchedOff: switchedOffRules(rules), comments };
  });
}

function overrideProblem({ files, switchedOff, comments }: Override): string | undefined {
  if (switchedOff.length === 0) return undefined;
  const missing = [
    ...(REASON_RE.test(comments.replace(TICKET_RE, '')) ? [] : ['its reason']),
    ...(comments.search(TICKET_RE) === -1 ? ['a link to the ticket that removes it'] : []),
  ];
  if (missing.length === 0) return undefined;
  return `The override for ${JSON.stringify(files)} switches ${switchedOff.join(', ')} off without ${missing.join(' and ')}; write a comment inside the override`;
}

export default {
  rules: {
    'override-names-its-ticket': {
      description:
        'Every override in .oxlintrc.json that switches a rule of the hancrafted plugin off holds a comment with its reason and a link to the ticket that removes it.',
      severity: 'error',
      async check(ctx) {
        for (const override of overridesIn(await ctx.readFile(OXLINT_FILE))) {
          const problem = overrideProblem(override);
          if (problem === undefined) continue;
          ctx.report.violation({ message: `${problem}. ${OVERRIDE_SUFFIX}`, file: OXLINT_FILE, line: override.line });
        }
      },
    },
    'debt-record-names-open-unit': {
      description:
        'Every record of the repo debt file names, on its removing-unit line, units that are still open in the audit todo; a record whose unit is ticked has outlived its fence.',
      severity: 'error',
      async check(ctx) {
        const text = await ctx.readFile(DEBT_FILE).catch(() => undefined);
        if (text === undefined) return;
        const states = await readUnitStates(ctx);
        if (states === undefined) return;
        for (const record of debtRecords(text)) {
          const problem = debtProblem(record, states);
          if (problem !== undefined) ctx.report.violation({ message: `${problem}. ${DEBT_SUFFIX}`, file: DEBT_FILE });
        }
      },
    },
    'exemption-names-removing-unit': {
      description:
        'Every ADR that adrExemptions exempts names, in adrExemptionUnits, one unit id that is still open in the audit todo; an entry for an ADR with no exemption is stale.',
      severity: 'error',
      async check(ctx) {
        const config = await readConfig(ctx);
        if (config === undefined) return;
        const exempted = exemptedIds(config.adrExemptions);
        const units = isJsonObject(config.adrExemptionUnits) ? config.adrExemptionUnits : {};
        if (exempted.length === 0 && Object.keys(units).length === 0) return;
        const states = await readUnitStates(ctx);
        if (states === undefined) return;
        for (const problem of problemsOf({ exempted, units, states })) {
          ctx.report.violation({ message: `${problem}. ${SUFFIX}`, file: CONFIG_FILE });
        }
      },
    },
  },
} satisfies RuleSet;
