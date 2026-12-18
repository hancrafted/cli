import { LEARNINGS_CHECK } from '../integrations/skills.pure.ts';
import type { IntegrationId } from '../plan/plan.types.ts';
import type { Declared } from './choices.types.ts';
import type { Digester } from './digest.types.ts';
import type { Manifest } from './manifest.types.ts';
import type { PartKey } from './part.types.ts';
import type { Migration, Observed } from './migrate.types.ts';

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

const DOCS_SCRIPT = 'json:package.json#/scripts/check:docs' as PartKey;

const DRIVE_APPEND = ` && ${LEARNINGS_CHECK}`;

function withoutDriveAppend(current: string | undefined): string | undefined {
  if (current === undefined) return undefined;
  const script: unknown = JSON.parse(current);
  if (typeof script !== 'string' || !script.endsWith(DRIVE_APPEND)) return undefined;
  return JSON.stringify(script.slice(0, -DRIVE_APPEND.length));
}

export function adoptDriveAppend(
  manifest: Manifest,
  currents: ReadonlyMap<string, string | undefined>,
  digest: Digester,
): Manifest {
  const recorded = manifest.parts[DOCS_SCRIPT];
  const current = currents.get(DOCS_SCRIPT);
  if (recorded === undefined || recorded.policy === 'kept' || current === undefined) return manifest;
  const before = withoutDriveAppend(current);
  if (before === undefined || digest(before) !== recorded.digest) return manifest;
  return { ...manifest, parts: { ...manifest.parts, [DOCS_SCRIPT]: { ...recorded, digest: digest(current) } } };
}

interface UnrecordedRange {
  readonly key: PartKey;
  readonly text: string;
  readonly writtenWith: PartKey;
}

const UNRECORDED_DEV_DEPENDENCY_RANGES: readonly UnrecordedRange[] = [
  {
    key: 'json:package.json#/devDependencies/promptfoo' as PartKey,
    text: '"~0.127.0"',
    writtenWith: 'json:package.json#/scripts/eval' as PartKey,
  },
];

const DEV_DEPENDENCY = 'json:package.json#/devDependencies/';

const recordsDevDependency = ({ parts }: Manifest): boolean =>
  Object.keys(parts).some((key) => key.startsWith(DEV_DEPENDENCY));

export function adoptUnrecordedDevDependencies(
  owned: Manifest,
  onDisk: Manifest | undefined,
  { currents, digest }: Observed,
): Manifest {
  if (onDisk === undefined || recordsDevDependency(onDisk)) return owned;
  const adopted = UNRECORDED_DEV_DEPENDENCY_RANGES.filter(
    ({ key, text, writtenWith }) => onDisk.parts[writtenWith]?.policy === 'tool' && currents.get(key) === text,
  );
  if (adopted.length === 0) return owned;
  const records = adopted.map(({ key, text }) => [key, { policy: 'tool', digest: digest(text) }] as const);
  return { ...owned, parts: { ...owned.parts, ...Object.fromEntries(records) } };
}
