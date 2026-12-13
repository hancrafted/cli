import { join } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { slotsSettingOf } from './slots-setting.pure.ts';
import type { SlotsSetting } from './slots-setting.types.ts';

export function readSlotsSetting(fs: Fs, cwd: AbsolutePath): SlotsSetting | undefined {
  const file = fs.read(join(cwd, 'harness.config.json') as AbsolutePath);
  if (file.kind !== 'text') return undefined;
  try {
    return slotsSettingOf(JSON.parse(file.text));
  } catch {
    return undefined;
  }
}
