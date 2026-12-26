import { hostPathOf, readHostDirectory, readHostUtf8 } from '../platform/node-host.impure.ts';
import { targetStep } from './target-step.pure.ts';
import type { TargetRead } from './target.types.ts';

export function readTarget(root: string, path: string): TargetRead {
  const segments = path.split('/');
  for (const [index, name] of segments.entries()) {
    const step = targetStep(readHostDirectory(hostPathOf(root, segments.slice(0, index))), {
      at: segments.slice(0, index + 1).join('/'),
      name,
      wanted: index === segments.length - 1 ? 'file' : 'directory',
    });
    if (step.kind !== 'found') return step;
  }

  const text = readHostUtf8(hostPathOf(root, segments));
  return text === undefined
    ? { kind: 'refused', cause: `${path} cannot be read as UTF-8 text` }
    : { kind: 'text', text };
}
