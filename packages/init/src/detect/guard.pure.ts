import type { Facts } from '../plan/facts.types.ts';

export type StopReason = 'unsupported' | 'brownfield';

export class HarnessStop extends Error {
  readonly reason: StopReason;

  constructor(message: string, reason: StopReason) {
    super(message);
    this.name = 'HarnessStop';
    this.reason = reason;
  }
}

const UPDATE_SKILL =
  'the harness-update agent skill (npx skills add hancrafted/typescript-ai-harness --skill harness-update)';

export function assertCanApply(facts: Facts): void {
  if (facts.packageManager !== 'npm') {
    throw new HarnessStop(
      `Package manager "${facts.packageManager}" is not supported yet (npm only). Nothing was changed.`,
      'unsupported',
    );
  }
  if (facts.host !== 'github' && facts.host !== 'none') {
    throw new HarnessStop(
      `Git host "${facts.host}" is not supported yet (GitHub only). Nothing was changed.`,
      'unsupported',
    );
  }
  if (facts.existing.length) {
    const found = facts.existing.map((finding) => `  - ${finding.where}: ${finding.what}`).join('\n');
    throw new HarnessStop(
      `Found an existing harness or toolchain. This CLI only sets up new projects.\n${found}\n` +
        `Use ${UPDATE_SKILL} to move this project over. Nothing was changed.`,
      'brownfield',
    );
  }
}
