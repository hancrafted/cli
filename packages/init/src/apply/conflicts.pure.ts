import { decide } from '../update/decide.pure.ts';
import { isDevDependency } from '../update/devdeps.pure.ts';
import { extract } from '../update/extract.pure.ts';
import { partKey, pathOf, relPath } from '../update/locator.pure.ts';
import type { Recorded } from '../update/manifest.types.ts';
import type { Digest, Locator, Part, PartKey } from '../update/part.types.ts';
import { partsOf } from '../update/parts.pure.ts';
import type { Action, JsonValue } from '../plan/plan.types.ts';
import type { ExistingAt } from './conflicts.types.ts';

const NPM_TEST_PLACEHOLDER = 'echo "Error: no test specified" && exit 1';

const NOT_TEXT = '(not text)';

const NOT_OUR_LINK = '(not our link)';

const show = (value: JsonValue): string => JSON.stringify(value);

const digest = (text: string): Digest => text.replaceAll('\r\n', '\n') as Digest;

const pointerOf = (dotted: string): string =>
  `/${dotted
    .split('.')
    .map((segment) => segment.replaceAll('~', '~0').replaceAll('/', '~1'))
    .join('/')}`;

const unescaped = (segment: string): string => segment.replaceAll('~1', '/').replaceAll('~0', '~');

interface Candidate {
  readonly part: Part;
  readonly say: (current: string) => string;
}

type JsonLocator = Extract<Locator, { kind: 'json' }>;

function jsonLine(locator: JsonLocator, shipped: string, current: string): string {
  const segments = locator.pointer.slice(1).split('/').map(unescaped);
  if (locator.path === 'package.json' && segments[0] === 'scripts' && segments.length === 2) {
    return `package.json: script "${segments[1]}" is ${current}, init would set ${shipped}`;
  }
  return `${locator.path}: ${segments.join('.')} is ${current}, init would set ${shipped}`;
}

function sayOf(part: Part): (current: string) => string {
  const { locator } = part;
  if (locator.kind === 'json') {
    const shipped = 'text' in part.shipped ? part.shipped.text : '';
    return (current) => jsonLine(locator, shipped, current);
  }
  return () => `${locator.kind === 'skill' ? locator.name : locator.path} exists`;
}

function fileLocator(path: string): Locator {
  return { kind: 'file', path: relPath(path) };
}

function filePart(path: string, shipped: Part['shipped']): Part {
  const locator = fileLocator(path);
  return { key: partKey(locator), locator, policy: 'tool', shipped };
}

function candidatesOf(actions: readonly Action[], version: string): Candidate[] {
  const planned = partsOf(actions, version)
    .filter((part) => !isDevDependency(part) && part.locator.kind !== 'skill')
    .map((part): Candidate => ({ part, say: sayOf(part) }));
  const removed = actions.flatMap((action) =>
    action.kind === 'remove'
      ? [{ part: filePart(action.path, { retired: true }), say: () => `${action.path} exists and would be deleted` }]
      : [],
  );
  const rewritten = actions.flatMap((action) =>
    action.kind === 'runCommand'
      ? (action.writes ?? []).map((path) => ({
          part: filePart(path, { text: [action.command, ...action.args].join(' ') }),
          say: () => `${path} exists and \`${action.command}\` would rewrite it`,
        }))
      : [],
  );
  return [...planned, ...removed, ...rewritten];
}

function placeholderBases(actions: readonly Action[]): Map<PartKey, Recorded> {
  const known = new Map<PartKey, Recorded>();
  const know = (locator: Locator, value: JsonValue): void => {
    known.set(partKey(locator), { policy: 'tool', digest: digest(show(value)) });
  };
  know({ kind: 'json', path: relPath('package.json'), pointer: '/scripts/test' }, NPM_TEST_PLACEHOLDER);
  for (const action of actions) {
    if (action.kind !== 'mergeJson') continue;
    for (const [dotted, value] of Object.entries(action.replacing ?? {})) {
      know({ kind: 'json', path: relPath(action.path), pointer: pointerOf(dotted) }, value);
    }
  }
  return known;
}

function linkCurrent({ part }: Candidate, existingAt: ExistingAt): string | undefined {
  const target = 'text' in part.shipped ? part.shipped.text : undefined;
  const found = existingAt(pathOf(part.locator), target);
  if (found.kind === 'missing') return undefined;
  return found.kind === 'link' && found.ours ? target : NOT_OUR_LINK;
}

function currentOf(candidate: Candidate, existingAt: ExistingAt): string | undefined {
  const { locator } = candidate.part;
  if (locator.kind === 'link') return linkCurrent(candidate, existingAt);
  const found = existingAt(pathOf(locator));
  if (found.kind === 'missing') return undefined;
  return found.kind === 'text' ? extract(locator, found.text) : NOT_TEXT;
}

export function planConflicts(actions: readonly Action[], existingAt: ExistingAt, version: string): string[] {
  const bases = placeholderBases(actions);
  const lines = candidatesOf(actions, version).flatMap((candidate) => {
    const current = currentOf(candidate, existingAt);
    const decision = decide(candidate.part, { current, base: bases.get(candidate.part.key), force: 'off', digest });
    return decision.do === 'conflict' && current !== undefined ? [candidate.say(current)] : [];
  });
  return [...new Set(lines)];
}
