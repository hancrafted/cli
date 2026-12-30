import type { StateEnvironment } from './state-directory.types.ts';
import { posix, win32 } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';

const APPLICATION = 'hancrafted';

const localFolder = ({ home, variables }: StateEnvironment): string =>
  win32.join(variables.LOCALAPPDATA ?? win32.join(home, 'AppData', 'Local'), APPLICATION);

const absoluteOr = (folder: string | undefined, fallback: string): string =>
  folder !== undefined && posix.isAbsolute(folder) ? folder : fallback;

type FolderVariable = 'HANCRAFTED_STATE_DIRECTORY' | 'HANCRAFTED_DATA_DIRECTORY';

function chosenFolder({ platform, variables }: StateEnvironment, name: FolderVariable): AbsolutePath | undefined {
  const folder = variables[name];
  if (folder === undefined || folder === '') return undefined;
  const { isAbsolute } = platform === 'win32' ? win32 : posix;
  if (!isAbsolute(folder)) throw new Error(`${name} must be an absolute path, not ${JSON.stringify(folder)}`);
  return folder as AbsolutePath;
}

export function stateDirectoryOf(environment: StateEnvironment): AbsolutePath {
  const { platform, home, variables } = environment;
  const chosen = chosenFolder(environment, 'HANCRAFTED_STATE_DIRECTORY');
  if (chosen !== undefined) return chosen;
  if (platform === 'win32') return localFolder(environment) as AbsolutePath;
  if (platform === 'darwin') return posix.join(home, 'Library', 'Caches', APPLICATION) as AbsolutePath;
  return posix.join(variables.XDG_CACHE_HOME ?? posix.join(home, '.cache'), APPLICATION) as AbsolutePath;
}

export function dataDirectoryOf(environment: StateEnvironment): AbsolutePath {
  const { platform, home, variables } = environment;
  const chosen = chosenFolder(environment, 'HANCRAFTED_DATA_DIRECTORY');
  if (chosen !== undefined) return chosen;
  if (platform === 'win32') return win32.join(localFolder(environment), 'data') as AbsolutePath;
  if (platform === 'darwin') return posix.join(home, 'Library', 'Application Support', APPLICATION) as AbsolutePath;
  return posix.join(
    absoluteOr(variables.XDG_DATA_HOME, posix.join(home, '.local', 'share')),
    APPLICATION,
  ) as AbsolutePath;
}

export function configDirectoryOf({ platform, home, variables }: StateEnvironment): AbsolutePath {
  if (platform === 'win32') {
    const roaming = variables.APPDATA ?? win32.join(home, 'AppData', 'Roaming');
    return win32.join(roaming, APPLICATION) as AbsolutePath;
  }
  return posix.join(absoluteOr(variables.XDG_CONFIG_HOME, posix.join(home, '.config')), APPLICATION) as AbsolutePath;
}
