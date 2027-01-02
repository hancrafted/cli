import type { Action, Integration } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { evalWorkflow } from './eval-manual-workflow.pure.ts';

const NEEDS_EVAL =
  'evals-manual runs `hancrafted evals`, which needs promptfoo and an evals/ folder: select the evals integration with it.';

export const evalManual: Integration = {
  id: 'evals-manual',
  label: 'evals-manual — live skill evals, started by hand from the Actions tab, never on push (GitHub Actions)',

  plan(input) {
    const notice: Action[] = has(input, 'evals') ? [] : [{ kind: 'notice', message: NEEDS_EVAL }];
    return [
      { kind: 'writeFile', path: '.github/workflows/eval.yml', contents: evalWorkflow(input), overwrite: true },
      ...notice,
    ];
  },
};
