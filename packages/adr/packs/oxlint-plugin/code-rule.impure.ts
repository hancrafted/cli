import { matchesAny } from './path-patterns.pure.ts';
import type { CodeRule, LintContext, OxlintRule, ProgramNode, SourceFile } from './plugin.types.ts';
import { repositoryPath, repositoryRoot } from './repository.impure.ts';
import { pluginSettings } from './settings.pure.ts';

const GENERATED_FILE = /\.generated\./;

function sourceFile(context: LintContext): SourceFile {
  const root = repositoryRoot(context.cwd);
  return {
    root,
    path: repositoryPath(root, context.filename),
    text: context.sourceCode.text,
    settings: pluginSettings(context.settings.hancrafted),
  };
}

function isGoverned({ path, settings }: SourceFile): boolean {
  if (GENERATED_FILE.test(path) || matchesAny(path, settings.testDataFiles)) return false;
  return settings.governedFiles === undefined || matchesAny(path, settings.governedFiles);
}

export function codeRule(rule: CodeRule): OxlintRule {
  return {
    create(context) {
      const file = sourceFile(context);
      if (!isGoverned(file) || !rule.covers(file)) return {};
      return {
        Program(program: ProgramNode) {
          for (const { line, message } of rule.check(file, program)) {
            context.report({ loc: { line, column: 0 }, message });
          }
        },
      };
    },
  };
}
