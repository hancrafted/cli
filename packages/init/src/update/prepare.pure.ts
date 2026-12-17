import type { HooksPath } from '../detect/facts.types.ts';
import { isFolderPrepare } from '../integrations/husky.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { PreparePlan, PrepareState } from './prepare.types.ts';
import type { Entry } from './reconcile.types.ts';

const PREPARE_KEY = partKey({ kind: 'json', path: relPath('package.json'), pointer: '/scripts/prepare' });

function scriptOf(text: string | undefined): string | undefined {
  if (text === undefined) return undefined;
  const parsed: unknown = JSON.parse(text);
  return typeof parsed === 'string' ? parsed : undefined;
}

function hooksFree(hooksPath: HooksPath | undefined): boolean {
  if (hooksPath === undefined) return true;
  return hooksPath.target.kind !== 'husky' && hooksPath.scope === 'inherited';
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

const NONE: PreparePlan = { effects: [], notes: [] };

function keptNote(prepare: Prepare): string {
  const shipped = JSON.stringify(prepare.shipped);
  if (prepare.current === undefined) {
    return `note: package.json has no prepare script, so the hooks in this folder will not run; set it to ${shipped} and run npm run prepare`;
  }
  return `note: package.json keeps the prepare script ${JSON.stringify(prepare.current)}, which cannot set git's hooks folder from below the repository root, so the hooks in this folder will not run; set it to ${shipped} and run npm run prepare`;
}

const isDue = (prepare: Prepare): boolean =>
  prepare.written || (prepare.current !== undefined && isFolderPrepare(prepare.current));

const writes = (entries: readonly Entry[]): boolean =>
  entries.some(({ decision }) => decision.do === 'create' || decision.do === 'replace' || decision.do === 'delete');

function heldBack(entries: readonly Entry[], { folder, huskyOff, check }: PrepareState): string | undefined {
  if (huskyOff) {
    return `note: hooks are not installed in ${folder} because HUSKY=0 is set; run npm run prepare there`;
  }
  if (check && !writes(entries)) return `note: hooks are not installed in ${folder}; run npm run prepare there`;
  return undefined;
}

export function preparePlan(entries: readonly Entry[], state: PrepareState): PreparePlan {
  const prepare = prepareOf(entries);
  if (prepare === undefined || !hooksFree(state.hooksPath)) return NONE;
  if (!isDue(prepare)) return { effects: [], notes: [keptNote(prepare)] };
  const note = heldBack(entries, state);
  if (note !== undefined) return { effects: [], notes: [note] };
  return { effects: [{ kind: 'prepare', folder: state.folder }], notes: [] };
}

export function prepareScriptMissing(entries: readonly Entry[]): boolean {
  const prepare = prepareOf(entries);
  return prepare !== undefined && !prepare.written && prepare.current === undefined;
}

export function prepareStillOffNote(folder: string): string {
  return `note: npm run prepare ran, but core.hooksPath is still not ${folder}/.husky/_, so the hooks in ${folder} will not run; fix what stopped it and run npm run prepare there`;
}
