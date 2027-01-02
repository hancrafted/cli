import { isAbsolute, join } from 'node:path';

import { parse } from 'yaml';

import { checkModules } from '../../foundation/lib/config/module-sections.pure.ts';
import { readHostFile } from '../../foundation/lib/platform/node-host.impure.ts';
import type { MarkdownConfigs, MarkdownReading } from '../index.ts';
import { CONFIG_MODULES } from '../module-set.ts';

export const checkedText = (text: string) =>
  checkModules((parse(text) as { markdown?: unknown }).markdown, CONFIG_MODULES);

export function checkedFile(path: string) {
  const file = readHostFile(path);
  if (file.kind === 'failed') throw new Error(`${path} cannot be read: ${file.errorCode}`);
  return checkedText(file.text);
}

const isThere = (path: string): boolean => readHostFile(path).kind === 'text';

export function configsOnDisk(root: string, file = 'hancrafted.config.yaml'): MarkdownConfigs {
  const placed = (path: string): string => (isAbsolute(path) ? path : join(root, path));
  const readingOf = (path: string): MarkdownReading => {
    if (!isThere(placed(path))) {
      return { file: path, faults: [{ code: 'CONFIG_NOT_FOUND', location: path }], lines: [] };
    }
    const { value, faults } = checkedFile(placed(path));
    const located = faults.map(({ code, key }) => ({ code, location: ['markdown', ...key].join('.') }));
    return { file: path, settings: value, faults: located, lines: [] };
  };
  return {
    ofCall: readingOf(file),
    fileIn: (folder) => (isThere(placed(join(folder, file))) ? file : undefined),
    read: async (path) => readingOf(path),
    readIn: async (folder) => (isThere(placed(join(folder, file))) ? readingOf(`${folder}/${file}`) : undefined),
  };
}
