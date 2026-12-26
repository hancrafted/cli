import type { GraderContext } from '../metadata.pure.ts';
import type { Verdict } from './verdict.pure.ts';

export type Grader = (output: string, context: GraderContext) => Verdict;
