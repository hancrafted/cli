import type { FieldConfig } from '../config/config.types.ts';
import type { TicketText } from '../ticket/ticket.types.ts';
import { triageMessage, withoutFrontmatter } from '../triage/message.pure.ts';

interface Parts {
  readonly skill: string;
  readonly evidenceSkill: string;
  readonly fields: Readonly<Record<string, FieldConfig>>;
  readonly decisions: readonly string[];
  readonly ticket: TicketText;
}

export function evidenceMessage({ skill, evidenceSkill, fields, decisions, ticket }: Parts): string {
  const whole = [
    skill,
    withoutFrontmatter(evidenceSkill),
    '## Documents that hold decisions',
    '',
    'The next line is the patterns of their paths as one JSON value.',
    JSON.stringify(decisions),
  ].join('\n');
  return triageMessage({ skill: whole, fields, ticket });
}
