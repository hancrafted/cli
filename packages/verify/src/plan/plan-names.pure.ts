export const PLAN_NAMES = [
  'quick',
  'commit',
  'all',
  'push',
  'static',
  'unit',
  'slow',
  'nightly',
  'build',
  'acceptance',
] as const;

export const PLAN_OF_HOOK = { 'pre-commit': 'commit', 'pre-push': 'push' } as const;
