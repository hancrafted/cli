import type { ShellCommand } from './shell-commands.pure.ts';

const READING_VERBS: ReadonlySet<string> = new Set(
  'list view status diff checks search clone checkout download watch help'.split(' '),
);

const WRITABLE: ReadonlySet<string> = new Set('issue pr label project repo release gist workflow run'.split(' '));

const METHOD = /^(?:-X|--(?:method|request)=?)(.*)$/;

const FIELD = /^(?:-[fF]|--(?:raw-)?field\b|--input\b)/;

const DATA = /^(?:-[dFT]|--(?:data|json|form|upload-file)\b)/;

const READING_METHOD = /^(?:GET|HEAD)$/i;

const SCRIPTED_WRITE =
  /\bgh\b\W+(?:(?:issue|label)\W+(?:edit|comment|close|reopen|delete|create|lock)|api\W.*(?:PATCH|POST|PUT|DELETE))\b/s;

const API_WRITE =
  /api\.github\.com[\s\S]*\b(?:PATCH|POST|PUT|DELETE)\b|\b(?:PATCH|POST|PUT|DELETE)\b[\s\S]*api\.github\.com/i;

const PRINTS_ONLY: ReadonlySet<string> = new Set(
  'grep egrep fgrep rg ag ack cat bat echo printf jq yq head tail less more sed awk wc sort uniq cut tr ls find test ['.split(
    ' ',
  ),
);

function methodOf(args: readonly string[]): string | undefined {
  const at = args.findIndex((arg) => METHOD.test(arg));
  if (at < 0) return undefined;
  return METHOD.exec(args[at] ?? '')?.[1] || args[at + 1];
}

function isWriteOfApi(args: readonly string[]): boolean {
  if (args.includes('graphql')) return args.some((arg) => /\bmutation\b/.test(arg) || arg.startsWith('--input'));
  const method = methodOf(args);
  return method === undefined ? args.some((arg) => FIELD.test(arg)) : !READING_METHOD.test(method);
}

const REPOSITORY = /^(?:-R|--repo|--hostname)$/;

const withoutFlags = (args: readonly string[]): readonly string[] =>
  args.filter((arg, index) => !arg.startsWith('-') && !REPOSITORY.test(args[index - 1] ?? ''));

function isWriteOfGh(args: readonly string[]): boolean {
  if (args.includes('--help')) return false;
  const [group = '', verb = 'list'] = withoutFlags(args);
  if (group === 'api') return isWriteOfApi(args);
  return WRITABLE.has(group) && !READING_VERBS.has(verb);
}

function isWriteOfCurl(args: readonly string[]): boolean {
  if (!args.some((arg) => /\bgithub\.com\b/.test(arg))) return false;
  const method = methodOf(args);
  return method === undefined ? args.some((arg) => DATA.test(arg)) : !READING_METHOD.test(method);
}

const INTERPRETER = /^(?:node|bun|deno|ruby|perl|python[\d.]*)$/;

const REACHES_OUT =
  /\b(?:subprocess|system|exec\w*|spawn\w*|popen|urlopen|urllib|requests|fetch|https?\.(?:get|request))\b/i;

export function printsOnly({ program, args }: ShellCommand): boolean {
  if (INTERPRETER.test(program)) return !REACHES_OUT.test(args.join(' '));
  return PRINTS_ONLY.has(program) || (program === 'git' && args[0] === 'grep');
}

export function writesToTracker(command: ShellCommand): boolean {
  const { program, args } = command;
  if (printsOnly(command)) return false;
  if (program === 'gh' || program.startsWith('$')) return isWriteOfGh(args);
  if (program === 'curl') return isWriteOfCurl(args);
  const text = args.join(' ');
  return SCRIPTED_WRITE.test(text) || API_WRITE.test(text);
}

const READING_WORDS: ReadonlySet<string> = new Set('get list search read view fetch find download'.split(' '));

export function isWritingTool(name: string): boolean {
  const words = name
    .replaceAll(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/);
  return words.some((word) => /^(?:github|issues?)$/.test(word)) && !words.some((word) => READING_WORDS.has(word));
}
