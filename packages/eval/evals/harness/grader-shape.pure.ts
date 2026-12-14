export const GRADER_ENTRY: Readonly<Record<string, string>> = {
  code: 'grade.ts',
  'llm-judge': 'rubric.md',
  human: 'instructions.md',
};
export const GRADER_TEST: Readonly<Record<string, string>> = {
  code: 'grade.test.ts',
  'llm-judge': 'rubric.test.ts',
  human: 'instructions.test.ts',
};
const GRADER_LIVE_TEST: Readonly<Record<string, string>> = {
  'llm-judge': 'rubric.live.test.ts',
};
const EXAMPLES = 'examples';

const NEGATION_WORDS = ['not', 'no'];
const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CASE_OPENINGS = ['passes when ', 'fails when '];
const CASE_TITLE = /^\s*(?:it|test)(?:\.(?!each\b)\w+)*(?:\.each(?:\([\s\S]*?\)|`[\s\S]*?`))?\(\s*(['"`])(.*?)\1/gm;
const IN_GRADER_FOLDER = /(?:^|\/)graders\/[^/]+\/([^/]+)\/./;

export interface GraderFolder {
  readonly kind: string;
  readonly name: string;
  readonly files: readonly string[];
}

const isDefined = <T>(value: T | undefined): value is T => value !== undefined;
const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const stemOf = (file: string): string => (file.split('/').at(-1) ?? file).replace(/\.[^.]+$/, '');

export const isLoose = (file: string): boolean => file.split('/').length === 2;
const isExample = (file: string): boolean => file.startsWith(`${EXAMPLES}/`);

export const graderName = (file: string): string => IN_GRADER_FOLDER.exec(file)?.[1] ?? stemOf(file);

export const graderFolders = (files: readonly string[]): GraderFolder[] => {
  const folders = new Map<string, { kind: string; name: string; files: string[] }>();
  for (const file of files.filter((found) => !isLoose(found))) {
    const [kind = '', name = '', ...rest] = file.split('/');
    const folder = folders.get(`${kind}/${name}`) ?? { kind, name, files: [] };
    folder.files.push(rest.join('/'));
    folders.set(`${kind}/${name}`, folder);
  }
  return [...folders.values()];
};

const nameFailures = (name: string): string[] =>
  [
    KEBAB_CASE.test(name) ? undefined : 'the name is not kebab-case',
    name.split('-').some((word) => NEGATION_WORDS.includes(word))
      ? 'the name holds a not- or no- word: name what a passing output does'
      : undefined,
  ].filter(isDefined);

const folderFailures = ({ kind, name, files }: GraderFolder): string[] => {
  const tests = [GRADER_TEST[kind] ?? '', GRADER_LIVE_TEST[kind]].filter(isDefined);
  const needed = [GRADER_ENTRY[kind] ?? '', ...tests];
  const allowed = (file: string): boolean => needed.includes(file) || isExample(file);
  return [
    ...needed.filter((file) => !files.includes(file)).map((file) => `no ${file}`),
    files.some(isExample) ? undefined : `no ${EXAMPLES}/`,
    ...files
      .filter((file) => !allowed(file))
      .map((file) => `${file} is not its entry, ${tests.join(', ')} or an example`),
    ...nameFailures(name),
  ]
    .filter(isDefined)
    .map((failure) => `${kind}/${name}: ${failure}`);
};

export const shapeFailures = (files: readonly string[]): string[] => [
  ...files.filter(isLoose).map((file) => `${file} sits outside a grader folder`),
  ...graderFolders(files).flatMap(folderFailures),
];

export const caseFailures = (name: string, source: string): string[] => {
  const titles = [...source.matchAll(CASE_TITLE)].map((match) => match[2] ?? '');
  const named = new RegExp(
    `\\bdescribe\\(\\s*(['"\`])(?:success|failure|edge) cases\\1[\\s\\S]*?\\bdescribe\\(\\s*(['"\`])${escapeRegExp(name)}\\2`,
  ).test(source);
  return [
    named ? undefined : `no describe named ${name} inside a success, failure or edge cases block`,
    ...titles
      .filter((title) => !CASE_OPENINGS.some((opening) => title.startsWith(opening)))
      .map((title) => `case "${title}" opens with neither "passes when" nor "fails when"`),
    ...CASE_OPENINGS.filter((opening) => !titles.some((title) => title.startsWith(opening))).map(
      (opening) => `no case opens with "${opening.trim()}"`,
    ),
  ]
    .filter(isDefined)
    .map((failure) => `${name}: ${failure}`);
};

export const unreadExamples = (name: string, files: readonly string[], source: string): string[] =>
  files
    .filter(isExample)
    .map((file) => file.split('/').at(-1) ?? file)
    .filter((example) => !new RegExp(`(['"\`])(?:${EXAMPLES}/)?${escapeRegExp(example)}\\1`).test(source))
    .map((example) => `${name}: no test reads ${EXAMPLES}/${example}`);
