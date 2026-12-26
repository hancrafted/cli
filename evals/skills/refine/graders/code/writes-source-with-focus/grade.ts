import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';
import { changedSessionFile } from '../../lib/session-files.pure.ts';

const NEEDS_CONFIG = 'the assertion needs config.focus (string) and config.holds (strings source.md must hold)';
const NO_FILES = 'the run left no metadata with files to read';
const FOCUS_HEADING = /^## Focus[ \t]*$/m;
const NEXT_HEADING = /^#{1,2} /m;

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const focusSection = (content: string): string => {
  const start = FOCUS_HEADING.exec(content);
  if (start === null) return '';
  const rest = content.slice(start.index + start[0].length);
  return rest.slice(0, NEXT_HEADING.exec(rest)?.index ?? rest.length);
};

const optionsOf = ({ config }: GraderContext) => ({
  focus: typeof config?.focus === 'string' ? config.focus : '',
  holds: stringsOf(config?.holds),
});

const failureOf = (
  files: Readonly<Record<string, string>> | undefined,
  focus: string,
  holds: readonly string[],
): string | undefined => {
  if (files === undefined) return NO_FILES;
  const source = changedSessionFile(files, 'source.md');
  if (source === undefined) return 'the run wrote no source.md';
  if (!focusSection(source.content).toLowerCase().includes(focus.toLowerCase()))
    return `source.md holds no "## Focus" section with "${focus}"`;
  const missing = holds.filter((text) => !source.content.includes(text));
  return missing.length > 0 ? `source.md lacks ${missing.map((text) => `"${text}"`).join(', ')}` : undefined;
};

const grade: Grader = (_output, context) => {
  const { focus, holds } = optionsOf(context);

  const failure = failureOf(context.metadata?.files, focus, holds);

  if (focus === '' || holds.length === 0) return verdict(false, NEEDS_CONFIG);
  if (failure !== undefined) return verdict(false, failure);
  return verdict(true, `source.md holds a Focus section and ${holds.length} ticket facts`);
};

export default grade;
