import { isRecord, present } from './old-values.pure.ts';
import type { Values } from './old-values.types.ts';

const SHARED_KEYS = ['name', 'lane', 'outputs', 'showOutput'];

const sameIn = (key: string, steps: readonly Values[]): boolean =>
  steps.every((step) => JSON.stringify(step[key]) === JSON.stringify(steps[0][key]));

const argsOf = ({ args = [] }: Values): unknown => args;

function behindEnv(step: Values): Values {
  const args = argsOf(step);
  return step.command === 'env' || !Array.isArray(args)
    ? step
    : { ...step, command: 'env', args: [step.command, ...(args as unknown[])] };
}

function positionsOf(step: Values, own: boolean): Values[] {
  const { plans = ['all', 'push'], phase } = step;
  const args = own ? argsOf(step) : undefined;
  return (Array.isArray(plans) ? plans : [plans]).map((plan: unknown) => present({ plan, phase, args }) ?? {});
}

function oneStep(entries: readonly Values[]): Values {
  const steps = sameIn('command', entries) ? entries : entries.map(behindEnv);
  const [first] = steps;
  const { command, lane = 'code', outputs: outputFiles, showOutput } = first;
  const ownArgs = !sameIn('args', steps);
  const runsIn = steps.flatMap((step) => positionsOf(step, ownArgs));
  return present({ command, args: argsOf(first), lane, runsIn, outputFiles, showOutput }) ?? {};
}

const mayMerge = (one: Values, other: Values): boolean => SHARED_KEYS.every((key) => sameIn(key, [one, other]));

function grouped(entries: readonly Values[]): Values[][] {
  const groups: Values[][] = [];
  for (const entry of entries) {
    const group = groups.find(([first]) => mayMerge(first, entry));
    if (group === undefined) groups.push([entry]);
    else group.push(entry);
  }
  return groups;
}

export function stepsFrom(old: unknown): unknown {
  if (!Array.isArray(old) || !old.every(isRecord)) return old;
  const steps = new Map<string, Values>();
  for (const group of grouped(old)) {
    const name = String(group[0].name);
    const taken = [...steps.keys()].filter((id) => id === name || id.startsWith(`${name}#`)).length;
    steps.set(taken === 0 ? name : `${name}#${taken + 1}`, oneStep(group));
  }
  return Object.fromEntries(steps);
}
