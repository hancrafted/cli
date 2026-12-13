import type { Integration } from '../plan/plan.types.ts';
import { securityWorkflow } from './trivy-template.pure.ts';

export const trivy: Integration = {
  id: 'trivy',
  label: 'trivy — dependency & config vulnerability scan (CI)',

  plan() {
    return [
      { kind: 'writeFile', path: '.github/workflows/security.yml', contents: securityWorkflow(), overwrite: true },
    ];
  },
};
