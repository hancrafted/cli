import type { ProcessResult } from '@hancrafted/kernel';

const NOT_SIGNED_IN_CODE = 4;

const SIGN_IN_HINT = 'gh auth login';

const NO_SUCH_TICKET = 'Could not resolve to an';

const CLEAR_REFUSAL =
  /HTTP 4(?!08)\d\d|'.+' not found|GraphQL: .*(?:Resource not accessible by|does not have the correct permissions|Could not resolve to)/;

const PERHAPS_CARRIED_OUT = 'Something went wrong';

interface Asked {
  readonly id: string;
  readonly repository: string;
  readonly limitSeconds: number;
}

const notSignedIn = ({ code, stderr }: ProcessResult): boolean =>
  code === NOT_SIGNED_IN_CODE || stderr.includes(SIGN_IN_HINT);

export const noAnswer = ({ timedOut }: ProcessResult, limitSeconds: number): string | undefined =>
  timedOut === true ? `gh did not answer within ${limitSeconds} seconds` : undefined;

export const isClearRefusal = (result: ProcessResult): boolean =>
  result.timedOut !== true &&
  !result.stderr.includes(PERHAPS_CARRIED_OUT) &&
  (notSignedIn(result) || CLEAR_REFUSAL.test(result.stderr));

export function githubProblem(result: ProcessResult, { id, repository, limitSeconds }: Asked): string | undefined {
  const late = noAnswer(result, limitSeconds);
  if (late !== undefined) return late;
  if (result.code === 0) return undefined;
  if (notSignedIn(result)) return `gh is not signed in: run \`${SIGN_IN_HINT}\``;
  if (result.stderr.includes(NO_SUCH_TICKET)) return `there is no ticket ${id} in ${repository}`;
  return `gh ended with code ${result.code}: ${result.stderr.trim()}`;
}
