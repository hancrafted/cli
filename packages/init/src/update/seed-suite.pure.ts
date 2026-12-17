import type { Answers } from '../plan/plan.types.ts';
import { pathOf } from './locator.pure.ts';
import { reconcile } from './reconcile.pure.ts';
import type { Entry, Reconciling } from './reconcile.types.ts';
import type { ReconciledSuites } from './seed-suite.types.ts';

const SUITE_FOLDER = 'evals/skills/example';

const isMember = ({ part }: Entry): boolean =>
  part.policy === 'seed' &&
  'text' in part.shipped &&
  part.locator.kind === 'file' &&
  part.locator.path.startsWith(`${SUITE_FOLDER}/`);

function notesOf(held: readonly Entry[], fresh: number, evl: boolean): string[] {
  if (held.every(({ current }) => current === undefined)) return [];
  const offered = held.filter(({ decision }) => decision.do === 'offer').map(({ part }) => pathOf(part.locator));
  const next = held.some(({ decision }) => decision.do === 'leave')
    ? 'A file was edited or removed. Update the suite manually.'
    : `Run hancrafted update --force=${offered.join(',')} to upgrade the suite.`;
  const line = `Kept ${SUITE_FOLDER} unchanged and deferred ${fresh} new files. ${next}`;
  return [evl ? `warning: ${line} Check the grader examples against EVL-004.` : `update: ${line}`];
}

export function reconcileSuites(inputs: Reconciling, answers: Answers): ReconciledSuites {
  const entries = reconcile(inputs);
  const suite = entries.filter(isMember);
  const fresh = suite.filter(({ decision }) => decision.do === 'create');
  const blocked = suite.some(({ decision }) => decision.do === 'offer' || decision.do === 'leave');
  if (!fresh.length || !blocked) return { entries, notes: [] };

  const parts = suite.filter(({ decision }) => decision.do !== 'create').map(({ part }) => part);
  const held = reconcile({ ...inputs, parts, force: { kind: 'off' } });
  const byKey = new Map(held.map((entry) => [entry.part.key, entry]));
  return {
    entries: entries.flatMap((entry) => (isMember(entry) ? (byKey.get(entry.part.key) ?? []) : entry)),
    notes: notesOf(held, fresh.length, answers.archgate?.packs.includes('evl') === true),
  };
}
