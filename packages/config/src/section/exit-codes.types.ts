import type { Outcome } from '@hancrafted/kernel';

export type ExitCodes = Readonly<Record<Outcome, number>> & { readonly succeeded: 0 };
