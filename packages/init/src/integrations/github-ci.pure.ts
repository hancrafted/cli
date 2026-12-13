import type { Integration } from '../plan/plan.types.ts';
import { ciWorkflow } from './github-ci-workflow.pure.ts';
import { nightlyWorkflow } from './github-ci-nightly.pure.ts';

export const githubCi: Integration = {
  id: 'github-ci',
  label: 'github-ci — CI and nightly workflows (GitHub Actions)',

  plan(ctx) {
    return [
      { kind: 'writeFile', path: '.github/workflows/ci.yml', contents: ciWorkflow(ctx), overwrite: true },
      { kind: 'writeFile', path: '.github/workflows/nightly.yml', contents: nightlyWorkflow(ctx), overwrite: true },
    ];
  },
};
