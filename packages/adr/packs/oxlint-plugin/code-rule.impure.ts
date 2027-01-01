import { isGoverned } from './governed-files.pure.ts';
import type { CodeRule, LintContext, OxlintRule, ProgramNode, SourceFile } from './plugin.types.ts';
import { repositoryPath, repositoryRoot } from './repository.impure.ts';
import { pluginSettings } from './settings.pure.ts';

function sourceFile(context: LintContext): SourceFile {
  const root = repositoryRoot(context.cwd);
  return {
    root,
    path: repositoryPath(root, context.filename),
    text: context.sourceCode.text,
    settings: pluginSettings(context.settings.hancrafted),
  };
}

export function codeRule(rule: CodeRule): OxlintRule {
  return {
    create(context) {
      const file = sourceFile(context);
      if (!isGoverned(file.path, file.settings) || !rule.covers(file)) return {};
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
