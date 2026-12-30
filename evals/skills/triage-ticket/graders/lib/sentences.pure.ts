const NEGATION =
  /(?:\b(?:not|no|never|nor|neither|without|except|than|over|(?:none|out|instead) of|remove|removing|omit|omitting|leave|leaving)|n['’]t|leaving out|leave out)(?:\s+(?:an?|the|out|set|setting|add|adding|propose|proposing|label|labels?|such|as|like|any|been|already|really|yet|or))*\W*$/i;

const DENIAL_BEHIND =
  /^\W*(?:(?:does|do|would|is|was|could|can)(?:\s+not|n['’]t)\b|(?:was|is)\s+(?:only\s+)?(?:rejected|considered|ignored)\b|only\s+if\b)/i;

export const isDenied = (before: string, behind: string): boolean =>
  NEGATION.test(before.slice(-80)) || DENIAL_BEHIND.test(behind);

export const plainText = (text: string): string => text.replaceAll(/[*`"“”‘]/g, '');

export const sentencesIn = (text: string): string[] =>
  text
    .split(/(?<=[.?!])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== '');
