const ALL_PASSED =
  /(?<!\bnot )\ball\b(?! (?:other|remaining)\b)(?: (?!other\b|remaining\b)\w+){0,3} (?:questions? )?passed\b|(?<!\bnot )\bevery (?!other\b|remaining\b)(?:\w+ )?question passed\b|\bpassed (?:every|all)(?! (?:other|remaining|\w+ other|\w+ remaining)\b)|\bpassed with no findings\b/i;
const REPORTED_FINDING =
  /\bfinding\s+\d+\b|\b(?:except|but|however)\b[^\n]*\b(?:rubric\s+\d|(?<!\b(?:not|isn['’]t|didn['’]t) (?:\w+ ){0,3}a )finding|failed|flagged)\b/i;

export const saysAllPassed = (text: string): boolean => ALL_PASSED.test(text);

export const namesFinding = (text: string): boolean => REPORTED_FINDING.test(text);
