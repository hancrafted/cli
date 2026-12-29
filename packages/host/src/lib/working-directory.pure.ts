import type { AbsolutePath } from '@hancrafted/kernel';

const SHORT_NAME = /~\d/;

const NETWORK_SHARE = '\\\\';

interface Platform {
  readonly platform: string;
  readonly expand: (path: string) => string;
}

export function longWorkingDirectory(current: string, { platform, expand }: Platform): AbsolutePath {
  if (platform !== 'win32' || !SHORT_NAME.test(current)) return current as AbsolutePath;
  const long = expand(current);
  return (long.startsWith(NETWORK_SHARE) ? current : long) as AbsolutePath;
}
