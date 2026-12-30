import type { TriageConfig } from '../config/config.types.ts';
import { isRecord } from '../config/shape.pure.ts';
import type { TicketText } from '../ticket/ticket.types.ts';
import { refusedAnswer } from '../triage/judge-run.pure.ts';
import { validateProposal } from '../triage/validate.pure.ts';
import type { CitedFiles } from './evidence.types.ts';
import type { Offered } from './investigate.types.ts';
import { validateEvidence } from './validate-evidence.pure.ts';

interface Answered {
  readonly object: unknown;
  readonly unclosed: boolean;
  readonly config: TriageConfig;
  readonly ticket: TicketText;
  readonly files: CitedFiles;
}

export const evidenceIn = (object: unknown): unknown => (isRecord(object) ? object.evidence : undefined);

function labelsIn(object: unknown): unknown {
  if (!isRecord(object)) return object;
  const { evidence: _evidence, ...rest } = object;
  return rest;
}

export function judgeOffer({ object, unclosed, config, ticket, files }: Answered): Offered {
  const labels = validateProposal(labelsIn(object), config, ticket);
  const evidence = validateEvidence(evidenceIn(object), ticket, files);
  if (labels.kind === 'accepted' && evidence.kind === 'accepted') {
    return { kind: 'offered', proposal: labels.proposal, evidence: evidence.evidence };
  }
  const problems = [labels, evidence].flatMap((each) => (each.kind === 'refused' ? each.problems : []));
  return refusedAnswer(problems, unclosed);
}
