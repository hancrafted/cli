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
  readonly strangers: boolean;
}

type Refusal = readonly [(given: Given) => boolean, string];

const closes = ({ config, finding }: Given): boolean => config.states[finding.state]?.closes !== undefined;

const REFUSALS: readonly Refusal[] = [
  [({ unreadable }) => unreadable, 'a record of the earlier runs cannot be read'],
  [(given) => closes(given) && given.closedBefore, 'triage closed this ticket before, and never closes it again'],
  [({ strangers }) => strangers, 'the ticket or a comment on it is by somebody without write access'],
  [({ config }) => !config.writes.comment, 'the config switches comments off, and a move needs its evidence in one'],
];

export function partOfMove({ parts }: TriageConfig, state: string): string | undefined {
  return Object.keys(parts).find((name) => parts[name]?.moves?.includes(state) === true);
}

export const shownOnly = (to: string, ...why: readonly string[]): MovePlan => ({ kind: 'shown', to, why });

export function movePlan(given: Given): MovePlan {
  const { config, finding, held } = given;
  const { state: to, conclusion: when } = finding;
  const part = config.parts[partOfMove(config, to) ?? ''];
  if (part === undefined || triageMay(config, part, { kind: 'move', to }) !== 'write')
    return shownOnly(to, LEFT_TO_YOU);
  const why = REFUSALS.filter(([applies]) => applies(given)).map(([, reason]) => reason);
  const all = held === undefined ? why : [...why, held];
  return all.length === 0 ? { kind: 'move', to, when } : shownOnly(to, ...all);
}
