import type { TriageConfig } from '../config/config.types.ts';
import { triageMay } from '../triage/write-right.pure.ts';
import type { Finding } from './finding.types.ts';
import type { MovePlan } from './move.types.ts';

const LEFT_TO_YOU = 'the config leaves this move to you';

interface Given {
  readonly config: TriageConfig;
  readonly finding: Pick<Finding, 'state' | 'conclusion'>;
  readonly held?: string;
  readonly closedBefore: boolean;
  readonly unreadable: boolean;
  readonly publishable: boolean;
}

type Refusal = readonly [(given: Given) => boolean, (given: Given) => string];

const closes = ({ config, finding }: Given): boolean => config.states[finding.state]?.closes !== undefined;

const REFUSALS: readonly Refusal[] = [
  [({ unreadable }) => unreadable, () => 'a record of the earlier runs cannot be read'],
  [(given) => closes(given) && given.closedBefore, () => 'triage closed this ticket before, and never closes it again'],
  [({ held }) => held !== undefined, ({ held = '' }) => held],
  [
    ({ finding, publishable }) => finding.conclusion === 'ready' && !publishable,
    () => 'the check cannot be shown here, because the author of the ticket has no write access',
  ],
];

export function partOfMove({ parts }: TriageConfig, state: string): string | undefined {
  return Object.keys(parts).find((name) => parts[name]?.moves?.includes(state) === true);
}

export function movePlan(given: Given): MovePlan {
  const { config, finding } = given;
  const { state: to, conclusion: when } = finding;
  const part = config.parts[partOfMove(config, to) ?? ''];
  const shown = (why: string): MovePlan => ({ kind: 'shown', to, why });
  if (part === undefined || triageMay(config, part, { kind: 'move', to }) !== 'write') return shown(LEFT_TO_YOU);
  const refusal = REFUSALS.find(([applies]) => applies(given));
  return refusal === undefined ? { kind: 'move', to, when } : shown(refusal[1](given));
}
