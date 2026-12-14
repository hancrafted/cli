import path from 'node:path';

export function fixtureFolder(skillFolder: string, name: string): string {
  const folder = path.resolve(skillFolder, 'fixtures');
  const resolved = path.resolve(folder, name);
  if (name === '' || path.isAbsolute(name) || !resolved.startsWith(`${folder}${path.sep}`)) {
    throw new Error(`fixture "${name}" must name a folder under ${folder}`);
  }
  return resolved;
}
