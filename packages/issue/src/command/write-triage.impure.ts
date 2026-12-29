import type { Proposal } from '../triage/proposal.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import { changesSince } from '../triage/changes.pure.ts';
import { commentText } from '../triage/comment.pure.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { planLabels } from '../triage/label-plan.pure.ts';
import type { Written } from '../triage/write.types.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { Writes } from './issue-command.types.ts';

export const TOO_LONG = 'longer than 10 minutes';

interface Write {
  readonly tracker: Tracker;
  readonly config: TriageConfig;
  readonly ticket: Ticket;
  readonly proposal: Proposal;
  readonly setBefore: readonly string[];
  readonly agent: string;
  readonly model: string | null;
  overTime(): boolean;
}

const NOTHING: Written = { labels: [] };

async function missingLabels(tracker: Tracker, add: readonly string[]): Promise<readonly string[]> {
  if (add.length === 0) return [];
  const known = await tracker.labels();
  return add.filter((label) => !hasLabel(known, label));
}

const missingReason = (label: string): string =>
  `the repository has no label ${JSON.stringify(label)}: create it with \`gh label create\``;

interface Ready {
  readonly body: string | undefined;
  readonly add: readonly string[];
}

async function send(write: Write, { body, add }: Ready): Promise<Pick<Writes, 'written' | 'reasons'>> {
  const { tracker, ticket } = write;
  let written = NOTHING;
  try {
    if (body !== undefined) {
      const { action, ownComments } = await tracker.comment(ticket.id, body);
      written = { ...written, comment: action, ownComments };
    }
    if (add.length > 0) {
      await tracker.addLabels(ticket.id, add);
      written = { ...written, labels: add };
    }
    return { written, reasons: [] };
  } catch (error) {
    return { written, reasons: [`write: ${error instanceof Error ? error.message : String(error)}`] };
  }
}

async function written(write: Write): Promise<Writes> {
  const { tracker, config, ticket, proposal, setBefore } = write;
  const now = await tracker.read(ticket.id);
  const changes = changesSince(ticket, now, config);
  if (changes.length > 0) return { kind: 'dropped', reasons: changes, written: NOTHING };
  const plan = planLabels(config, { proposal, labels: now.labels, setBefore });
  const missing = await missingLabels(tracker, plan.add);
  if (write.overTime()) return { kind: 'failed', reasons: [TOO_LONG], written: NOTHING };
  const body = config.writes.comment
    ? commentText({ proposal, plan, missing, agent: write.agent, model: write.model })
    : undefined;
  const sent = await send(write, { body, add: missing.length === 0 ? plan.add : [] });
  const reasons = [...sent.reasons, ...missing.map(missingReason)];
  return { kind: reasons.length === 0 ? 'triaged' : 'failed', reasons, written: sent.written, plan, missing };
}

export async function writeTriage(write: Write): Promise<Writes> {
  try {
    return await written(write);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { kind: 'failed', reasons: [`write: ${reason}`], written: NOTHING };
  }
}
