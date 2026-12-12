import type { Selector } from '../../../response-contract/lib/config-selector.types.ts';
import type { SelectorRef } from '../../../response-contract/index.ts';
import { fileNameOf, folderOf } from '../tree/selector-grammar.pure.ts';
import type { RuleHead, Selection } from './rule-selection.types.ts';

export function selectorMatches(selector: Selector, path: string): boolean {
  const byFolder = selector.folders === undefined || selector.folders.includes(folderOf(path));
  const byName = selector.fileNames === undefined || selector.fileNames.includes(fileNameOf(path));
  return byFolder && byName;
}

function excludes(rule: RuleHead, path: string): boolean {
  return (rule.excludeFiles ?? []).some((exclusion) => selectorMatches(exclusion, path));
}

export function reaches(rule: RuleHead, path: string): boolean {
  return selectorMatches(rule, path) && !excludes(rule, path);
}

export function selectionFor(rule: RuleHead, path: string): Selection {
  if (!selectorMatches(rule, path)) return 'unselected';
  return excludes(rule, path) ? 'excluded' : 'selected';
}

export function firstMatch<R extends RuleHead>(path: string, rules: readonly R[]): R | undefined {
  return rules.find((rule) => selectionFor(rule, path) === 'selected');
}

export function selectorRefFor(rule: Selector): SelectorRef {
  return {
    ...(rule.folders === undefined ? {} : { folders: rule.folders }),
    ...(rule.fileNames === undefined ? {} : { fileNames: rule.fileNames }),
  };
}
