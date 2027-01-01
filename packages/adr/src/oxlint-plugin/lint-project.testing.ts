import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const REPOSITORY_FROM_TESTS = '../../../..';
const PLUGIN_FOLDER = 'packages/adr/packs/oxlint-plugin';
const INSTALLED_FOLDER = '.archgate/oxlint-plugin';
const OXLINT = 'node_modules/oxlint/bin/oxlint';
const RULE_CODE = /^hancrafted\(([\w-]+)\)$/;

interface LintedProject {
  readonly files: Readonly<Record<string, string>>;
  readonly rules: readonly string[];
  readonly settings?: Readonly<Record<string, unknown>>;
  readonly folder?: string;
  readonly isInstalled?: boolean;
  readonly config?: '.oxlintrc.json' | '.oxlintrc.jsonc';
}

interface LintFinding {
  readonly path: string;
  readonly line: number;
  readonly rule: string;
  readonly message: string;
}

interface LintAnswer {
  readonly exit: number | null;
  readonly output: string;
  readonly findings: readonly LintFinding[];
}

interface Diagnostic {
  readonly message: string;
  readonly code?: string;
  readonly filename: string;
  readonly labels: readonly { readonly span: { readonly line: number } }[];
}

const oxlintConfig = (pluginFolder: string, { rules, settings }: LintedProject): string =>
  JSON.stringify({
    categories: { correctness: 'off' },
    jsPlugins: [`${pluginFolder}/index.ts`],
    settings: settings === undefined ? {} : { hancrafted: settings },
    rules: Object.fromEntries(rules.map((rule) => [`hancrafted/${rule}`, 'error'])),
  });

const findingIn = ({ code = '', filename, message, labels }: Diagnostic): readonly LintFinding[] => {
  const rule = RULE_CODE.exec(code)?.[1];
  return rule === undefined ? [] : [{ path: filename, line: labels[0].span.line, rule, message }];
};

function writeProject(root: string, files: Readonly<Record<string, string>>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

export const projectLinter =
  (testFolder: string) =>
  (project: LintedProject): LintAnswer => {
    const repository = resolve(testFolder, REPOSITORY_FROM_TESTS);
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'lint-plugin-')));
    try {
      const config = project.config ?? '.oxlintrc.json';
      const source = join(repository, PLUGIN_FOLDER);
      if (project.isInstalled) cpSync(source, join(root, INSTALLED_FOLDER), { recursive: true });
      const pluginFolder = project.isInstalled ? `./${INSTALLED_FOLDER}` : source;
      writeProject(root, { [config]: oxlintConfig(pluginFolder, project), ...project.files });
      const command = [join(repository, OXLINT), '--format=json'];
      const cwd = join(root, project.folder ?? '.');
      const { status, stdout, stderr } = spawnSync(process.execPath, command, { cwd, encoding: 'utf8' });
      const { diagnostics } = JSON.parse(stdout) as { diagnostics: readonly Diagnostic[] };
      const output = [...diagnostics.map(({ message }) => message), stderr].join('\n');
      return { exit: status, output, findings: diagnostics.flatMap(findingIn) };
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };

export const linesAt = ({ findings }: LintAnswer, path: string): readonly number[] =>
  findings
    .filter((finding) => finding.path === path)
    .map(({ line }) => line)
    .toSorted((left, right) => left - right);

export const messagesAt = ({ findings }: LintAnswer, path: string): string =>
  findings
    .filter((finding) => finding.path === path)
    .map(({ message }) => message)
    .join('\n');
