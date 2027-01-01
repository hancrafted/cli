const LISTED_FILES = 10;

export function dirtySkillWarning(skill: string, files: readonly string[]): string | undefined {
  if (files.length === 0) return undefined;
  const listed = files.slice(0, LISTED_FILES).join(', ');
  const more = files.length > LISTED_FILES ? `, and ${files.length - LISTED_FILES} more` : '';
  return `warning: skills/${skill} has uncommitted changes: ${listed}${more}\nevals grades the committed HEAD, not them; commit them or pass --ref <commit>\n`;
}
