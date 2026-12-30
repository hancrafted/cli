import type { ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { eventsFrom } from './github-answer-json.pure.ts';
import { isClearRefusal } from './github-answer.pure.ts';

const ended = (stderr: string, changes: Partial<ProcessResult> = {}): ProcessResult => ({
  ...{ code: 1, stdout: '', stderr, milliseconds: 1 },
  ...changes,
});

describe('success cases', () => {
  it.each([
    ["failed to update https://github.com/octocat/tools/issues/12: 'bug' not found"],
    ['gh: Resource not accessible by personal access token (HTTP 403)'],
    ['HTTP 422: Validation Failed'],
    ['GraphQL: octocat does not have the correct permissions to execute `AddLabelsToLabelable`'],
    ['GraphQL: Resource not accessible by personal access token (addLabelsToLabelable)'],
    ["GraphQL: Could not resolve to a node with the global id of 'LA_1' (addLabelsToLabelable)"],
    ['To get started with GitHub CLI, please run:  gh auth login'],
  ])('takes %j for a clear refusal', (stderr) => {
    // ARRANGE
    const result = ended(stderr);
    // ACT
    const actual = isClearRefusal(result);
    // ASSERT
    expect(actual).toBe(true);
  });

  it('reads the events of every page', () => {
    // ARRANGE
    const happened = (event: string) => ({ event, created_at: '2026-12-30T10:00:00Z' });
    // ACT
    const actual = eventsFrom([[happened('closed')], [happened('reopened')]]);
    // ASSERT
    expect(actual.map(({ kind }) => kind)).toEqual(['closed', 'reopened']);
  });
});

describe('failure cases', () => {
  it.each([
    ['HTTP 502: Bad Gateway (https://api.github.com/graphql)'],
    ['HTTP 408: Request Timeout'],
    ['GraphQL: Something went wrong while executing your query. This may be the result of a timeout'],
    ["GraphQL: We couldn't respond to your request in time. Sorry about that."],
    ['GraphQL: Resource limits for this query exceeded.'],
    ['GraphQL: octocat does not have the correct permissions, Something went wrong while executing your query'],
    ['GraphQL: a message that nobody has seen yet'],
    ['Post "https://api.github.com/graphql": read: connection reset by peer'],
    [''],
  ])('takes %j for no clear refusal, because the write can still land', (stderr) => {
    // ARRANGE
    const result = ended(stderr);
    // ACT
    const actual = isClearRefusal(result);
    // ASSERT
    expect(actual).toBe(false);
  });
});

describe('edge cases', () => {
  it('takes a call that timed out for no clear refusal, whatever it printed', () => {
    // ARRANGE
    const result = ended('HTTP 403', { timedOut: true });
    // ACT
    const actual = isClearRefusal(result);
    // ASSERT
    expect(actual).toBe(false);
  });
});
