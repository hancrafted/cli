import { basename } from 'node:path';

import { isRecord, parseJson } from '../lib/json.pure.ts';
import type { CandidateConfig } from './capabilities.types.ts';

const PACKAGE_JSON = 'package.json';
const PACKAGE_YAML = ['package.yaml', 'package.yml'];

export const LINT_STAGED_CONFIG_NAMES = [
  PACKAGE_JSON,
  ...PACKAGE_YAML,
  '.lintstagedrc',
  '.lintstagedrc.json',
  '.lintstagedrc.yaml',
  '.lintstagedrc.yml',
  '.lintstagedrc.mjs',
  '.lintstagedrc.mts',
  '.lintstagedrc.js',
  '.lintstagedrc.ts',
  '.lintstagedrc.cjs',
  '.lintstagedrc.cts',
  'lint-staged.config.mjs',
  'lint-staged.config.mts',
  'lint-staged.config.js',
  'lint-staged.config.ts',
  'lint-staged.config.cjs',
  'lint-staged.config.cts',
];

export const LINT_STAGED_LS_FILES = [
  'ls-files',
  '-z',
  '-t',
  '--cached',
  '--others',
  '--exclude-standard',
  '--',
  ...LINT_STAGED_CONFIG_NAMES.map((name) => `:(glob)**/${name}`),
];

const SPARSE_SKIPPED_TAG = 'S ';
const TAG_LENGTH = SPARSE_SKIPPED_TAG.length;

export function listedConfigPaths(lsFilesOutput: string): string[] {
  return lsFilesOutput
    .split('\0')
    .filter((line) => line.length > TAG_LENGTH && !line.startsWith(SPARSE_SKIPPED_TAG))
    .map((line) => line.slice(TAG_LENGTH));
}

const YAML_TOP_LEVEL_LINT_STAGED_KEY = /^(?:lint-staged|'lint-staged'|"lint-staged")\s*:/m;

function configures({ path, text }: CandidateConfig): boolean {
  if (text === undefined) return false;
  const name = basename(path);
  if (name === PACKAGE_JSON) {
    const manifest = parseJson(text);
    return isRecord(manifest) && Boolean(manifest['lint-staged']);
  }
  if (PACKAGE_YAML.includes(name)) return YAML_TOP_LEVEL_LINT_STAGED_KEY.test(text);
  return true;
}

export function configuresLintStaged(candidates: readonly CandidateConfig[]): boolean {
  return candidates.some(configures);
}
