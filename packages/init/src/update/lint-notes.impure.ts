import { lintNotes, planPacks } from '@hancrafted/adr/contract';
import type { Assets } from '@hancrafted/kernel';

import type { Answers } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { planEdits } from './edits.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Entry } from './reconcile.types.ts';
import type { CommandName } from './report.types.ts';

const LINT_CONFIG = '.oxlintrc.json';

interface Asked {
  readonly command: CommandName;
  readonly answers: Answers;
  readonly assets: Assets;
}

interface Written {
  readonly entries: readonly Entry[];
  readonly textOf: (path: string) => string | undefined;
}

const awaitsAnswer = ({ part, decision }: Entry): boolean =>
  decision.do === 'conflict' && pathOf(part.locator) === LINT_CONFIG;

export function codeRuleNotes({ command, answers, assets }: Asked, { entries, textOf }: Written): string[] {
  const isAsked = has({ answers }, 'archgate') && (command === 'update' || has({ answers }, 'oxlint'));
  if (!isAsked || entries.some(awaitsAnswer)) return [];
  const { files } = planEdits(entries, textOf);
  const { selected } = planPacks(assets, answers.archgate?.packs ?? []);
  return lintNotes(selected, (path) => (files.has(path) ? files.get(path) : textOf(path)));
}
