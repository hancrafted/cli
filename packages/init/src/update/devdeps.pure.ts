import type { Action } from '../plan/plan.types.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Locator, Part } from './part.types.ts';

const PACKAGE_FILE = relPath('package.json');

const PREFIX = '/devDependencies/';

const EXACT = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]*)?$/;

const RANGE = /^[~^]\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]*)?$/;

interface Spec {
  readonly name: string;
  readonly version: string;
  readonly owned: boolean;
}

function specOf(text: string): Spec {
  const at = text.lastIndexOf('@');
  const name = at > 0 ? text.slice(0, at) : text;
  const range = at > 0 ? text.slice(at + 1) : '';
  if (EXACT.test(range)) return { name, version: `~${range}`, owned: true };
  if (RANGE.test(range)) return { name, version: range, owned: true };
  return { name, version: range === '' ? 'latest' : range, owned: false };
}

export const specName = (text: string): string => specOf(text).name;

export function unionRange(text: string): string | undefined {
  const { version, owned } = specOf(text);
  return owned || !text.includes('@', 1) ? undefined : version;
}

const pointerOf = (name: string): string => `${PREFIX}${name.replaceAll('~', '~0').replaceAll('/', '~1')}`;

function partOf({ name, version, owned }: Spec): Part {
  const locator: Locator = { kind: 'json', path: PACKAGE_FILE, pointer: pointerOf(name) };
  return {
    key: partKey(locator),
    locator,
    policy: owned ? 'tool' : 'union',
    shipped: { text: JSON.stringify(version) },
  };
}

export function devDependencyParts(actions: readonly Action[]): Part[] {
  return actions.flatMap((action) => (action.kind === 'installDeps' ? action.dev.map(specOf).map(partOf) : []));
}

export const isDevDependency = ({ locator }: Pick<Part, 'locator'>): boolean =>
  locator.kind === 'json' && locator.path === PACKAGE_FILE && locator.pointer.startsWith(PREFIX);

export function dependencyName({ locator }: Pick<Part, 'locator'>): string {
  if (locator.kind !== 'json') return '';
  return locator.pointer.slice(PREFIX.length).replaceAll('~1', '/').replaceAll('~0', '~');
}

export function installSpec(part: Part): string {
  const version = 'text' in part.shipped ? (JSON.parse(part.shipped.text) as string) : 'latest';
  return `${dependencyName(part)}@${version}`;
}
