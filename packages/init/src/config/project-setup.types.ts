import type { CiBinary, HuskyHook } from '../plan/plan.types.ts';
import type { InitConfig, InitSettings } from './init-config.types.ts';

export interface WrittenConfig {
  readonly hancraftedVersion?: string;
  readonly project?: {
    readonly baseBranch?: string;
    readonly documentFiles?: readonly string[];
    readonly zones?: InitConfig['zones'];
  };
  readonly init?: Partial<InitSettings>;
  readonly adr?: { readonly packs?: readonly string[] };
  readonly verify?: { readonly gitHooks?: Partial<NonNullable<InitConfig['gitHooks']>> };
  readonly markdown?: {
    readonly frontmatter?: { readonly rules?: readonly { readonly folders?: readonly string[] }[] };
  };
  readonly evals?: { readonly suiteFolders?: readonly string[] };
  readonly slots?: unknown;
}

export interface Choices {
  readonly hancraftedVersion?: string;
  readonly baseBranch?: unknown;
  readonly integrations?: readonly string[];
  readonly lintRules?: readonly string[];
  readonly hooks?: readonly HuskyHook[];
  readonly packs?: readonly string[];
  readonly ciBinary?: CiBinary;
}
