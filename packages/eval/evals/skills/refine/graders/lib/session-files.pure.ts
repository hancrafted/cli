export interface SessionFile {
  readonly path: string;
  readonly content: string;
}

export const changedSessionFile = (files: Readonly<Record<string, string>>, name: string): SessionFile | undefined => {
  const found = Object.entries(files).find(([path]) => path.endsWith(`/${name}`));
  return found === undefined ? undefined : { path: found[0], content: found[1] };
};
