export interface ShellCommand {
  readonly program: string;
  readonly args: readonly string[];
}

const HEREDOC = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n([\s\S]*?)\n[ \t]*\2(?=\n|$)/g;

const PIECE =
  /(?<![^\s;&|(])(?<comment>#[^\n]*)|"(?<double>(?:\\[\s\S]|[^"\\])*)"|'(?<single>[^']*)'|(?<end>[;&|()\n`]+)|(?<space>[ \t\r]+)|(?<plain>\\[\s\S]|[^\s"'\\;&|()`]+)/g;

const NESTED = /\$\(([\s\S]*)\)|`([^`]*)`/g;

const LEADING =
  /^(?:sudo|env|command|exec|time|nohup|xargs|timeout|do|then|else|if|while|until|!|\{|\{\}|-.*|\d+\w?|\w+=.*)$/;

const SHELLS: ReadonlySet<string> = new Set(['sh', 'bash', 'zsh', 'dash', 'eval']);

const PRINTERS: ReadonlySet<string> = new Set(['echo', 'printf', 'cat']);

const quoted = (text: string): string => `'${text.replaceAll("'", String.raw`'\''`)}'`;

export const scriptOf = (words: readonly string[]): string => words.map(quoted).join(' ');

const withHeredocsAsWords = (script: string): string =>
  script.replaceAll(HEREDOC, (...[, , , rest = '', body = '']: string[]) => ` ${quoted(body)} ${rest}`);

const nestedIn = (text: string): string[] =>
  [...text.matchAll(NESTED)].map(([, dollar, backtick]) => dollar ?? backtick ?? '');

type Piece = Readonly<Partial<Record<'double' | 'single' | 'plain' | 'end', string>>>;

const textOf = ({ double, single, plain }: Piece): string | undefined => double ?? single ?? plain?.replace(/^\\/, '');

function linesOf(pieces: readonly Piece[]): string[][] {
  const lines: string[][] = [[]];
  let isInWord = false;
  for (const piece of pieces) {
    const text = textOf(piece);
    const line = lines.at(-1) ?? [];
    if (text !== undefined) line.push(isInWord ? `${line.pop()}${text}` : text);
    isInWord = text !== undefined;
    if (piece.end !== undefined) lines.push([]);
  }
  return lines;
}

function wordsOf(script: string): { readonly lines: string[][]; readonly nested: string[] } {
  const pieces = [...script.matchAll(PIECE)].map(({ groups = {} }): Piece => groups);
  return { lines: linesOf(pieces), nested: pieces.flatMap(({ double = '' }) => nestedIn(double)) };
}

function commandOf(words: readonly string[]): ShellCommand | undefined {
  const first = words.findIndex((word) => !LEADING.test(word));
  const program = words[first]?.split('/').at(-1);
  return program === undefined ? undefined : { program, args: words.slice(first + 1) };
}

const isFlag = (word: string): boolean => word.startsWith('-');

const readsItsInput = ({ program, args }: ShellCommand): boolean => SHELLS.has(program) && args.every(isFlag);

function scriptsIn(commands: readonly ShellCommand[]): string[] {
  const isPrintedTextRun = commands.some(readsItsInput);
  return commands
    .filter(({ program }) => SHELLS.has(program) || (isPrintedTextRun && PRINTERS.has(program)))
    .flatMap(({ args }) => args.filter((arg) => !isFlag(arg)));
}

const MOST_LEVELS = 5;

export function commandsIn(script: string, level = 0): ShellCommand[] {
  if (level === MOST_LEVELS) return [];
  const { lines, nested } = wordsOf(withHeredocsAsWords(script).replaceAll(/\\\r?\n/g, ' '));
  const commands = lines.flatMap((words) => commandOf(words) ?? []);
  return [...commands, ...[...nested, ...scriptsIn(commands)].flatMap((inner) => commandsIn(inner, level + 1))];
}
