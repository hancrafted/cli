import { join } from 'node:path';

import type { AbsolutePath, EditConfig, Ports } from '@hancrafted/kernel';
import { isScalar, parseDocument, stringify } from 'yaml';

import type { InitSetup } from '../command/session.types.ts';
import type { HuskyHook } from '../plan/plan.types.ts';
import { plansFor } from './config-choices.pure.ts';
import type { InitConfig } from './init-config.types.ts';
import type { Choices, WrittenConfig } from './project-setup.types.ts';

export const CONFIG = 'hancrafted.config.yaml';

const ALL_HOOKS: readonly HuskyHook[] = ['pre-commit', 'pre-push'];

const editConfig: EditConfig = (text, key, value) => {
  const document = parseDocument(text);
  const present = document.getIn(key, true);
  if (isScalar(present) && typeof value === 'string') {
    const [start = 0, end = 0] = present.range ?? [];
    return `${text.slice(0, start)}'${value}'${text.slice(end)}`;
  }
  document.setIn(key, value);
  return document.toString({ lineWidth: 0 });
};

export const writtenIn = (text: string): WrittenConfig => (parseDocument(text).toJS() ?? {}) as WrittenConfig;

const NOTHING: Required<Pick<WrittenConfig, 'project' | 'init' | 'adr' | 'verify'>> = {
  project: {},
  init: {},
  adr: {},
  verify: {},
};

const plansIn = ({ gitHooks }: NonNullable<WrittenConfig['verify']>): InitConfig['gitHooks'] =>
  gitHooks === undefined ? undefined : { ...plansFor(ALL_HOOKS), ...gitHooks };

const foldersIn = ({ frontmatter }: NonNullable<WrittenConfig['markdown']>): readonly string[] =>
  frontmatter?.rules?.flatMap(({ folders = [] }) => folders) ?? [];

export function configFrom(text: string | undefined, folder = '/project'): InitConfig {
  const { hancraftedVersion, project, init, adr, verify, markdown, evals } = { ...NOTHING, ...writtenIn(text ?? '') };
  return {
    path: join(folder, CONFIG),
    text,
    settings: { integrations: init.integrations, lintRules: init.lintRules, ciBinary: init.ciBinary },
    pinnedVersion: hancraftedVersion,
    baseBranch: project.baseBranch ?? undefined,
    zones: project.zones ?? {},
    packs: adr.packs,
    gitHooks: plansIn(verify),
    governedFolders: markdown && foldersIn(markdown),
    suiteFolders: evals?.suiteFolders,
    editConfig,
  };
}

export function setupAt({ fs }: Pick<Ports, 'fs'>, cwd: string, version: string): InitSetup {
  const content = fs.read(join(cwd, CONFIG) as AbsolutePath);
  return { version, config: configFrom(content.kind === 'text' ? content.text : undefined, cwd) };
}

export const configText = ({ hooks, lintRules, integrations, ...rest }: Choices): string =>
  stringify({
    hancraftedVersion: rest.hancraftedVersion,
    project: { baseBranch: 'baseBranch' in rest ? rest.baseBranch : 'main' },
    init: { integrations, lintRules, ciBinary: rest.ciBinary },
    adr: { packs: rest.packs ?? [] },
    verify: hooks === undefined ? undefined : { gitHooks: plansFor(hooks) },
  });

export function withValue(text: string, key: readonly string[], value: unknown): string {
  const document = parseDocument(text);
  if (value === undefined) document.deleteIn(key);
  else document.setIn(key, value);
  return document.toString({ lineWidth: 0 });
}
