import type { Answers } from '../plan/plan.types.ts';

export type Choices = { readonly answers: Answers } | { readonly problem: string };
