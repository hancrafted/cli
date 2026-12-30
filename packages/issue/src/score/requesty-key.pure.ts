type Variables = Readonly<Record<string, string | undefined>>;

export function requestyKey({ REQUESTY_API_KEY: key = '' }: Variables): string | undefined {
  const trimmed = key.trim();
  return trimmed === '' ? undefined : trimmed;
}

export const JEV_KEYCHAIN_SERVICE = 'hancrafted-requesty';

export const MISSING_KEY =
  `--jev needs a key of requesty.ai: the keychain gave no usable one for the service ${JEV_KEYCHAIN_SERVICE}. ` +
  'The entry is missing, empty or holds a space, access was refused or not allowed within a minute, or this is not ' +
  'macOS. When the entry exists, start again and allow the access. Otherwise store it with ' +
  `\`security add-generic-password -U -a "$USER" -s ${JEV_KEYCHAIN_SERVICE} -T "" -w\`, which asks for the key. ` +
  'On another system, give it to this one command in REQUESTY_API_KEY';

const EXPOSED =
  'REQUESTY_API_KEY is in the environment, and an isolated agent can read the environment of other processes, so no agent starts; unset it and give it only to "issue score labels --jev"';

export const exposedKeyProblem = (variables: Variables): string | undefined =>
  requestyKey(variables) === undefined ? undefined : EXPOSED;
