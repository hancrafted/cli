const LISTED_FILES = 10;

export function dirtySkillWarning(folder: string, files: readonly string[]): string | undefined {
  if (files.length === 0) return undefined;
  const listed = files.slice(0, LISTED_FILES).join(', ');
  const more = files.length > LISTED_FILES ? `, and ${files.length - LISTED_FILES} more` : '';
  return `warning: ${folder} has uncommitted changes: ${listed}${more}\neval grades the committed HEAD, not them; commit them or pass --ref <commit>\n`;
}

export interface WatchedFolder {
  readonly folder: string;
  readonly pathspec: string;
}

export function watchedFolders(
  skill: string,
  providers: readonly { readonly skills?: { readonly folder: string } }[],
): WatchedFolder[] {
  const collections = providers.flatMap(({ skills }) => (skills === undefined ? [] : [skills.folder]));
  const single = `skills/${skill}`;
  return [
    ...(collections.length === providers.length && providers.length > 0 ? [] : [{ folder: single, pathspec: single }]),
    ...[...new Set(collections)].map((folder) => ({ folder, pathspec: `:(top)${folder}` })),
  ];
}
