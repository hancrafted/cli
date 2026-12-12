import type { RuleAudit } from '../../../response-contract/index.ts';
import type { RuleHead, Selection, TallyReading } from './rule-selection.types.ts';

interface Tally {
  won: number;
  shadowed: number;
  excluded: number;
  shadowedBy: Set<number>;
}

interface Attribution {
  winner: number;
  shadowed: readonly number[];
  excluded: readonly number[];
}

function attributionFor<R, F>(file: F, rules: readonly R[], selection: (rule: R, file: F) => Selection): Attribution {
  const verdicts = rules.map((rule) => selection(rule, file));
  const selected = verdicts.flatMap((verdict, position) => (verdict === 'selected' ? [position] : []));
  return {
    winner: selected.length > 0 ? selected[0] : -1,
    shadowed: selected.slice(1),
    excluded: verdicts.flatMap((verdict, position) => (verdict === 'excluded' ? [position] : [])),
  };
}

function countAll<R, F>(
  files: readonly F[],
  rules: readonly R[],
  selection: TallyReading<R, F>['selection'],
): readonly Tally[] {
  const tallies: readonly Tally[] = rules.map(() => ({
    won: 0,
    shadowed: 0,
    excluded: 0,
    shadowedBy: new Set<number>(),
  }));
  for (const file of files) {
    const attribution = attributionFor(file, rules, selection);
    if (attribution.winner !== -1) tallies[attribution.winner].won += 1;
    for (const position of attribution.shadowed) {
      tallies[position].shadowed += 1;
      tallies[position].shadowedBy.add(attribution.winner);
    }
    for (const position of attribution.excluded) tallies[position].excluded += 1;
  }
  return tallies;
}

export function tallyRules<R extends RuleHead, F>(
  files: readonly F[],
  rules: readonly R[],
  reading: TallyReading<R, F>,
): readonly RuleAudit[] {
  const tallies = countAll(files, rules, reading.selection);
  return rules.map((rule, position) => ({
    rule: { ruleId: rule.ruleId, selector: reading.refOf(rule), intent: rule.intent },
    won: tallies[position].won,
    shadowed: tallies[position].shadowed,
    shadowedBy: [...tallies[position].shadowedBy]
      .sort((left, right) => left - right)
      .map((index) => rules[index].ruleId),
    excluded: tallies[position].excluded,
  }));
}
