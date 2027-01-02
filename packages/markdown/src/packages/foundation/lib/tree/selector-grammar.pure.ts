const SEPARATOR = '/';

const ROOT_FOLDER = './';

const REFUSED_GLOB_CHARACTERS: readonly string[] = ['*', '?', '[', ']', '{', '}'];

function carriesWildcard(token: string): boolean {
  return REFUSED_GLOB_CHARACTERS.some((character) => token.includes(character));
}

const isStep = (segment: string): boolean => segment !== '' && segment !== '.' && segment !== '..';

const withoutSlash = (token: string): string => (token.endsWith(SEPARATOR) ? token.slice(0, -1) : token);

const isPlainPath = (path: string): boolean => path === '.' || path.split(SEPARATOR).every(isStep);

function brokenPathWayOut(token: string): string | undefined {
  if (token === '') return 'must be a folder with a slash at its end, such as docs/';
  if (carriesWildcard(token)) return `"${token}" has a wildcard; name each folder by itself, such as docs/`;
  if (token.startsWith(SEPARATOR)) return `"${token}" starts at the root of the disk; name a folder below --root`;
  if (isPlainPath(withoutSlash(token))) return undefined;
  return `"${token}" has an empty step, "." or ".."; write the plain path, such as docs/product/`;
}

export function folderWayOut(token: string): string | undefined {
  const wayOut = brokenPathWayOut(token);
  if (wayOut !== undefined || token.endsWith(SEPARATOR)) return wayOut;
  return `"${token}" must end with a slash: ${token}${SEPARATOR}`;
}

export const isFolderToken = (token: string): boolean => folderWayOut(token) === undefined;

export function isFileNameToken(token: string): boolean {
  return token !== '' && token !== '.' && token !== '..' && !token.includes(SEPARATOR) && !carriesWildcard(token);
}

export const fileNameWayOut = (token: string): string | undefined =>
  isFileNameToken(token) ? undefined : `"${token}" must be the name of one file, without a folder or a wildcard`;

export function folderOf(path: string): string {
  const lastSeparator = path.lastIndexOf(SEPARATOR);
  return lastSeparator === -1 ? ROOT_FOLDER : path.slice(0, lastSeparator + 1);
}

export function fileNameOf(path: string): string {
  return path.slice(path.lastIndexOf(SEPARATOR) + 1);
}
