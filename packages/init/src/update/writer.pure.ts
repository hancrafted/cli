const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

interface Version {
  readonly core: readonly number[];
  readonly prerelease: readonly string[];
}

function parseVersion(text: string): Version {
  const match = VERSION.exec(text);
  if (!match) throw new Error(`"${text}" is not a version like 1.2.3`);
  return { core: [match[1], match[2], match[3]].map(Number), prerelease: match[4]?.split('.') ?? [] };
}

const NUMERIC = /^\d+$/;

function compareIdentifiers(left: string, right: string): number {
  const leftNumeric = NUMERIC.test(left);
  const rightNumeric = NUMERIC.test(right);
  if (leftNumeric && rightNumeric) return Number(left) - Number(right);
  if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
  return left < right ? -1 : left > right ? 1 : 0;
}

function comparePrerelease(left: readonly string[], right: readonly string[]): number {
  if (left.length === 0 || right.length === 0) return right.length - left.length;
  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    const order = compareIdentifiers(left[index], right[index]);
    if (order !== 0) return order;
  }
  return left.length - right.length;
}

function compareVersions(left: Version, right: Version): number {
  for (let index = 0; index < 3; index += 1) {
    const order = left.core[index] - right.core[index];
    if (order !== 0) return order;
  }
  return comparePrerelease(left.prerelease, right.prerelease);
}

export const writerIsAhead = (writer: string, binary: string): boolean =>
  compareVersions(parseVersion(writer), parseVersion(binary)) > 0;

export const isVersion = (text: string): boolean => VERSION.test(text);
