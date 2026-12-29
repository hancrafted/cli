import type { Hash } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Basis, Decision } from './decision.types.ts';

interface Given {
  readonly hash: Hash;
  readonly config: TriageConfig;
  readonly skill: string;
  readonly agent: string;
  readonly model?: string;
  readonly effort?: string;
}

const ticketText = ({ title, body, comments }: Ticket): string =>
  JSON.stringify([title, body, comments.map(({ author, text }) => [author, text])]);

export function basisOf({ hash, config, skill, agent, model, effort }: Given, ticket: Ticket): Basis {
  return {
    textHash: hash.sha256(ticketText(ticket)),
    agent,
    model: model ?? null,
    effort: effort ?? null,
    skillHash: hash.sha256(skill),
    configHash: hash.sha256(JSON.stringify(config)),
  };
}

const BASIS_KEYS = ['textHash', 'agent', 'model', 'effort', 'skillHash', 'configHash'] as const;

export const triagedBefore = (
  decisions: readonly Decision[],
  wanted: Basis & { readonly ticket: string; readonly write: boolean },
): boolean =>
  decisions.some(
    (decision) =>
      decision.kind === 'triaged' &&
      decision.ticket === wanted.ticket &&
      (decision.write || !wanted.write) &&
      BASIS_KEYS.every((key) => decision[key] === wanted[key]),
  );

export const labelsSetBefore = (decisions: readonly Decision[], ticket: string): readonly string[] => [
  ...new Set(decisions.filter((each) => each.ticket === ticket).flatMap((each) => each.written.labels)),
];
