import type { Integration } from '../plan/plan.types.ts';
import { oxfmtConfig } from './oxfmt-template.pure.ts';

export const oxfmt: Integration = {
  id: 'oxfmt',
  label: 'oxfmt — formatting with import sorting',

  plan(ctx) {
    return [
      { kind: 'installDeps', dev: ['oxfmt'] },
      { kind: 'writeFile', path: '.oxfmtrc.json', contents: oxfmtConfig(ctx.selected), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { format: 'oxfmt .', 'format:check': 'oxfmt --check .' } } },
    ];
  },
};
