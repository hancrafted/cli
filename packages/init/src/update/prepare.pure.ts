import type { HooksPath } from '../detect/facts.types.ts';
import { isFolderPrepare } from '../integrations/husky.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Entry } from './reconcile.types.ts';

const PREPARE_KEY = partKey({ kind: 'json', path: relPath('package.json'), pointer: '/scripts/prepare' });

type Hooks = 'set' | 'unset' | 'owned';

function scriptOf(text: string | undefined): string | undefined {
  if (text === undefined) return undefined;
  const parsed: unknown = JSON.parse(text);
  return typeof parsed === 'string' ? parsed : undefined;
}

function hooksOf(hooksPath: HooksPath | undefined): Hooks {
  if (hooksPath === undefined) return 'unset';
  if (hooksPath.target.kind === 'husky') return 'set';
  return hooksPath.scope === 'inherited' ? 'unset' : 'owned';
}

interface Prepare {
  readonly shipped: string;
  readonly written: boolean;
  readonly current: string | undefined;
}

function prepareOf(entries: readonly Entry[]): Prepare | undefined {
  const entry = entries.find(({ part }) => part.key === PREPARE_KEY);
  if (entry === undefined || !('text' in entry.part.shipped)) return undefined;
  const shipped = scriptOf(entry.part.shipped.text);
  if (shipped === undefined || !isFolderPrepare(shipped)) return undefined;
  const { decision } = entry;
  return {
    shipped,
    written: decision.do === 'create' || decision.do === 'replace',
    current: scriptOf(entry.current),
  };
}

export function prepareDue(entries: readonly Entry[], hooksPath: HooksPath | undefined): boolean {
  const prepare = prepareOf(entries);
  if (prepare === undefined || hooksOf(hooksPath) !== 'unset') return false;
  return prepare.written || (prepare.current !== undefined && isFolderPrepare(prepare.current));
}

export function prepareNotes(entries: readonly Entry[], hooksPath: HooksPath | undefined): string[] {
  const prepare = prepareOf(entries);
  if (prepare?.current === undefined || hooksOf(hooksPath) !== 'unset' || prepareDue(entries, hooksPath)) return [];
  return [
    `note: package.json keeps the prepare script ${JSON.stringify(prepare.current)}, which cannot set git's hooks folder from below the repository root, so the hooks in this folder will not run; set it to ${JSON.stringify(prepare.shipped)} and run npm run prepare`,
  ];
}
