import type { ProcessResult } from '@hancrafted/kernel';

const NOT_SIGNED_IN_CODE = 4;

const SIGN_IN_HINT = 'gh auth login';

const NO_SUCH_TICKET = 'Could not resolve to an';

interface Asked {
  readonly id: string;
  readonly repository: string;
  readonly limitSeconds: number;
}

const notSignedIn = ({ code, stderr }: ProcessResult): boolean =>
  code === NOT_SIGNED_IN_CODE || stderr.includes(SIGN_IN_HINT);

export function githubProblem(result: ProcessResult, { id, repository, limitSeconds }: Asked): string | undefined {
  if (result.timedOut === true) return `gh did not answer within ${limitSeconds} seconds`;
  if (result.code === 0) return undefined;
  if (notSignedIn(result)) return `gh is not signed in: run \`${SIGN_IN_HINT}\``;
  if (result.stderr.includes(NO_SUCH_TICKET)) return `there is no ticket ${id} in ${repository}`;
  return `gh ended with code ${result.code}: ${result.stderr.trim()}`;
}
