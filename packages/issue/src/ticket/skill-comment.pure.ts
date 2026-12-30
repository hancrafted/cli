import { anyText, listOf, objectOf } from '../config/shape.pure.ts';
import type { LabelsOfSkill, SkillActs, SkillMark } from './skill-comment.types.ts';

const MARK = '<!-- hancrafted skill triage-ticket';

const FIRST_LINE = /^<!-- hancrafted skill triage-ticket (\{.*\}) -->\s*(?:\n|$)/;

const NO_LABELS: LabelsOfSkill = { set: [], removed: [] };

export const NO_SKILL_ACTS: SkillActs = { said: NO_LABELS, trusted: NO_LABELS, isUnreadable: false };

export const labelsOfSkill = objectOf({ required: { set: listOf(anyText), removed: listOf(anyText) } });

function labelsFrom(text: string): SkillMark {
  try {
    const read: unknown = JSON.parse(text);
    return labelsOfSkill(read, 'mark').length === 0 ? (read as LabelsOfSkill) : 'unreadable';
  } catch {
    return 'unreadable';
  }
}

export function skillMarkOf(text: string): SkillMark | undefined {
  if (!text.startsWith(MARK)) return undefined;
  const labels = FIRST_LINE.exec(text)?.[1];
  return labels === undefined ? 'unreadable' : labelsFrom(labels);
}

const isReadable = (mark: SkillMark): mark is LabelsOfSkill => mark !== 'unreadable';

const together = (marks: readonly SkillMark[]): LabelsOfSkill => {
  const readable = marks.filter(isReadable);
  return { set: readable.flatMap(({ set }) => set), removed: readable.flatMap(({ removed }) => removed) };
};

export const skillActsOf = (all: readonly SkillMark[], byWriters: readonly SkillMark[]): SkillActs => ({
  said: together(all),
  trusted: together(byWriters),
  isUnreadable: all.includes('unreadable'),
});
