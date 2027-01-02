import type { Action, JsonValue } from './plan.types.ts';

type Describe = { [K in Action['kind']]: (action: Extract<Action, { kind: K }>) => string };

const names = (items: readonly string[]): string => [...new Set(items)].join(', ');

const show = (value: JsonValue): string => JSON.stringify(value);

function mergedKeys({ patch, replacing = {} }: Extract<Action, { kind: 'mergeJson' }>): string[] {
  const was = (key: string): string => `${key} ${show(replacing[key])} -> `;
  const set = Object.keys(patch).map((key) => (Object.hasOwn(replacing, key) ? `${was(key)}${show(patch[key])}` : key));
  const removed = Object.keys(replacing).filter((key) => !Object.hasOwn(patch, key));
  return [...set, ...removed.map((key) => `${was(key)}removed`)];
}

const DESCRIBE: Describe = {
  writeFile: ({ path, overwrite, adds }) =>
    adds === undefined
      ? `write  ${path}${overwrite ? '' : ' (unless it exists)'}`
      : `add    ${path} keys: ${names(adds)}`,
  mergePackageJson: (action) => `merge  package.json scripts: ${names(Object.keys(action.patch.scripts ?? {}))}`,
  mergeJson: (action) => `merge  ${action.path} keys: ${names(mergedKeys(action))}`,
  appendLines: (action) => `append ${action.path} += ${names(action.lines)}`,
  managedBlock: (action) => {
    const name = action.name === undefined ? '' : ` ${action.name}`;
    return `block  ${action.path} (harness:begin${name}..harness:end${name})`;
  },
  installDeps: (action) => `install ${action.dev.join(', ')}`,
  runCommand: (action) => `run    ${action.command} ${action.args.join(' ')}`,
  normalizeLineEndings: (action) => `eol    ${action.dir} (CRLF to LF)`,
  symlink: (action) => `symlink ${action.path} -> ${action.target}`,
  remove: (action) => `delete ${action.path}`,
  ensureLabels: (action) => `labels ensure ${names(action.labels.map((label) => label.name))} (gh)`,
  notice: (action) => `warning: ${action.message}`,
  handOff: (action) => `leave  ${action.path}${action.pointer ?? ''} to adr sync`,
};

export const describeAction = (action: Action): string => (DESCRIBE[action.kind] as (action: Action) => string)(action);

export const summarize = (actions: readonly Action[]): string[] => actions.map(describeAction);
