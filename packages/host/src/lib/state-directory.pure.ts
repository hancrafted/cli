import { posix, win32 } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

import type { StateEnvironment } from './state-directory.types.ts';

const APPLICATION = 'hancrafted';

export function stateDirectoryOf({ platform, home, variables }: StateEnvironment): AbsolutePath {
  const override = variables.HANCRAFTED_STATE_DIRECTORY;
  if (override !== undefined && override !== '') return override as AbsolutePath;
  if (platform === 'win32') {
    const local = variables.LOCALAPPDATA ?? win32.join(home, 'AppData', 'Local');
    return win32.join(local, APPLICATION) as AbsolutePath;
  }
  if (platform === 'darwin') return posix.join(home, 'Library', 'Caches', APPLICATION) as AbsolutePath;
  return posix.join(variables.XDG_CACHE_HOME ?? posix.join(home, '.cache'), APPLICATION) as AbsolutePath;
}

export function configDirectoryOf({ platform, home, variables }: StateEnvironment): AbsolutePath {
  if (platform === 'win32') {
    const roaming = variables.APPDATA ?? win32.join(home, 'AppData', 'Roaming');
    return win32.join(roaming, APPLICATION) as AbsolutePath;
  }
  const xdg = variables.XDG_CONFIG_HOME;
  const base = xdg !== undefined && posix.isAbsolute(xdg) ? xdg : posix.join(home, '.config');
  return posix.join(base, APPLICATION) as AbsolutePath;
}
