import type { ScoreResult } from '../score/score.types.ts';
import type { RuleChange } from './compare.types.ts';

interface Line {
  readonly rule: string;
  readonly key: string;
  readonly place: number;
}

const linesOf = (rules: readonly string[]): readonly Line[] =>
  rules.map((rule, index) => ({
    rule,
    key: `${rules.slice(0, index).filter((earlier) => earlier === rule).length} ${rule}`,
    place: index + 1,
  }));

function changeOf(field: string, before: readonly string[], after: readonly string[]): RuleChange {
  const [old, now] = [linesOf(before), linesOf(after)];
  const [oldKeys, nowKeys] = [old, now].map((lines) => new Set(lines.map(({ key }) => key)));
  const kept = old.filter(({ key }) => nowKeys?.has(key));
  const moved = now
    .filter(({ key }) => oldKeys?.has(key))
    .filter(({ key }, index) => kept[index]?.key !== key)
    .map(({ rule, key, place }) => ({ rule, from: kept.find((line) => line.key === key)?.place ?? place, to: place }));
  return {
    field,
    added: now.filter(({ key }) => !oldKeys?.has(key)).map(({ rule }) => rule),
    removed: old.filter(({ key }) => !nowKeys?.has(key)).map(({ rule }) => rule),
    moved,
  };
}

export function rulesBetween(first: ScoreResult, second: ScoreResult): readonly RuleChange[] | 'not stored' {
  if (first.rules === undefined || second.rules === undefined) return 'not stored';
  const before = new Map(Object.entries(first.rules));
  const after = new Map(Object.entries(second.rules));
  return [...new Set([...before.keys(), ...after.keys()])]
    .map((field) => changeOf(field, before.get(field) ?? [], after.get(field) ?? []))
    .filter(({ added, removed, moved }) => added.length + removed.length + moved.length > 0);
}
