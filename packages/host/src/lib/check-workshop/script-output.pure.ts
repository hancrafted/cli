import { visibleText } from './visible-text.pure.ts';

const LONGEST_OUTPUT = 20_000;

const BYTES_PER_CHARACTER = 4;

export const OUTPUT_BYTES_KEPT = LONGEST_OUTPUT * BYTES_PER_CHARACTER;

const WITHOUT_A_WIDTH = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;

const HALF_A_PAIR = /^[\uDC00-\uDFFF]/;

export const endOfOutput = (output: Uint8Array, longest = LONGEST_OUTPUT): string =>
  visibleText(new TextDecoder().decode(output).replace(WITHOUT_A_WIDTH, '')).slice(-longest).replace(HALF_A_PAIR, '');
