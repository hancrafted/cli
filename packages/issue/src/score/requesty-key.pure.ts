type Variables = Readonly<Record<string, string | undefined>>;

export function requestyKey({ REQUESTY_API_KEY: key = '' }: Variables): string | undefined {
  const trimmed = key.trim();
  return trimmed === '' ? undefined : trimmed;
}

const EXPOSED =
  'REQUESTY_API_KEY is in the environment, and an isolated agent can read the environment of other processes, so no agent starts; unset it and give it only to "issue score labels --jev"';

export const exposedKeyProblem = (variables: Variables): string | undefined =>
  requestyKey(variables) === undefined ? undefined : EXPOSED;
