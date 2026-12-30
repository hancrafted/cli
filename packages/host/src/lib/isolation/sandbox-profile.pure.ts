import { dirname, join } from 'node:path';
import type { CommandLine, ProfilePaths } from './isolation.types.ts';

const SANDBOX_EXEC = '/usr/bin/sandbox-exec';

const READ_CLOSED = [
  '/Library/Keychains',
  '/Users',
  '/Volumes',
  '/private/tmp',
  '/private/var/tmp',
  '/private/var/folders',
  '/System/Volumes/Data',
];

const MACH_SERVICES = [
  'com.apple.FSEvents',
  'com.apple.SystemConfiguration.DNSConfiguration',
  'com.apple.SystemConfiguration.configd',
  'com.apple.bsd.dirhelper',
  'com.apple.system.notification_center',
  'com.apple.system.opendirectoryd.libinfo',
  'com.apple.system.opendirectoryd.membership',
  'com.apple.trustd',
  'com.apple.trustd.agent',
];

const PROCESS_RULES = [
  '(version 1)',
  '(deny default)',
  '(allow process-exec)',
  '(allow process-fork)',
  '(allow signal (target same-sandbox))',
  '(allow process-info* (target same-sandbox))',
  '(allow sysctl-read)',
  '(allow ipc-posix-sem)',
  '(allow ipc-posix-shm-read* (ipc-posix-name "apple.shm.notification_center"))',
  '(allow pseudo-tty)',
  '(allow file-read* file-write* file-ioctl (literal "/dev/ptmx"))',
  '(allow file-read* file-write* file-ioctl (require-all (regex #"^/dev/ttys[0-9]+$") (extension "com.apple.sandbox.pty")))',
  '(allow file-write-data file-ioctl (literal "/dev/dtracehelper"))',
  '(allow file-write* (literal "/dev/null") (literal "/dev/zero"))',
  '(allow file-write-data (subpath "/dev/fd"))',
];

const CONTROL_CHARACTER = /\p{Cc}/u;

export function quoted(text: string): string {
  if (CONTROL_CHARACTER.test(text)) {
    throw new Error(`cannot isolate: the path ${JSON.stringify(text)} holds a control character`);
  }
  return `"${text.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

export const closedFolders = (home: string): string[] => [...READ_CLOSED, home];

const subpath = (path: string): string => `(subpath ${quoted(path)})`;

const literal = (path: string): string => `(literal ${quoted(path)})`;

function rule(action: string, filters: readonly string[]): string[] {
  return filters.length === 0 ? [] : [`(${action} ${filters.join(' ')})`];
}

export function foldersAbove(path: string): string[] {
  const folder = dirname(path);
  return folder === path ? [] : [folder, ...foldersAbove(folder)];
}

function networkRules(paths: ProfilePaths): string[] {
  const unix = `(local unix-socket ${subpath(paths.root)})`;
  const ports = paths.loopbackPorts.map((port) => `(remote ip "localhost:${port}")`);
  return [
    ...rule('allow network-outbound', ports),
    `(allow network-bind network-inbound ${unix})`,
    `(allow network-outbound (remote unix-socket ${subpath(paths.root)}))`,
  ];
}

function fileRules(paths: ProfilePaths): string[] {
  return [
    '(allow file-read*)',
    ...rule('deny file-read-data file-read-xattr', closedFolders(paths.home).map(subpath)),
    ...rule('allow file-read-data', foldersAbove(paths.root).map(literal)),
    ...rule('allow file-read-data file-read-xattr file-write*', [subpath(paths.root)]),
  ];
}

function copyRules({ root, sources }: ProfilePaths): string[] {
  const git = join(root, '.git');
  const executedByGit = ['commondir', 'config', 'config.worktree'].map((name) => literal(join(git, name)));
  return [
    ...rule('deny file-write*', [...executedByGit, subpath(join(git, 'hooks'))]),
    ...rule('deny file-write-unlink', [literal(root), literal(git)]),
    '(deny file-write-flags)',
    ...rule('deny file-read-data file-read-xattr file-write*', sources.map(subpath)),
  ];
}

export function sandboxProfile(paths: ProfilePaths): string {
  const lines = [
    ...PROCESS_RULES,
    ...rule(
      'allow mach-lookup',
      [...MACH_SERVICES, ...paths.systemServices].map((name) => `(global-name ${quoted(name)})`),
    ),
    ...networkRules(paths),
    ...fileRules(paths),
    ...copyRules(paths),
  ];
  return `${lines.join('\n')}\n`;
}

export const sandboxed = (profile: string, command: string, args: readonly string[]): CommandLine => ({
  command: SANDBOX_EXEC,
  args: ['-p', profile, command, ...args],
});
