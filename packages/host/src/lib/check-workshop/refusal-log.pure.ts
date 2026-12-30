import { visibleText } from './visible-text.pure.ts';

const KERNEL = 0;

const CUT = '<…>';

const ACTING_FOR_A_PROGRAM = 'Sandbox: launchd(1) ';

const LONGEST_READING = '1h';

const HEADING = 'Filtering the log data using ';

const REFUSAL = /^(?:\d+ duplicate reports? for )?Sandbox: ([^]+?)\(\d+\) (deny\(\d+\)|allow) (\S+)([^]*)$/;

const TAGGED = /^(?:\d+ duplicate reports? for )?Sandbox: [^]*\n([\w-]+)$/;

const QUESTION = 'allow file-test-existence';

const PLAIN_PATH = /^ \/\P{Cc}*$/u;

const LONGEST_TARGET = 300;

const UNREADABLE = 'something that the log does not name';

const FORM_OF_A_REFUSAL = '%s';

const UNPLACED = `formatString == "${FORM_OF_A_REFUSAL}" AND NOT (eventMessage CONTAINS "Sandbox: " OR eventMessage CONTAINS "System Policy: ")`;

export const logArguments = (prefix: string): string[] => [
  'stream',
  '--style',
  'ndjson',
  '--level',
  'default',
  '--timeout',
  LONGEST_READING,
  '--predicate',
  `processID == 0 AND sender == "Sandbox" AND (eventMessage CONTAINS "${prefix}" OR eventMessage ENDSWITH "${CUT}" OR eventMessage CONTAINS "${ACTING_FOR_A_PROGRAM}" OR (${UNPLACED}))`,
];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

function parsed(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}

export function sandboxMessageIn(line: string): string | undefined {
  if (line.startsWith(HEADING)) return undefined;
  const event = parsed(line);
  if (!isRecord(event)) return '';
  const isSummary = event.finished === 1;
  const isOfOtherProcess = typeof event.processID === 'number' && event.processID !== KERNEL;
  if (isSummary || isOfOtherProcess) return undefined;
  return typeof event.eventMessage === 'string' ? event.eventMessage : '';
}

export function ownTagIn(message: string, prefix: string): string | undefined {
  const [, tag] = TAGGED.exec(message) ?? [];
  return tag?.startsWith(`${prefix}-`) ? tag : undefined;
}

export function askedPathIn(message: string): string | undefined {
  if (!TAGGED.test(message)) return undefined;
  const [, , answer, operation, target = ''] = REFUSAL.exec(message.slice(0, message.lastIndexOf('\n'))) ?? [];
  return `${answer} ${operation}` === QUESTION && PLAIN_PATH.test(target) ? target.slice(1) : undefined;
}

const shortened = (text: string): string => (text.length > LONGEST_TARGET ? `${text.slice(0, LONGEST_TARGET)}…` : text);

export function refusalText(message: string): string {
  const [firstLine = ''] = message.split('\n');
  const [, program, , operation, target = ''] = REFUSAL.exec(firstLine) ?? [];
  if (program === undefined || operation === undefined) return UNREADABLE;
  return `${shortened(visibleText(operation + target))} (${visibleText(program)})`;
}
