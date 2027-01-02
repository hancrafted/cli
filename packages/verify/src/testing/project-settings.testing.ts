import { join } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import type { ProjectSettings, ReadSettings } from '../facts/project-settings.types.ts';
import type { OwnStep, VerifyConfig } from '../plan/plan.types.ts';

export const CONFIG_FILE = 'hancrafted.config.yaml';

type WrittenSettings = Partial<VerifyConfig>;

const DEFAULTS: VerifyConfig = {
  gitHooks: { 'pre-commit': 'commit', 'pre-push': 'push' },
  requiredHooks: [],
  testBudgetMilliseconds: 3000,
  build: undefined,
  mutation: { minScorePercent: 60, timeBudgetSeconds: 300 },
  steps: {},
  baseBranch: 'main',
  documentFiles: [],
};

export const verifyConfig = (written: WrittenSettings = {}): VerifyConfig => ({ ...DEFAULTS, ...written });

export const ownStep = (step: Pick<OwnStep, 'command' | 'runsIn'> & Partial<OwnStep>): OwnStep => ({
  args: [],
  lane: 'code',
  outputFiles: [],
  showOutput: false,
  ...step,
});

export const settingsText = (written: WrittenSettings): string => `${JSON.stringify(written)}\n`;

function settingsIn(text: string): ProjectSettings {
  const written = JSON.parse(text) as WrittenSettings;
  const { baseBranch: _detected, documentFiles, ...verify } = verifyConfig(written);
  return { verify, baseBranch: written.baseBranch, documentFiles };
}

export const settingsReader =
  (fs: Pick<Fs, 'read'>, cwd: () => AbsolutePath): ReadSettings =>
  async (readAt = async (path) => fs.read(join(cwd(), path) as AbsolutePath)) => {
    const file = await readAt(CONFIG_FILE);
    if (file.kind === 'failed') return { kind: 'refused', lines: [`${CONFIG_FILE}:1: cannot be read (${file.code})`] };
    try {
      return { kind: 'resolved', value: settingsIn(file.kind === 'text' ? file.text : '{}') };
    } catch {
      return { kind: 'refused', lines: [`${CONFIG_FILE}:1: repair the YAML`] };
    }
  };
