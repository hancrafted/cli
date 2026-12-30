import type { TriageConfig } from '../config/config.types.ts';
import { hasLabel, labelsOfChoices, labelsOfField } from '../triage/field-labels.pure.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import type { Facts } from './conclude.types.ts';
import type { Evidence } from './evidence.types.ts';
import type { Finding } from './finding.types.ts';

const TYPE = 'type';

const BUG = 'bug';

const SECURITY = 'security';

interface Given {
  readonly config: TriageConfig;
  readonly proposal: Proposal;
  readonly labels: readonly string[];
  readonly evidence: Evidence;
  readonly check: Finding['check']['result'];
  readonly gone: Finding['gone']['result'];
}

function isBug({ config, proposal, labels }: Given): boolean {
  const field = config.fields[TYPE];
  const choices = proposal.fields[TYPE] ?? [];
  if (field === undefined || !choices.some(({ value }) => value === BUG)) return false;
  const proposed = labelsOfChoices(field, choices);
  return labelsOfField(field, labels).every((label) => hasLabel(proposed, label));
}

const securityLabels = ({ fields }: TriageConfig): readonly string[] => [
  SECURITY,
  ...Object.values(fields).map(({ labelPrefix = '' }) => `${labelPrefix}${SECURITY}`),
];

const isSecurity = ({ config, proposal, labels }: Given): boolean =>
  securityLabels(config).some((label) => hasLabel(labels, label)) ||
  Object.values(proposal.fields).some((choices) => choices.some(({ value }) => value === SECURITY));

export function factsOf(given: Given): Facts {
  const { evidence, check, gone } = given;
  return {
    check,
    gone,
    bug: isBug(given),
    wanted: evidence.wanted !== undefined,
    contradiction: evidence.contradiction !== undefined,
    easyToRevert: evidence.revert.easy,
    security: isSecurity(given),
  };
}
