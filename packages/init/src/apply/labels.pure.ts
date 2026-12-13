import type { Label } from '../plan/plan.types.ts';

const quote = (value: string): string => JSON.stringify(value);

function labelCommand(label: Label): string {
  return `gh label create ${quote(label.name)} --color ${label.color} --description ${quote(label.description)}`;
}

export function missingLabels(wanted: readonly Label[], existing: readonly string[]): Label[] {
  const have = new Set(existing.map((name) => name.toLowerCase()));
  return wanted.filter((label) => !have.has(label.name.toLowerCase()));
}

export function labelFollowUps(pending: readonly Label[]): string[] {
  if (pending.length === 0) return [];
  return [
    'Could not create the issue-tracker labels with gh (not authenticated, or no GitHub remote). ' +
      `Run these commands in the project:\n${pending.map(labelCommand).join('\n')}`,
  ];
}
