import { skillActsOf, skillMarkOf } from './skill-comment.pure.ts';
import type { SkillActs, SkillActsAsked } from './skill-comment.types.ts';

export async function readSkillActs({ comments, mayWrite }: SkillActsAsked): Promise<SkillActs> {
  const marked = comments.flatMap(({ author, text }) => {
    const mark = skillMarkOf(text);
    return mark === undefined ? [] : [{ author, mark }];
  });
  const trusted = await Promise.all(marked.map(({ author }) => mayWrite(author)));
  return skillActsOf(
    marked.map(({ mark }) => mark),
    marked.filter((_each, index) => trusted[index] === true).map(({ mark }) => mark),
  );
}
