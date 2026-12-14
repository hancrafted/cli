/// <reference path="./rules.d.ts" />

export type Reported = Parameters<RuleReport['violation']>[0];

export interface FakeRuleContext {
  readonly ctx: RuleContext;
  readonly violations: Reported[];
  readonly warnings: Reported[];
  readonly infos: Reported[];
}

export interface FakeOptions {
  readonly symlinks?: readonly string[];
  readonly programs?: Readonly<Record<string, EsTreeProgram>>;
}

const GLOB_TOKEN = /\*\*\/|\*\*|[*?{},]|[.+^$()|[\]\\]/g;

const GLOB_SOURCE: Readonly<Record<string, string>> = {
  '**/': '(?:.*/)?',
  '**': '.*',
  '*': '[^/]*',
  '?': '[^/]',
  '{': '(?:',
  '}': ')',
  ',': '|',
};

export function globToRegExp(pattern: string): RegExp {
  const source = pattern.replace(GLOB_TOKEN, (token) => GLOB_SOURCE[token] ?? `\\${token}`);
  return new RegExp(`^${source}$`);
}

const unsupported = (name: string): (() => never) => {
  return () => {
    throw new Error(`fakeRuleContext does not simulate ctx.${name}`);
  };
};

const unsupportedAsync = (name: string): (() => Promise<never>) => {
  const fail = unsupported(name);
  return async () => fail();
};

function astOf(programs: Readonly<Record<string, EsTreeProgram>> | undefined): RuleContext['ast'] {
  if (programs === undefined) return unsupportedAsync('ast');
  const known: Readonly<Record<string, EsTreeProgram>> = programs;
  function ast(path: string, language: 'typescript' | 'javascript'): Promise<EsTreeProgram>;
  function ast(path: string, language: AstLanguage): Promise<never>;
  async function ast(path: string, language: AstLanguage): Promise<EsTreeProgram> {
    if (language !== 'typescript' && language !== 'javascript') {
      throw new Error('fakeRuleContext simulates ctx.ast only for typescript and javascript');
    }
    if (!Object.hasOwn(known, path)) throw new Error(`ENOENT: ${path}`);
    return known[path];
  }
  return ast;
}

function readYaml(path: string, text: string): ReadYamlResult {
  if (!/\.ya?ml$/.test(path)) throw new Error('fakeRuleContext simulates ctx.readYAML only for .yml and .yaml files');
  return { frontmatter: null, content: JSON.parse(text) };
}

interface FileApi {
  readonly paths: string[];
  readonly readFile: (path: string) => Promise<string>;
  readonly glob: (pattern: string) => Promise<string[]>;
  readonly grep: (file: string, pattern: RegExp) => Promise<GrepMatch[]>;
}

function fileApi(files: Readonly<Record<string, string>>, symlinks: readonly string[]): FileApi {
  const paths = [...Object.keys(files), ...symlinks];
  const readFile = async (path: string): Promise<string> => {
    if (symlinks.includes(path)) throw new Error(`ELOOP: not followed: ${path}`);
    if (!Object.hasOwn(files, path)) throw new Error(`ENOENT: ${path}`);
    return files[path];
  };
  const glob = async (pattern: string): Promise<string[]> => {
    if (pattern.startsWith('./')) return [];
    const matcher = globToRegExp(pattern);
    return paths.filter((path) => matcher.test(path));
  };
  const grep = async (file: string, pattern: RegExp): Promise<GrepMatch[]> => {
    const lines = (await readFile(file)).split('\n');
    return lines.flatMap((content, index) => {
      const at = content.search(pattern);
      return at < 0 ? [] : [{ file, line: index + 1, column: at + 1, content }];
    });
  };
  return { paths, readFile, glob, grep };
}

export function fakeRuleContext(files: Readonly<Record<string, string>>, options: FakeOptions = {}): FakeRuleContext {
  const { paths, readFile, glob, grep } = fileApi(files, options.symlinks ?? []);
  const violations: Reported[] = [];
  const warnings: Reported[] = [];
  const infos: Reported[] = [];
  const ctx = {
    projectRoot: '/repo',
    scopedFiles: paths,
    changedFiles: [],
    glob,
    grep,
    grepFiles: async (pattern: RegExp, fileGlob: string) =>
      (await Promise.all((await glob(fileGlob)).map((file) => grep(file, pattern)))).flat(),
    readFile,
    fileAtBase: async () => null,
    readJSON: async (path: string) => JSON.parse(await readFile(path)),
    readTOML: unsupportedAsync('readTOML'),
    readYAML: async (path: string) => readYaml(path, await readFile(path)),
    ast: astOf(options.programs),
    findAstNodes: unsupported('findAstNodes'),
    checkCase: unsupported('checkCase'),
    report: {
      violation: (detail) => void violations.push(detail),
      warning: (detail) => void warnings.push(detail),
      info: (detail) => void infos.push(detail),
    },
  } satisfies RuleContext;
  return { ctx, violations, warnings, infos };
}
