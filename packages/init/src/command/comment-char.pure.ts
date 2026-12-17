import { effectiveComment } from '../detect/facts.pure.ts';
import type { GitSetting } from '../detect/facts.types.ts';
import type { Answers } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';

export function commentCharConflicts(answers: Answers, localSettings: readonly GitSetting[]): string[] {
  if (!has({ answers }, 'skills') || !effectiveComment(localSettings).startsWith('#')) return [];
  return localSettings
    .filter(({ value }) => value.startsWith('#'))
    .flatMap(({ key, value }) => [
      `conflict comment ${key}`,
      `    ${key} is ${value} in this repository; the commit skill writes Markdown headings that start with #, which git strips as comments, so init would set core.commentChar to ;`,
      `    run \`git config --local --unset ${key}\` or \`git config --local ${key} ';'\`, then run init again`,
    ]);
}
