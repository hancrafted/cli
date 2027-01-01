import type { ListChange } from './edit.types.ts';

interface Kept {
  readonly before: number;
  readonly after: number;
}

function keptItems(before: readonly unknown[], after: readonly string[]): Kept[] {
  const kept: Kept[] = [];
  let next = 0;
  for (const [index, item] of after.entries()) {
    const found = before.indexOf(item, next);
    if (found === -1) continue;
    kept.push({ before: found, after: index });
    next = found + 1;
  }
  return kept;
}

export function listChanges(before: readonly unknown[], after: readonly string[]): ListChange[] {
  const kept = [...keptItems(before, after), { before: before.length, after: after.length }];
  const changes = kept.map((end, index) => {
    const last = kept[index - 1] ?? { before: -1, after: -1 };
    const start = last.before + 1;
    return { start, removedCount: end.before - start, added: after.slice(last.after + 1, end.after) };
  });
  return changes.filter(({ removedCount, added }) => removedCount > 0 || added.length > 0);
}
