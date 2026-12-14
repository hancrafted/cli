import { readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Lock {
  name?: string;
  packages: Record<string, { version?: string; devDependencies?: Record<string, string> }>;
}

export function promptfooLock(repository: string, name: string): { version: string; lock: Lock } {
  const lock: Lock = JSON.parse(readFileSync(join(repository, 'package-lock.json'), 'utf8'));
  const version = lock.packages['node_modules/promptfoo']?.version;
  if (version === undefined) throw new Error('package-lock.json does not lock promptfoo');
  const isWorkspace = (path: string) => path.startsWith('packages/') || path.startsWith('node_modules/@hancrafted/');
  const kept = Object.entries(lock.packages).filter(([path]) => path !== '' && !isWorkspace(path));
  const root = { devDependencies: { promptfoo: version } };
  return { version, lock: { ...lock, name, packages: { '': root, ...Object.fromEntries(kept) } } };
}
