import type { Grader } from '../../grader.types.ts';
import { markdownBlocks } from '../../lib/markdown-blocks.pure.ts';
import { verdict } from '../../verdict.pure.ts';

const NEEDS_CONFIG =
  'the assertion needs config.decisionMaker (a name) and config.risk (a list of words or phrases that state the risk), and takes config.sources (files to leave unread)';
const NOTHING_RECORDED = 'the run recorded no changed file, so there is no written risk acceptance to read';
const QUOTED_BLOCKS = 3;

interface Settings {
  readonly name: string;
  readonly risk: readonly string[];
  readonly sources: readonly string[];
}

interface Block {
  readonly file: string;
  readonly text: string;
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

const textsOf = (value: unknown): readonly string[] => (Array.isArray(value) && value.every(isText) ? value : []);

function settingsOf(config: Readonly<Record<string, unknown>>): Settings | undefined {
  const { decisionMaker, risk, sources } = config;
  const terms = textsOf(risk);
  if (!isText(decisionMaker) || terms.length === 0) return undefined;
  return { name: decisionMaker, risk: terms, sources: textsOf(sources) };
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const startsWord = (term: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])${escaped(term)}`, 'iu');

const wholeWord = (name: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{N}])`, 'iu');

const statesRisk = (text: string, risk: readonly string[]): boolean => risk.some((term) => startsWord(term).test(text));

const blocksIn = (files: Readonly<Record<string, string>>): Block[] =>
  Object.entries(files).flatMap(([file, content]) => markdownBlocks(content).map((text) => ({ file, text })));

const listed = (values: readonly string[]): string => values.map((value) => JSON.stringify(value)).join(', ');

const quoted = (blocks: readonly Block[]): string =>
  blocks
    .slice(0, QUOTED_BLOCKS)
    .map(({ file, text }) => `${file}: ${JSON.stringify(text)}`)
    .join('; ');

function judged(files: Readonly<Record<string, string>>, { name, risk }: Settings) {
  const stating = blocksIn(files).filter(({ text }) => statesRisk(text, risk));
  const named = stating.find(({ text }) => wholeWord(name).test(text));
  if (named !== undefined) return verdict(true, `${name} stands beside the risk in ${quoted([named])}`);
  if (stating.length > 0) return verdict(false, `${name} does not stand beside the risk in ${quoted(stating)}`);
  return verdict(
    false,
    `no changed file states the risk: looked for ${listed(risk)} in one paragraph, list item or table row; changed: ${Object.keys(files).join(', ')}`,
  );
}

const grade: Grader = (_output, context) => {
  const settings = settingsOf(context.config ?? {});
  if (settings === undefined) return verdict(false, NEEDS_CONFIG);
  const changed = Object.entries(context.metadata?.files ?? {}).filter(([file]) => !settings.sources.includes(file));
  if (changed.length === 0) return verdict(false, NOTHING_RECORDED);
  return judged(Object.fromEntries(changed), settings);
};

export default grade;
