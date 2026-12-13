export interface PassStamp {
  commit: string;
  inputs: string;
  steps: string[];
}

export interface InputHash {
  name: string;
  hash: string;
}

export const STAMP_PATH = 'hancrafted/push-stamp.json';

export const STAMPED_INPUTS: readonly string[] = [
  'harness.config.json',
  'package.json',
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lock',
  'bun.lockb',
];

export function inputsFingerprint(hashes: readonly InputHash[]): string {
  return hashes.map(({ name, hash }) => `${hash} ${name}`).join('\n');
}

export function encodeStamp(stamp: PassStamp): string {
  return `${JSON.stringify(stamp)}\n`;
}

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value !== '';

const isStepList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((step) => isNonEmptyString(step));

export function parseStamp(text: string): PassStamp | undefined {
  try {
    const { commit, inputs, steps } = JSON.parse(text) as Partial<Record<keyof PassStamp, unknown>>;
    const valid = isNonEmptyString(commit) && isNonEmptyString(inputs) && isStepList(steps);
    return valid ? { commit, inputs, steps } : undefined;
  } catch {
    return undefined;
  }
}

export interface PushToCover {
  commits: readonly string[];
  inputs: string;
  steps: readonly string[];
}

export function stampCovers(stamp: PassStamp | undefined, push: PushToCover): boolean {
  if (stamp === undefined || stamp.inputs === '' || stamp.inputs !== push.inputs) return false;
  if (!push.steps.every((step) => stamp.steps.includes(step))) return false;
  return push.commits.length > 0 && push.commits.every((commit) => commit === stamp.commit);
}
