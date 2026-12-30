import type { TriageConfig } from '../config/config.types.ts';
import type { PartVerdict } from '../record/verdict.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { labelsOfField } from '../triage/field-labels.pure.ts';

export function withLabelActs(
  { fields, parts }: TriageConfig,
  verdicts: readonly PartVerdict[],
  events: readonly TicketEvent[],
): readonly PartVerdict[] {
  const newest = (part: string): number | undefined => {
    const own = (parts[part]?.fields ?? []).flatMap((name) => fields[name] ?? []);
    return events.findLast(
      ({ label }) => label !== undefined && own.some((each) => labelsOfField(each, [label]).length > 0),
    )?.at;
  };
  return verdicts.map((each) => {
    const actedAt = newest(each.part);
    return actedAt === undefined ? each : { ...each, actedAt };
  });
}
