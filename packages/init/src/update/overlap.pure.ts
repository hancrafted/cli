import { pathOf } from './locator.pure.ts';
import type { InFileLocator, Locator, Part } from './part.types.ts';

const isTextOfTheFile = ({ locator, policy }: Part): boolean => locator.kind === 'yaml' && policy === 'union';

const isInFile = (locator: Locator): locator is InFileLocator => locator.kind !== 'file' && locator.kind !== 'link';

function nestedIn(host: Part, parts: readonly Part[]): Part {
  const { locator } = host;
  if (locator.kind !== 'file') return host;
  const nested = parts
    .filter((part) => !isTextOfTheFile(part))
    .map((part) => part.locator)
    .filter(isInFile)
    .filter((inner) => pathOf(inner) === locator.path);
  return nested.length === 0 ? host : { ...host, locator: { ...locator, nested } };
}

export const nestParts = (parts: readonly Part[]): Part[] => parts.map((host) => nestedIn(host, parts));
