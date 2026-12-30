const plainLogin = (login: string): string =>
  login
    .toLowerCase()
    .replace(/^app\//, '')
    .replace(/\[bot\]$/, '');

export const sameLogin = (left: string | undefined, right: string | undefined): boolean | undefined =>
  left === undefined || right === undefined ? undefined : plainLogin(left) === plainLogin(right);
