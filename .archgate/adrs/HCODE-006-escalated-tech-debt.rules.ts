/// <reference path="../rules.d.ts" />

const CONFIG_FILE = 'harness.config.json';
const TODO_FILE = '.audit/hancrafted-monorepo.todo.md';
const DEBT_FILE = '.audit/hancrafted-monorepo.debt.md';
const SUFFIX = '(HCODE-006 [exemption-names-removing-unit])';
const DEBT_SUFFIX = '(HCODE-006 [debt-record-names-open-unit])';
const DEBT_HEADING_RE = /^## (D\d+)\b.*$/gm;
const REMOVING_UNIT_RE = /^- Removing unit:(.*)$/m;
const LEADING_UNITS_RE = /^\s*(U-?\d+(?:[a-z]\d*)?(?:\s*(?:,|and)\s*U-?\d+(?:[a-z]\d*)?)*)(?![A-Za-z0-9])/;
const UNIT_MENTION_RE = /U-?\d+(?:[a-z]\d*)?/g;
const UNIT_ID_RE = /^U-?\d+(?:[a-z]\d*)?$/;

// decision: HCODE-006 §3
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

export default {
  rules: {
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
