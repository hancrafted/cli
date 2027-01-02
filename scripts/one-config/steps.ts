type Values = Readonly<Record<string, unknown>>;

const SHARED_KEYS = ['name', 'lane', 'outputs', 'showOutput'];
const LAST_SHIPPED_PHASE: Readonly<Record<string, number>> = { commit: 2, all: 2, push: 4, static: 2, build: 0 };
const PHASES_OF_A_BUILD: Readonly<Record<string, number>> = { push: 2, build: 2 };

const isRecord = (value: unknown): value is Values =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const present = (values: Values): Values =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));

const sameIn = (key: string, entries: readonly Values[]): boolean =>
  entries.every((entry) => JSON.stringify(entry[key]) === JSON.stringify(entries[0][key]));

const plansOf = ({ plans = ['all', 'push'] }: Values): readonly string[] => plans as readonly string[];

const argsOf = ({ args = [] }: Values): readonly unknown[] => args as readonly unknown[];

function withPhases(entries: readonly Values[], hasBuild: boolean): Values[] {
  const last = new Map<string, number>();
  return entries.map((entry) => {
    const phases = plansOf(entry).map((plan) => {
      const shipped = (LAST_SHIPPED_PHASE[plan] ?? 1) + (hasBuild ? (PHASES_OF_A_BUILD[plan] ?? 0) : 0);
      const phase = Number(entry.phase ?? Math.max(shipped, last.get(plan) ?? 1));
      last.set(plan, Math.max(phase, last.get(plan) ?? 1));
      return phase;
    });
    return { ...entry, phases };
  });
}

const behindEnv = (entry: Values): Values =>
  entry.command === 'env' ? entry : { ...entry, command: 'env', args: [entry.command, ...argsOf(entry)] };

function oneStep(entries: readonly Values[]): Values {
  const steps = sameIn('command', entries) ? entries : entries.map(behindEnv);
  const { command, lane = 'code', outputs: outputFiles, showOutput } = steps[0];
  const runsIn = steps.flatMap((step) =>
    plansOf(step).map((plan, index) => {
      const phase = (step.phases as readonly number[])[index];
      return present({ plan, phase, args: sameIn('args', [steps[0], step]) ? undefined : argsOf(step) });
    }),
  );
  const args = argsOf(steps[0]);
  return present({ command, args: args.length === 0 ? undefined : args, lane, runsIn, outputFiles, showOutput });
}

export function stepsFrom(old: unknown, { buildScript }: Values): unknown {
  if (!Array.isArray(old) || !old.every(isRecord)) return old;
  if (old.length === 0) return undefined;
  const steps = new Map<string, Values[]>();
  for (const entry of withPhases(old, typeof buildScript === 'string')) {
    const name = String(entry.name);
    const earlier = steps.get(name) ?? [];
    const entries = [...earlier, entry];
    if (!SHARED_KEYS.every((key) => sameIn(key, entries))) throw new Error(`two steps are called ${name}`);
    steps.delete(name);
    steps.set(name, entries);
  }
  return Object.fromEntries([...steps].map(([name, entries]) => [name, oneStep(entries)]));
}
