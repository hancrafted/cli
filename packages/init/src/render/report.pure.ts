import { mergeObjects } from '../plan/json-merge.pure.ts';
import type { Action } from '../plan/plan.types.ts';
import type { RenderedFile, RenderReport, ReportInput } from './report.types.ts';

type FileOf = { [K in Action['kind']]: (action: Extract<Action, { kind: K }>) => RenderedFile | undefined };

const none = (): undefined => undefined;

const FILE_OF: FileOf = {
  writeFile: (action) => ({ path: action.path, owner: { kind: 'file', policy: action.overwrite ? 'tool' : 'seed' } }),
  mergeJson: (action) => ({ path: action.path, owner: { kind: 'json', policy: 'tool' }, patch: action.patch }),
  appendLines: (action) => ({ path: action.path, owner: { kind: 'line', policy: 'union' } }),
  symlink: (action) => ({ path: action.path, owner: { kind: 'link', policy: 'tool' }, target: action.target }),
  managedBlock: (action) => ({
    path: action.path,
    owner: { kind: 'block', policy: 'tool' },
    marker: action.comment,
    ...(action.name ? { block: action.name } : {}),
  }),
  mergePackageJson: none,
  installDeps: none,
  runCommand: none,
  normalizeLineEndings: none,
  remove: none,
  ensureLabels: none,
  notice: none,
  handOff: none,
};

const fileOf = (action: Action): RenderedFile | undefined =>
  (FILE_OF[action.kind] as (action: Action) => RenderedFile | undefined)(action);

function scriptFilesOf(action: Action): RenderedFile[] {
  if (action.kind !== 'runCommand') return [];
  const command = [action.command, ...action.args].join(' ');
  return (action.writes ?? []).map((path) => ({ path, owner: { kind: 'file', policy: 'seed' }, command }));
}

function filesOf(actions: Action[]): RenderedFile[] {
  const byKey = new Map<string, RenderedFile>();
  for (const file of actions.flatMap((action) => [fileOf(action), ...scriptFilesOf(action)])) {
    if (!file) continue;
    const key = `${file.path}#${file.block ?? ''}`;
    const earlier = byKey.get(key);
    if (!earlier) byKey.set(key, file);
    else if (earlier.patch && file.patch) earlier.patch = mergeObjects(earlier.patch, file.patch);
  }
  return [...byKey.values()];
}

function commandsOf(actions: Action[]): string[] {
  return actions.flatMap((action) => {
    if (action.kind === 'runCommand') return [[action.command, ...action.args].join(' ')];
    if (action.kind === 'normalizeLineEndings') return [`(normalize CRLF to LF below ${action.dir})`];
    return [];
  });
}

export function renderReport(input: ReportInput): RenderReport {
  const { actions } = input;
  const { existing, packSource: _alwaysBinary, ...facts } = input.facts;
  return {
    harnessVersion: input.harnessVersion,
    packs: input.packs,
    facts,
    existing,
    files: filesOf(actions),
    scripts: Object.assign({}, ...actions.map((a) => (a.kind === 'mergePackageJson' ? a.patch.scripts : {}))),
    devDependencies: [...new Set(actions.flatMap((a) => (a.kind === 'installDeps' ? a.dev : [])))],
    commands: commandsOf(actions),
    retiredAdrs: input.retiredAdrs,
    labels: actions.flatMap((a) => (a.kind === 'ensureLabels' ? a.labels : [])),
    notices: actions.flatMap((a) => (a.kind === 'notice' ? [a.message] : [])),
  };
}
