import { filledText, listOf, objectOf } from '../config/shape.pure.ts';
import type { LabelsOfSkill, SkillActs, SkillMark } from './skill-comment.types.ts';

const VALID_MARK = /^<!-- hancrafted skill triage-ticket (\{.*\}) -->\s*(?:\n|$)/;

const START_OF_A_MARK = /<!--\s*hancrafted\s*skill\s*triage-ticket/i;

const VISIBLE_LINE = /Triage\s+by\s+the\s+skill\s+`?triage-ticket/i;

const BEGINS_WITH_THE_VISIBLE_LINE = new RegExp(String.raw`^\**${VISIBLE_LINE.source}`, 'i');

const NO_LABELS: LabelsOfSkill = { set: [], removed: [] };

export const NO_SKILL_ACTS: SkillActs = { said: NO_LABELS, trusted: NO_LABELS, isUnreadable: false };

export const labelsOfSkill = objectOf({ required: { set: listOf(filledText), removed: listOf(filledText) } });

const trimmed = (labels: readonly string[]): readonly string[] => labels.map((label) => label.trim());

function labelsFrom(text: string): SkillMark {
  try {
    const read: unknown = JSON.parse(text);
    if (labelsOfSkill(read, 'mark').length > 0) return 'unreadable';
    const { set, removed } = read as LabelsOfSkill;
    return set.length + removed.length === 0 ? 'unreadable' : { set: trimmed(set), removed: trimmed(removed) };
  } catch {
    return 'unreadable';
  }
}

const hasMoreThanOneMark = (text: string): boolean => text.split(START_OF_A_MARK).length > 2;

export function skillMarkOf(text: string): SkillMark | undefined {
  if (hasMoreThanOneMark(text)) return 'unreadable';
  const labels = VALID_MARK.exec(text.trimStart())?.[1];
  if (labels !== undefined) return labelsFrom(labels);
  return START_OF_A_MARK.test(text) || VISIBLE_LINE.test(text) ? 'unreadable' : undefined;
}

export function isCommentOfTheSkill(text: string): boolean {
  const comment = text.trimStart();
  return comment.search(START_OF_A_MARK) === 0 || BEGINS_WITH_THE_VISIBLE_LINE.test(comment);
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
