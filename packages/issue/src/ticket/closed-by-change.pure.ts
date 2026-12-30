import { filledText, isRecord, listOf, objectOf, ticketNumber } from '../config/shape.pure.ts';
import type { ShapeCheck } from '../config/shape.types.ts';
import type { Change, TicketEvent } from './tracker.types.ts';

export const CLOSINGS_QUERY = [
  'query($owner: String!, $name: String!, $number: Int!) {',
  'repository(owner: $owner, name: $name) { issue(number: $number) {',
  'timelineItems(itemTypes: CLOSED_EVENT, last: 100) { nodes { ... on ClosedEvent { createdAt',
  'closer { __typename ... on PullRequest { number mergedAt } ... on Commit { oid } } } } }',
  'closedByPullRequestsReferences(first: 100, includeClosedPrs: true) { nodes { number mergedAt } }',
  '} } }',
].join(' ');

interface PullRequest {
  readonly number: number;
  readonly mergedAt?: string | null;
}

interface Closing {
  readonly createdAt: string;
  readonly closer?: ({ readonly __typename: string; readonly oid?: string } & Partial<PullRequest>) | null;
}

interface Answer {
  readonly timelineItems: { readonly nodes: readonly Closing[] };
  readonly closedByPullRequestsReferences: { readonly nodes: readonly PullRequest[] };
}

const orNull =
  (check: ShapeCheck): ShapeCheck =>
  (value, path) =>
    value === null ? [] : check(value, path);

const only = (key: string, value: ShapeCheck): ShapeCheck =>
  objectOf({ required: { [key]: value }, othersAllowed: true });

const nodesOf = (item: ShapeCheck): ShapeCheck => only('nodes', listOf(item));

const pullRequest = objectOf({
  required: { number: ticketNumber },
  optional: { mergedAt: orNull(filledText) },
  othersAllowed: true,
});

const closing = objectOf({
  required: { createdAt: filledText },
  optional: { closer: orNull(only('__typename', filledText)) },
  othersAllowed: true,
});

const issueShape = objectOf({
  required: { timelineItems: nodesOf(closing), closedByPullRequestsReferences: nodesOf(pullRequest) },
  othersAllowed: true,
});

const answerShape = only('data', only('repository', only('issue', issueShape)));

const nameOf = ({ number }: Partial<PullRequest>): string => `pull request ${number}`;

function closerOf({ createdAt, closer }: Closing): Change | undefined {
  const at = Date.parse(createdAt);
  if (closer?.__typename === 'PullRequest') return { name: nameOf(closer), at };
  return closer?.__typename === 'Commit' ? { name: `commit ${closer.oid?.slice(0, 7) ?? ''}`, at } : undefined;
}

function mergedBefore(pulls: readonly PullRequest[], closedAt: number): Change | undefined {
  const merged = pulls.flatMap((pull) =>
    typeof pull.mergedAt === 'string' ? [{ name: nameOf(pull), at: Date.parse(pull.mergedAt) }] : [],
  );
  return merged.filter(({ at }) => at <= closedAt).sort((left, right) => right.at - left.at)[0];
}

export function withChanges(events: readonly TicketEvent[], document: unknown): readonly TicketEvent[] {
  const problems = isRecord(document) ? answerShape(document, 'answer') : ['it is no object'];
  if (problems.length > 0) throw new Error(`cannot read the answer of gh: ${problems.join('; ')}`);
  const { issue } = (document as { readonly data: { readonly repository: { readonly issue: Answer } } }).data
    .repository;
  const closings = issue.timelineItems.nodes;
  return events.map((event) => {
    if (event.kind !== 'closed') return event;
    const shown = closings.find(({ createdAt }) => Date.parse(createdAt) === event.at);
    const change =
      (shown === undefined ? undefined : closerOf(shown)) ??
      mergedBefore(issue.closedByPullRequestsReferences.nodes, event.at);
    return change === undefined ? event : { ...event, change };
  });
}
