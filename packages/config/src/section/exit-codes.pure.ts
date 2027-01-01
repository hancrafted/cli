import type { Outcome } from '@hancrafted/kernel';

import type { ExitCodes } from './exit-codes.types.ts';
import type { ConfigSection, NumberRange } from './section.types.ts';

export const DEFAULT_EXIT_CODES: ExitCodes = {
  succeeded: 0,
  helpShown: 0,
  answeredNo: 1,
  invalidCall: 2,
  environmentFailed: 3,
  interrupted: 130,
  terminated: 143,
};

const OUTCOMES = Object.keys(DEFAULT_EXIT_CODES) as Outcome[];
const FAILURE: NumberRange = { least: 1, most: 255, whole: true };

// decision: ARCH-001 §4.3
const RANGES: Partial<Readonly<Record<Outcome, NumberRange>>> = {
  succeeded: { least: 0, most: 0 },
  helpShown: { least: 0, most: 255, whole: true },
};

export const EXIT_CODES_SECTION: ConfigSection<'exitCodes', ExitCodes> = {
  name: 'exitCodes',
  defaults: DEFAULT_EXIT_CODES,
  check: (merged, shape) => {
    const codes = shape.record(merged, [], OUTCOMES);
    const numbers = OUTCOMES.map((outcome) => ({
      outcome,
      number: shape.number(codes.value[outcome], [outcome], RANGES[outcome] ?? FAILURE),
    }));
    return {
      value: Object.fromEntries(numbers.map(({ outcome, number }) => [outcome, number.value])) as unknown as ExitCodes,
      faults: [...codes.faults, ...numbers.flatMap(({ number }) => number.faults)],
    };
  },
};
