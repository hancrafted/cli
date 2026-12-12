const SEPARATOR = '/';

const ROOT_FOLDER = './';

const REFUSED_GLOB_CHARACTERS: readonly string[] = ['*', '?', '[', ']', '{', '}'];

function carriesWildcard(token: string): boolean {
  return REFUSED_GLOB_CHARACTERS.some((character) => token.includes(character));
}

export function isFolderToken(token: string): boolean {
  if (carriesWildcard(token)) return false;
  if (token === ROOT_FOLDER) return true;
  if (!token.endsWith(SEPARATOR) || token.startsWith(SEPARATOR)) return false;

  return token
    .slice(0, -SEPARATOR.length)
    .split(SEPARATOR)
    .every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

export function isFileNameToken(token: string): boolean {
  return token !== '' && token !== '.' && token !== '..' && !token.includes(SEPARATOR) && !carriesWildcard(token);
}

export function folderOf(path: string): string {
  const lastSeparator = path.lastIndexOf(SEPARATOR);
  return lastSeparator === -1 ? ROOT_FOLDER : path.slice(0, lastSeparator + 1);
}

export function fileNameOf(path: string): string {
  return path.slice(path.lastIndexOf(SEPARATOR) + 1);
}
