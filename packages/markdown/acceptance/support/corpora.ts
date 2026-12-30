import { MARKDOWN_CONFIG_FILE } from '../../../../tooling/suites/acceptance/support/hancrafted.ts';
import { repositoryWith } from './markdown.ts';

export const TYPED_INTENT = 'Every note says what it is';
export const STALE_INSTRUCTION = 'Check the steps against the live system first.';
export const RUNBOOK_INTENT = 'A drifted runbook is worse than none';
export const LONG_PAST = '2000-01-01T00:00:00Z';
const FAR_FUTURE = '2999-01-01T00:00:00Z';

export const TYPED = '---\ntype: note\n---\n\n# Typed\n';
export const UNTYPED = '# Untyped\n';

export const NOTES_CONFIG = `frontmatter:
  rules:
    - ruleId: notes
      folders: [docs/]
      intent: ${TYPED_INTENT}
      fields:
        type: { presence: required }
`;

export const INDEXED_CONFIG = `frontmatter:
  rules:
    - ruleId: docs
      folders: [docs/, docs/sub/]
      intent: Every document is listed
indexes:
  directories:
    docs/:
    docs/sub/:
`;

export const RUNBOOKS_CONFIG = `frontmatter:
  rules:
    - ruleId: runbooks
      folders: [docs/]
      intent: ${RUNBOOK_INTENT}
      assess:
        stale: ${STALE_INSTRUCTION}
      fields:
        stale_after: { presence: required, format: datetime }
`;

const datedUntil = (instant: string): string => `---\nstale_after: ${instant}\n---\n\nbody\n`;

export const RUNBOOKS = {
  [MARKDOWN_CONFIG_FILE]: RUNBOOKS_CONFIG,
  'docs/stale.md': datedUntil(LONG_PAST),
  'docs/fresh.md': datedUntil(FAR_FUTURE),
  'docs/undated.md': UNTYPED,
  'loose.md': datedUntil(LONG_PAST),
};

export const runbookRepository = (): string => repositoryWith(RUNBOOKS);
