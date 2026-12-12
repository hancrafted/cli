import { firstMatch } from '../../../foundation/lib/rules/rule-selection.pure.ts';
import type { FrontmatterRule } from '../../section.ts';
import type { GovernedFile } from './check.types.ts';

export function governedFiles(files: readonly string[], rules: readonly FrontmatterRule[]): readonly GovernedFile[] {
  return files.flatMap((path) => {
    const rule = firstMatch(path, rules);
    return rule === undefined ? [] : [{ path, rule }];
  });
}
