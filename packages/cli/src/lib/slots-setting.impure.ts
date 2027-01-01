import { join } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { userSettingsOf } from './slot-profile.pure.ts';
import type { UserSettings } from './slot-profile.types.ts';

export function readHarnessConfig(fs: Fs, cwd: AbsolutePath): unknown {
  const file = fs.read(join(cwd, 'harness.config.json') as AbsolutePath);
  if (file.kind !== 'text') return undefined;
  try {
    return JSON.parse(file.text);
  } catch {
    return undefined;
  }
}

export function readUserSettings(fs: Fs, configDirectory: AbsolutePath): UserSettings {
  const path = join(configDirectory, 'config.json') as AbsolutePath;
  return userSettingsOf(path, fs.read(path));
}
