import type { TicketComment } from './ticket.types.ts';
import type { Tracker } from './tracker.types.ts';

export interface LabelsOfSkill {
  readonly set: readonly string[];
  readonly removed: readonly string[];
}

export type SkillMark = LabelsOfSkill | 'unreadable';

export interface SkillActs {
  readonly said: LabelsOfSkill;
  readonly trusted: LabelsOfSkill;
  readonly isUnreadable: boolean;
}

export interface SkillActsAsked {
  readonly comments: readonly TicketComment[];
  readonly mayWrite: Tracker['mayWrite'];
}
