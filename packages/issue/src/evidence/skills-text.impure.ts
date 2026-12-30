import type { Assets } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceSkillText, skillText } from '../triage/run-triage.impure.ts';
import { asksForEvidence } from './asks-for-evidence.pure.ts';

export const skillsSent = (assets: Assets, config: TriageConfig): string =>
  asksForEvidence(config) ? `${skillText(assets)}${evidenceSkillText(assets)}` : skillText(assets);
