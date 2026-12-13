import type { Integration } from '../plan/plan.types.ts';
import { knipConfig } from './knip-template.pure.ts';

export const knip: Integration = {
  id: 'knip',
  label: 'knip — unused files, deps & exports',

  plan(ctx) {
    return [
      { kind: 'installDeps', dev: ['knip'] },
      { kind: 'writeFile', path: 'knip.json', contents: knipConfig(ctx.selected), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { knip: 'knip' } } },
    ];
  },
};
