import type { Words } from './args.types.ts';
import { SCORE_OPTIONS } from './score-args.pure.ts';

const VALUED: readonly string[] = ['--tickets', '--limit', '--since', '--clones', ...SCORE_OPTIONS];

const SWITCHES: readonly string[] = ['--json', '--write', '--all', '--again', '--offline', '--csv', '--bugs'];

const NOTHING: Words = { positionals: [], options: {}, switches: [] };

interface Step {
  readonly words: Words;
  readonly used: number;
}

const isValue = (value: string | undefined): value is string =>
  value !== undefined && value !== '' && !value.startsWith('-');

function option(words: Words, argument: string, next: string | undefined): Step | string {
  const [name = '', ...inline] = argument.split('=');
  if (!VALUED.includes(name)) return `unknown option ${name}`;
  if (Object.hasOwn(words.options, name)) return `${name} is given twice`;
  const value = inline.length > 0 ? inline.join('=') : next;
  if (!isValue(value)) return `${name} needs a value`;
  return { words: { ...words, options: { ...words.options, [name]: value } }, used: inline.length > 0 ? 1 : 2 };
}

function step(words: Words, argument: string, next: string | undefined): Step | string {
  if (SWITCHES.includes(argument)) return { words: { ...words, switches: [...words.switches, argument] }, used: 1 };
  if (argument.startsWith('-')) return option(words, argument, next);
  return { words: { ...words, positionals: [...words.positionals, argument] }, used: 1 };
}

export function wordsOf(argv: readonly string[]): Words | string {
  let words = NOTHING;
  for (let index = 0; index < argv.length;) {
    const taken = step(words, argv[index] ?? '', argv[index + 1]);
    if (typeof taken === 'string') return taken;
    words = taken.words;
    index += taken.used;
  }
  return words;
}
