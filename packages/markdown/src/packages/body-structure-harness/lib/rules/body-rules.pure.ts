import type { Selection } from '../../../foundation/lib/rules/rule-selection.types.ts';
import {
  selectionFor as pathSelectionFor,
  reaches,
  selectorMatches,
} from '../../../foundation/lib/rules/rule-selection.pure.ts';
import type { BodyStructureRule } from '../../section.ts';

function typeMatches(rule: BodyStructureRule, type: string | undefined): boolean {
  if (rule.types === undefined) return true;
  return type !== undefined && rule.types.includes(type);
}

export function bodySelectionFor(rule: BodyStructureRule, path: string, type: string | undefined): Selection {
  return typeMatches(rule, type) ? pathSelectionFor(rule, path) : 'unselected';
}

export function winnerFor(
  path: string,
  type: string | undefined,
  rules: readonly BodyStructureRule[],
): BodyStructureRule | undefined {
  return rules.find((rule) => bodySelectionFor(rule, path, type) === 'selected');
}

export function candidatesFor(path: string, rules: readonly BodyStructureRule[]): readonly BodyStructureRule[] {
  const reaching = rules.filter((rule) => reaches(rule, path));
  const last = reaching.findIndex((rule) => rule.types === undefined);
  return last === -1 ? reaching : reaching.slice(0, last + 1);
}

export function pathsToOpen(paths: readonly string[], rules: readonly BodyStructureRule[]): readonly string[] {
  return paths.filter((path) => candidatesFor(path, rules).length > 0);
}

export function pathsToAudit(paths: readonly string[], rules: readonly BodyStructureRule[]): readonly string[] {
  return paths.filter(
    (path) =>
      candidatesFor(path, rules).length > 0 ||
      rules.some((rule) => rule.types !== undefined && selectorMatches(rule, path)),
  );
}
