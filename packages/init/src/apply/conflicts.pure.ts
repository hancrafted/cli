import type { Action, JsonObject, JsonValue } from '../plan/plan.types.ts';
import type { ExistingAt, ProjectSigns } from './conflicts.types.ts';

const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const show = (value: JsonValue): string => JSON.stringify(value);

function parsedObject(existingText: string | undefined): JsonObject {
  if (existingText === undefined) return {};
  try {
    const parsed = JSON.parse(existingText) as JsonValue;
    return isObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

const NPM_TEST_PLACEHOLDER = 'echo "Error: no test specified" && exit 1';

const differs = (current: JsonValue, value: JsonValue): boolean =>
  !(Array.isArray(current) && Array.isArray(value)) && show(current) !== show(value);

type Replaceable = (path: string, current: JsonValue) => boolean;

const nothingReplaceable: Replaceable = () => false;

function npmPlaceholders(signs: ProjectSigns): Replaceable {
  return (path, current) => path === 'type' && current === 'commonjs' && !signs.javaScriptFiles;
}

interface Walk {
  replaceable: Replaceable;
  prefix: string;
}

function replacedValues(existing: JsonObject, patch: JsonObject, walk: Walk): string[] {
  const { replaceable, prefix } = walk;
  return Object.entries(patch).flatMap(([key, value]) => {
    const path = `${prefix}${key}`;
    const current = existing[key];
    if (current === undefined || replaceable(path, current)) return [];
    if (isObject(current) && isObject(value))
      return replacedValues(current, value, { replaceable, prefix: `${path}.` });
    return differs(current, value) ? [`${path} is ${show(current)}, init would set ${show(value)}`] : [];
  });
}

function textAt(existingAt: ExistingAt, path: string): string | undefined {
  const existing = existingAt(path);
  return existing.kind === 'text' ? existing.text : undefined;
}

type Judged = 'writeFile' | 'symlink' | 'remove' | 'mergePackageJson' | 'mergeJson' | 'runCommand';

interface Project {
  existingAt: ExistingAt;
  signs: ProjectSigns;
}

type Judge<K extends Judged> = (action: Extract<Action, { kind: K }>, project: Project) => string[];

function replacedFile(action: Extract<Action, { kind: 'writeFile' }>, { existingAt }: Project): string[] {
  const existing = existingAt(action.path);
  if (!action.overwrite || existing.kind === 'missing') return [];
  return existing.kind === 'text' && existing.text === action.contents ? [] : [`${action.path} exists`];
}

function replacedLink(action: Extract<Action, { kind: 'symlink' }>, { existingAt }: Project): string[] {
  const existing = existingAt(action.path, action.target);
  return existing.kind === 'missing' || (existing.kind === 'link' && existing.ours) ? [] : [`${action.path} exists`];
}

function replacedScripts(action: Extract<Action, { kind: 'mergePackageJson' }>, { existingAt }: Project): string[] {
  const scripts = parsedObject(textAt(existingAt, 'package.json')).scripts;
  const current = isObject(scripts) ? scripts : {};
  return Object.entries(action.patch.scripts ?? {}).flatMap(([name, command]) => {
    const existing = current[name];
    if (existing === undefined || existing === command) return [];
    if (name === 'test' && existing === NPM_TEST_PLACEHOLDER) return [];
    return [`package.json: script "${name}" is ${show(existing)}, init would set ${show(command)}`];
  });
}

function replacedJson(action: Extract<Action, { kind: 'mergeJson' }>, { existingAt, signs }: Project): string[] {
  const replaceable = action.path === 'package.json' ? npmPlaceholders(signs) : nothingReplaceable;
  return replacedValues(parsedObject(textAt(existingAt, action.path)), action.patch, { replaceable, prefix: '' }).map(
    (line) => `${action.path}: ${line}`,
  );
}

const JUDGES: { [K in Judged]: Judge<K> } = {
  writeFile: replacedFile,
  symlink: replacedLink,
  remove: (action, { existingAt }) =>
    existingAt(action.path).kind === 'missing' ? [] : [`${action.path} exists and would be deleted`],
  mergePackageJson: replacedScripts,
  mergeJson: replacedJson,
  runCommand: (action, { existingAt }) =>
    (action.writes ?? []).flatMap((path) =>
      existingAt(path).kind === 'missing' ? [] : [`${path} exists and \`${action.command}\` would rewrite it`],
    ),
};

function conflictsOf(action: Action, project: Project): string[] {
  if (!(action.kind in JUDGES)) return [];
  const judge = JUDGES[action.kind as Judged] as (action: Action, project: Project) => string[];
  return judge(action, project);
}

export function planConflicts(actions: readonly Action[], existingAt: ExistingAt, signs: ProjectSigns): string[] {
  const project = { existingAt, signs };
  return [...new Set(actions.flatMap((action) => conflictsOf(action, project)))];
}
