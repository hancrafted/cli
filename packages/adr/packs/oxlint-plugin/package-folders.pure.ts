export const KEBAB_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface PlaceInPackage {
  readonly names: readonly string[];
  readonly path: string;
}

const folderSource = (folder: string): string =>
  folder
    .split('/')
    .map((name) => (name === '*' ? '([^/]+)' : name.replace(/[.+?^${}()|[\]\\]/g, '\\$&')))
    .join('/');

function placeBelow(file: string, folder: string, rest: string): readonly PlaceInPackage[] {
  const match = new RegExp(`^${folderSource(folder)}/(${rest})$`).exec(file);
  return match === null ? [] : [{ names: match.slice(1, -1), path: match[match.length - 1] }];
}

export const placesInPackages = (file: string, packageFolders: readonly string[]): readonly PlaceInPackage[] =>
  packageFolders
    .flatMap((folder) => placeBelow(file, folder, '.+'))
    .toSorted((left, right) => left.path.length - right.path.length);

export const placesBesidePackages = (file: string, packageFolders: readonly string[]): readonly PlaceInPackage[] =>
  packageFolders
    .filter((folder) => folder.endsWith('/*'))
    .flatMap((folder) => placeBelow(file, folder.slice(0, -2), '[^/]+'));
