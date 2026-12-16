import type { Digester } from '../update/digest.types.ts';
import { partKey, relPath } from '../update/locator.pure.ts';
import type { Recorded } from '../update/manifest.types.ts';
import type { Locator, PartKey } from '../update/part.types.ts';
import type { Action, JsonValue } from './plan.types.ts';

const NPM_TEST_PLACEHOLDER = 'echo "Error: no test specified" && exit 1';

const pointerOf = (dotted: string): string =>
  `/${dotted
    .split('.')
    .map((segment) => segment.replaceAll('~', '~0').replaceAll('/', '~1'))
    .join('/')}`;

export function placeholderBases(actions: readonly Action[], digest: Digester): Record<PartKey, Recorded> {
  const known = new Map<PartKey, Recorded>();
  const know = (locator: Locator, value: JsonValue): void => {
    known.set(partKey(locator), { policy: 'tool', digest: digest(JSON.stringify(value)) });
  };
  know({ kind: 'json', path: relPath('package.json'), pointer: '/scripts/test' }, NPM_TEST_PLACEHOLDER);
  for (const action of actions) {
    if (action.kind !== 'mergeJson') continue;
    for (const [dotted, value] of Object.entries(action.replacing ?? {})) {
      know({ kind: 'json', path: relPath(action.path), pointer: pointerOf(dotted) }, value);
    }
  }
  return Object.fromEntries(known) as Record<PartKey, Recorded>;
}
