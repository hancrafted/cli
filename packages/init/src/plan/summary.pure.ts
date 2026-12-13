import type { Action } from './plan.types.ts';

type Describe = { [K in Action['kind']]: (action: Extract<Action, { kind: K }>) => string };

const names = (items: readonly string[]): string => [...new Set(items)].join(', ');

const DESCRIBE: Describe = {
  writeFile: (action) => `write  ${action.path}${action.overwrite ? '' : ' (unless it exists)'}`,
  mergePackageJson: (action) => `merge  package.json scripts: ${names(Object.keys(action.patch.scripts ?? {}))}`,
  mergeJson: (action) => `merge  ${action.path} keys: ${names(Object.keys(action.patch))}`,
  appendLines: (action) => `append ${action.path} += ${names(action.lines)}`,
  managedBlock: (action) => `block  ${action.path} (harness:begin..harness:end)`,
  installDeps: (action) => `install ${action.dev.join(', ')}`,
  runCommand: (action) => `run    ${action.command} ${action.args.join(' ')}`,
  normalizeLineEndings: (action) => `eol    ${action.dir} (CRLF to LF)`,
  symlink: (action) => `symlink ${action.path} -> ${action.target}`,
  remove: (action) => `delete ${action.path}`,
  ensureLabels: (action) => `labels ensure ${names(action.labels.map((label) => label.name))} (gh)`,
  notice: (action) => `warning: ${action.message}`,
};

export const describeAction = (action: Action): string => (DESCRIBE[action.kind] as (action: Action) => string)(action);

export const summarize = (actions: readonly Action[]): string[] => actions.map(describeAction);
