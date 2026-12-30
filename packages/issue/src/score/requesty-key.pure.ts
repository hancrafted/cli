type Variables = Readonly<Record<string, string | undefined>>;

export function requestyKey({ REQUESTY_API_KEY: key = '' }: Variables): string | undefined {
  const trimmed = key.trim();
  return trimmed === '' ? undefined : trimmed;
}

export const JEV_KEYCHAIN_SERVICE = 'hancrafted-requesty';

export const MISSING_KEY =
  `--jev needs a key of requesty.ai: the keychain gave none for the service ${JEV_KEYCHAIN_SERVICE}, ` +
  'because the entry is missing or empty, access was refused or this is not macOS. Store it with ' +
  `\`security add-generic-password -U -a "$USER" -s ${JEV_KEYCHAIN_SERVICE} -T "" -w\`, which asks for the key. ` +
  'On another system, give it to this one command in REQUESTY_API_KEY';

const EXPOSED =
  'REQUESTY_API_KEY is in the environment, and an isolated agent can read the environment of other processes, so no agent starts; unset it and give it only to "issue score labels --jev"';

export const exposedKeyProblem = (variables: Variables): string | undefined =>
  requestyKey(variables) === undefined ? undefined : EXPOSED;
