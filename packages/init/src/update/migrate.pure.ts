import type { IntegrationId } from '../plan/plan.types.ts';
import type { Declared } from './choices.types.ts';
import type { Migration } from './migrate.types.ts';

export const NIGHTLY_FILE = '.github/workflows/nightly.yml';

export function migrateChoices(declared: Declared, { nightlyWritten }: { nightlyWritten: boolean }): Migration {
  const { integrations } = declared;
  if (integrations === undefined || !integrations.includes('github-ci') || integrations.includes('nightly')) {
    return { declared, lines: [] };
  }
  if (!nightlyWritten) return { declared, lines: [] };
  const at = integrations.indexOf('github-ci') + 1;
  const next: IntegrationId[] = [...integrations.slice(0, at), 'nightly', ...integrations.slice(at)];
  return {
    declared: { ...declared, integrations: next },
    lines: [`migrated integrations: added nightly, which github-ci wrote as ${NIGHTLY_FILE} before the split`],
  };
}
