import { basename, dirname, isAbsolute, join } from 'node:path';
import type { AccessDescription, ProfilePaths } from './isolation.types.ts';

const READ_CLOSED = [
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

const KEYCHAIN_SERVICES = ['com.apple.SecurityServer', 'com.apple.securityd.xpc'];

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

function quoted(text: string): string {
  if (CONTROL_CHARACTER.test(text)) {
    throw new Error(`cannot isolate: the path ${JSON.stringify(text)} holds a control character`);
  }
  return `"${text.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

const escaped = (text: string): string => text.replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&');

const subpath = (path: string): string => `(subpath ${quoted(path)})`;

const literal = (path: string): string => `(literal ${quoted(path)})`;

function entryFilter(path: string): string {
  const name = basename(path);
  if (!name.includes('*')) return subpath(path);
  const pattern = name.split('*').map(escaped).join('[^/]*');
  return `(regex ${quoted(`^${escaped(dirname(path))}/${pattern}(/|$)`)})`;
}

function rule(action: string, filters: readonly string[]): string[] {
  return filters.length === 0 ? [] : [`(${action} ${filters.join(' ')})`];
}

function foldersDownTo(path: string, roots: readonly string[]): string[] {
  const root = roots.find((candidate) => path.startsWith(`${candidate}/`));
  if (root === undefined) return [];
  const folder = dirname(path);
  return folder === root ? [] : [folder, ...foldersDownTo(folder, roots)];
}

function foldersAbove(path: string): string[] {
  const folder = dirname(path);
  return folder === path ? [] : [folder, ...foldersAbove(folder)];
}

function machRule(state: readonly string[]): string[] {
  const keychain = state.some((entry) => entry.endsWith('Library/Keychains'));
  const names = keychain ? [...MACH_SERVICES, ...KEYCHAIN_SERVICES] : MACH_SERVICES;
  return rule(
    'allow mach-lookup',
    names.map((name) => `(global-name ${quoted(name)})`),
  );
}

const LISTEN_ON_IP = '(allow network-bind network-inbound (local ip "localhost:*"))';

function networkRules(access: AccessDescription, paths: ProfilePaths): string[] {
  const unix = `(local unix-socket ${subpath(paths.root)})`;
  const ports = paths.loopbackPorts.map((port) => `(remote ip "localhost:${port}")`);
  return [
    ...(access.listens === true ? [LISTEN_ON_IP] : []),
    ...rule('allow network-outbound', ports),
    `(allow network-bind network-inbound ${unix})`,
    `(allow network-outbound (remote unix-socket ${subpath(paths.root)}))`,
  ];
}

function fileRules(access: AccessDescription, paths: ProfilePaths): string[] {
  const at = (entry: string): string => (isAbsolute(entry) ? entry : join(paths.home, entry));
  const state = access.state.map(at);
  const frozen = access.frozen.map(at);
  const hidden = access.hidden.map(at);
  const anchors = [...new Set([...state, ...[...frozen, ...hidden].flatMap((path) => foldersDownTo(path, state))])];
  return [
    '(allow file-read*)',
    ...rule('deny file-read-data file-read-xattr', [...READ_CLOSED, paths.home].map(subpath)),
    ...rule('allow file-read-data', foldersAbove(paths.root).map(literal)),
    ...rule('allow file-read-data file-read-xattr file-write*', [paths.root, ...state].map(subpath)),
    ...rule('deny file-read-data file-read-xattr', hidden.map(entryFilter)),
    ...rule('deny file-write*', frozen.map(entryFilter)),
    ...rule('deny file-write-unlink', [...hidden.map(entryFilter), ...anchors.map(literal)]),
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

export function sandboxProfile(access: AccessDescription, paths: ProfilePaths): string {
  const lines = [
    ...PROCESS_RULES,
    ...machRule(access.state),
    ...networkRules(access, paths),
    ...fileRules(access, paths),
    ...copyRules(paths),
  ];
  return `${lines.join('\n')}\n`;
}
