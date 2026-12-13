import type { Integration } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import {
  ARCHGATE_DOCS_CONFIG,
  ARCHGATE_DOCS_CONFIG_PATH,
  checkDocsScript,
  MARKDOWN_HARNESS_CONFIG,
} from './markdown-harness-template.pure.ts';

export const markdownHarness: Integration = {
  id: 'markdown-harness',
  label: 'markdown-harness — frontmatter governance for agent-maintained docs',

  plan(ctx) {
    return [
      {
        kind: 'writeFile',
        path: 'markdown-harness.config.yaml',
        contents: MARKDOWN_HARNESS_CONFIG,
        overwrite: false,
      },
      ...(has(ctx, 'archgate')
        ? [
            {
              kind: 'writeFile' as const,
              path: ARCHGATE_DOCS_CONFIG_PATH,
              contents: ARCHGATE_DOCS_CONFIG,
              overwrite: false,
            },
          ]
        : []),
      { kind: 'mergePackageJson', patch: { scripts: { 'check:docs': checkDocsScript(ctx) } } },
    ];
  },
};
