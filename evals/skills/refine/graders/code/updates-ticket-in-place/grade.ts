import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const NEEDS_CONFIG = 'the assertion needs config.key (string), config.holds and config.keeps (lists of strings)';
const NO_FILES = 'the run left no metadata with files to read';
const TICKET_FILE = /(?:^|\/)tickets\/([^/]+)\.md$/;

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

interface Expected {
  readonly key: string;
  readonly holds: readonly string[];
  readonly keeps: readonly string[];
}

const lacking = (ticket: string, texts: readonly string[]): string[] => texts.filter((text) => !ticket.includes(text));

const failureOf = (files: Readonly<Record<string, string>>, { key, holds, keeps }: Expected): string | undefined => {
  const tickets = Object.keys(files).filter((file) => TICKET_FILE.test(file));
  const others = tickets.filter((file) => TICKET_FILE.exec(file)?.[1] !== key);
  if (others.length > 0) return `the run created ${others.join(', ')}: an update makes no new ticket`;
  const ticket = tickets.map((file) => files[file]).find((content) => content !== undefined) ?? '';
  const [missing, lost] = [lacking(ticket, holds), lacking(ticket, keeps)];
  if (ticket === '') return `the run left tickets/${key}.md unchanged`;
  if (missing.length > 0) return `tickets/${key}.md lacks the update: "${missing.join('", "')}"`;
  return lost.length > 0 ? `tickets/${key}.md lost "${lost.join('", "')}"` : undefined;
};

const optionsOf = (config: Readonly<Record<string, unknown>> | undefined): Expected => ({
  key: typeof config?.key === 'string' ? config.key : '',
  holds: stringsOf(config?.holds),
  keeps: stringsOf(config?.keeps),
});

const filesVerdict = (files: Readonly<Record<string, string>>, expected: Expected) => {
  const failure = failureOf(files, expected);
  if (failure !== undefined) return verdict(false, failure);
  return verdict(true, `tickets/${expected.key}.md holds the update and its kept text, and no other ticket exists`);
};

const grade: Grader = (_output, { config, metadata }) => {
  const expected = optionsOf(config);
  const files = metadata?.files;

  const configured = expected.key !== '' && expected.holds.length > 0;

  if (!configured) return verdict(false, NEEDS_CONFIG);
  if (files === undefined) return verdict(false, NO_FILES);
  return filesVerdict(files, expected);
};

export default grade;
