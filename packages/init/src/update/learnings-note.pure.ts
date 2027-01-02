import { CONFIG_FILE } from '../config/config-choices.pure.ts';
import type { InitConfig } from '../config/init-config.types.ts';
import { LEARNINGS_FIELD_RULES, LEARNINGS_HEADING_RULES } from '../integrations/learnings-rules.pure.ts';
import { LEARNINGS_STORE } from '../integrations/skills.pure.ts';
import type { Answers } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Entry } from './reconcile.types.ts';

const CHECK_DOCS = partKey({ kind: 'json', path: relPath('package.json'), pointer: '/scripts/check:docs' });
const WRITES: ReadonlySet<string> = new Set(['create', 'replace']);
const STORE_FOLDERS = ['records', 'failure-modes'].map((name) => `${LEARNINGS_STORE}/${name}/`);

const LINES = `markdown:\n  frontmatter:\n    rules:\n${LEARNINGS_FIELD_RULES}${LEARNINGS_HEADING_RULES}`;

interface Setting {
  readonly answers: Answers;
  readonly config: InitConfig;
}

export function learningsNotes(entries: readonly Entry[], { answers, config }: Setting): string[] {
  const { governedFolders } = config;
  const governsTheStore = STORE_FOLDERS.every((folder) => governedFolders?.includes(folder));
  const isChosen = has({ answers }, 'markdown') && has({ answers }, 'skills');
  const setsTheCheck = entries.some(({ part, decision }) => part.key === CHECK_DOCS && WRITES.has(decision.do));
  if (governedFolders === undefined || governsTheStore || !isChosen || !setsTheCheck) return [];
  return [
    `note: the section markdown of ${CONFIG_FILE} has no rules for ${LEARNINGS_STORE}/, so check:docs does not read what the skill learnings writes there. Add these lines to the keys of the same name:\n${LINES.trimEnd()}`,
  ];
}
