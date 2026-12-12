interface ClosureKey {
  undefinedHeadings?: unknown;
}

export function closesSpine(rule: ClosureKey): boolean {
  return rule.undefinedHeadings === 'forbid';
}

export function writesClosureBeyondDefault(rule: ClosureKey): boolean {
  return 'undefinedHeadings' in rule && rule.undefinedHeadings !== 'allow';
}
