import type { TriageConfig } from '../config/config.types.ts';
import type { PartVerdict } from '../record/verdict.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { LAG_OF_AN_EVENT } from '../ticket/lag.pure.ts';
import { labelsOfField } from '../triage/field-labels.pure.ts';

interface LabelEvents {
  readonly events: readonly TicketEvent[];
  readonly own: ReadonlySet<TicketEvent>;
  readonly whileWaiting: readonly PartVerdict[];
}

const overruledFields = ({ fields = {} }: PartVerdict): readonly string[] =>
  Object.keys(fields).filter((name) => fields[name] === 'overruled');

function isOverruledByLabels(verdict: PartVerdict, whileWaiting: readonly PartVerdict[]): boolean {
  const waiting = whileWaiting.find(({ decision }) => decision === verdict.decision);
  const already = waiting === undefined ? [] : overruledFields(waiting);
  return verdict.verdict === 'overruled' && overruledFields(verdict).every((name) => already.includes(name));
}

export function withLabelActs(
  { fields, parts }: TriageConfig,
  verdicts: readonly PartVerdict[],
  { events, own, whileWaiting }: LabelEvents,
): readonly PartVerdict[] {
  const eventsOf = (part: string): readonly TicketEvent[] => {
    const ofPart = (parts[part]?.fields ?? []).flatMap((name) => fields[name] ?? []);
    return events.filter(
      ({ label }) => label !== undefined && ofPart.some((each) => labelsOfField(each, [label]).length > 0),
    );
  };
  return verdicts.map((each) => {
    const all = eventsOf(each.part);
    const setLater = (event: TicketEvent): boolean =>
      own.has(event) && event.at > Date.parse(each.time) + LAG_OF_AN_EVENT;
    const byPeople = isOverruledByLabels(each, whileWaiting) ? all.filter((event) => !setLater(event)) : all;
    const newest = byPeople.at(-1) ?? all.at(-1);
    return newest === undefined ? each : { ...each, actedAt: newest.at };
  });
}
