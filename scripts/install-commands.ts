export const RELEASES = 'https://github.com/hancrafted/cli/releases';

interface PlatformInstall {
  asset: string;
  line: (scriptFolder: string, version?: string) => string;
  shell: (line: string) => readonly [string, ...string[]];
}

const posixLine = (scriptFolder: string, version?: string): string =>
  `curl -fsSL ${scriptFolder}/install.sh | sh${version === undefined ? '' : ` -s -- ${version}`}`;

const windowsLine = (scriptFolder: string, version?: string): string =>
  version === undefined
    ? `irm ${scriptFolder}/install.ps1 | iex`
    : `& ([scriptblock]::Create((irm ${scriptFolder}/install.ps1))) ${version}`;

const POSIX_ASSETS: Readonly<Record<string, string>> = {
  darwin: 'hancrafted-darwin-arm64',
  linux: 'hancrafted-linux-x64',
};

const POWERSHELL = ['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command'] as const;

export function installFor(platform: string): PlatformInstall {
  if (platform === 'win32')
    return {
      asset: 'hancrafted-windows-x64.exe',
      line: windowsLine,
      shell: (line) => [...POWERSHELL, line],
    };
  const asset = POSIX_ASSETS[platform];
  if (asset === undefined) throw new Error(`hancrafted has no release build for ${platform}`);
  return { asset, line: posixLine, shell: (line) => ['sh', '-c', line] };
}

export const latestScripts = (base: string): string => `${base}/latest/download`;

export const versionScripts = (base: string, version: string): string => `${base}/download/v${version}`;
