import type { IntegrationId } from '../plan/plan.types.ts';

export type InitArgs =
  | {
      kind: 'init';
      yes: boolean;
      dryRun: boolean;
      check: boolean;
      keep: readonly string[];
      integrations?: readonly IntegrationId[];
    }
  | { kind: 'render'; rest: readonly string[] }
  | { kind: 'help' }
  | { kind: 'usage' };
