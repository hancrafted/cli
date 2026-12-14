import type { Integration } from '../plan/plan.types.ts';
import { ciWorkflow } from './github-ci-workflow.pure.ts';

export const githubCi: Integration = {
  id: 'github-ci',
  label: 'github-ci — gate workflow: static, unit and build on every pull request (GitHub Actions)',

  plan(ctx) {
    return [{ kind: 'writeFile', path: '.github/workflows/ci.yml', contents: ciWorkflow(ctx), overwrite: true }];
  },
};
