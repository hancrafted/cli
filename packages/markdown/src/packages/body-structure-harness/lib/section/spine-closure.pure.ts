interface ClosureKey {
  unknownHeadings?: unknown;
}

export function closesSpine(rule: ClosureKey): boolean {
  return rule.unknownHeadings === 'forbidden';
}

export function writesClosureBeyondDefault(rule: ClosureKey): boolean {
  return 'unknownHeadings' in rule && rule.unknownHeadings !== 'allowed';
}
