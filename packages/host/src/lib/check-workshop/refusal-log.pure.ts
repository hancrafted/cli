import { visibleText } from './visible-text.pure.ts';

const KERNEL = 0;

const CUT = '<…>';

const LONGEST_READING = '1h';

const REFUSAL = /^(?:\d+ duplicate reports? for )?Sandbox: (.+?)\(\d+\) deny\(\d+\) (\S+)(.*)$/;

const LONGEST_TARGET = 300;

const UNREADABLE = 'something that the log does not name';

export const logArguments = (prefix: string): string[] => [
  'stream',
  '--style',
  'ndjson',
  '--level',
  'default',
  '--timeout',
  LONGEST_READING,
  '--predicate',
  `processID == 0 AND sender == "Sandbox" AND (eventMessage CONTAINS "${prefix}" OR eventMessage ENDSWITH "${CUT}")`,
];

export const isCut = (message: string): boolean => message.endsWith(CUT);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

function parsed(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}

export function sandboxMessageIn(line: string): string | undefined {
  const event = parsed(line);
  if (!isRecord(event) || event.processID !== KERNEL) return undefined;
  return typeof event.eventMessage === 'string' ? event.eventMessage : undefined;
}

const shortened = (text: string): string => (text.length > LONGEST_TARGET ? `${text.slice(0, LONGEST_TARGET)}…` : text);

export function refusalText(message: string): string {
  const [firstLine = ''] = message.split('\n');
  const [, program, operation, target = ''] = REFUSAL.exec(firstLine) ?? [];
  if (program === undefined || operation === undefined) return UNREADABLE;
  return `${shortened(visibleText(operation + target))} (${visibleText(program)})`;
}
