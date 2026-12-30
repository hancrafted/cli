import type { ProcessResult } from '@hancrafted/kernel';
import type { StandInState } from './stand-in-github.types.ts';

export const UNRESOLVED = 'GraphQL: Could not resolve to an issue or pull request with the number of';

export const NOT_FOUND = 'gh: Not Found (HTTP 404)';

export const ok = (stdout: string): ProcessResult => ({ code: 0, stdout, stderr: '', milliseconds: 1 });

export const refused = (stderr: string): ProcessResult => ({ code: 1, stdout: '', stderr, milliseconds: 1 });

const QUERY_OF_CLOSINGS =
  /^query=query\(.*issue\(number: \$number\).*itemTypes: CLOSED_EVENT.*closer \{ __typename.*closedByPullRequestsReferences\(.*includeClosedPrs: true\)/;

export function closings({ tickets, closings: all, links }: StandInState, words: readonly string[]): ProcessResult {
  const [, owner, , name, , number = '', , query = ''] = words;
  const asked = Number(number.replace('number=', ''));
  if (`${owner} ${name}` !== 'owner=octocat name=tools' || !QUERY_OF_CLOSINGS.test(query)) return refused(NOT_FOUND);
  if (!tickets.has(asked)) return refused(`${UNRESOLVED} ${asked}.`);
  const of = <Item extends { readonly ticket: number }>(items: readonly Item[]) =>
    items.filter(({ ticket: on }) => on === asked).map(({ ticket: _on, ...item }) => item);
  const issue = { timelineItems: { nodes: of(all) }, closedByPullRequestsReferences: { nodes: of(links) } };
  return ok(JSON.stringify({ data: { repository: { issue } } }));
}
