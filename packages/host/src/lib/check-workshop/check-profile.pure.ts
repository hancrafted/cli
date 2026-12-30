import type { AbsolutePath } from '@hancrafted/kernel';
import type { CheckProfilePaths, Workbench } from './check-workshop.types.ts';
import { closedFolders, quoted, sandboxProfile } from '../isolation/sandbox-profile.pure.ts';

const DENYING = '(deny ';

const literals = (paths: readonly string[]): string => paths.map((path) => `(literal ${quoted(path)})`).join(' ');

function quietRefusals(home: string): string[] {
  const preferences = `${home}/Library/Preferences`;
  const files = [
    `${home}/.CFUserTextEncoding`,
    `${preferences}/.GlobalPreferences.plist`,
    `${preferences}/.GlobalPreferences_m.plist`,
  ];
  const services = ['com.apple.logd', 'com.apple.diagnosticd', 'com.apple.coreservices.launchservicesd'];
  const byHost = `(prefix ${quoted(`${preferences}/ByHost/.GlobalPreferences.`)})`;
  return [
    'file-write-data (literal "/dev/tty")',
    `mach-lookup ${services.map((name) => `(global-name ${quoted(name)})`).join(' ')}`,
    `file-read-data ${literals(files)} ${byHost}`,
    'system-info (info-type "net.link.addr") (info-type "vfs.disk-space")',
  ].map((refused) => `${DENYING}${refused} (with no-report))`);
}

const reportedUnder = (tag: string, rule: string): string =>
  rule.startsWith(DENYING) ? `${rule.slice(0, -1)} (with message ${quoted(tag)}))` : rule;

export function checkProfile({ accountHome, ...paths }: CheckProfilePaths, tag: string): string {
  const rules = sandboxProfile({ ...paths, loopbackPorts: [], systemServices: [] })
    .trimEnd()
    .split('\n');
  // decision: docs/decision-records/0004-how-a-check-is-trusted.md
  return [...rules.map((rule) => reportedUnder(tag, rule)), ...quietRefusals(accountHome), ''].join('\n');
}

export const profilePaths = (
  { origin, accountHome }: Pick<Workbench, 'origin' | 'accountHome'>,
  root: AbsolutePath,
): CheckProfilePaths => ({ home: origin.home, accountHome, root, sources: origin.source.locations });

export function openSearchPath(searchPath: string, home: AbsolutePath): string {
  const closed = closedFolders(home);
  const isClosed = (folder: string): boolean => closed.some((path) => folder === path || folder.startsWith(`${path}/`));
  return searchPath
    .split(':')
    .filter((folder) => !isClosed(folder))
    .join(':');
}
