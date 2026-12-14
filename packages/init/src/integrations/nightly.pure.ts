import type { Integration } from '../plan/plan.types.ts';
import { nightlyWorkflow } from './github-ci-nightly.pure.ts';

export const nightly: Integration = {
  id: 'nightly',
  label: 'nightly — slow lane, test budget and mutation gate on a schedule, an issue on failure (GitHub Actions)',

  plan(ctx) {
    return [
      { kind: 'writeFile', path: '.github/workflows/nightly.yml', contents: nightlyWorkflow(ctx), overwrite: true },
    ];
  },
};
