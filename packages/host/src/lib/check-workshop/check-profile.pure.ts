import type { AbsolutePath } from '@hancrafted/kernel';
import type { CheckProfilePaths, Workbench } from './check-workshop.types.ts';
import { closedFolders, quoted, sandboxProfile } from '../isolation/sandbox-profile.pure.ts';

const DENYING = '(deny ';

const SETUID = '(file-mode #o4000)';

const SETGID = '(file-mode #o2000)';

const NEW_SANDBOX_CALL = 0;

const CALLS_THAT_MAKE_WHAT_OUTLIVES_A_RUN = [251, 252, 253, 255, 259, 265, 268, 270];

const callNumbers = CALLS_THAT_MAKE_WHAT_OUTLIVES_A_RUN.map((number) => `(syscall-number ${number})`).join(' ');

const NEVER_LOGGED_BY_THE_AGENT_PROFILE = [
  `(deny process-exec* ${SETUID} ${SETGID} (literal "/usr/bin/sandbox-exec"))`,
  `(deny system-mac-syscall (mac-syscall-number ${NEW_SANDBOX_CALL}))`,
  '(deny file-write-setugid)',
  '(deny ipc-posix-sem*)',
  `(deny syscall-unix ${callNumbers})`,
  '(deny process-info*)',
  '(allow process-info* (target same-sandbox))',
];

const literals = (paths: readonly string[]): string => paths.map((path) => `(literal ${quoted(path)})`).join(' ');

const isAbove = (folder: string, path: string): boolean => path.startsWith(`${folder}/`);

function reportedQuestions(paths: CheckProfilePaths, tag: string): string[] {
  const { accountHome, home, root, sources } = paths;
  const closed = closedFolders(home).filter((folder) => !isAbove(folder, root));
  const asked = [...new Set([...closed, accountHome, ...sources])].map((folder) => `(subpath ${quoted(folder)})`);
  const preferences = `${accountHome}/Library/Preferences`;
  const harmless = [
    ...new Set([...closed, accountHome, `${accountHome}/.CFUserTextEncoding`, preferences, ...paths.askedByUs]),
  ];
  return [
    `(allow file-test-existence ${asked.join(' ')} (with report) (with message ${quoted(tag)}))`,
    `(allow file-test-existence ${literals(harmless)} (prefix ${quoted(`${preferences}/`)}))`,
  ];
}

function quietRefusals(home: string): string[] {
  const preferences = `${home}/Library/Preferences`;
  const files = [
    `${home}/.CFUserTextEncoding`,
    `${preferences}/.GlobalPreferences.plist`,
    `${preferences}/.GlobalPreferences_m.plist`,
  ];
  const services = [
    'com.apple.logd',
    'com.apple.diagnosticd',
    'com.apple.coreservices.launchservicesd',
    'com.apple.system.notification_center',
  ];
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

export function checkProfile(paths: CheckProfilePaths, tag: string): string {
  const rules = [
    ...sandboxProfile({ ...paths, loopbackPorts: [], systemServices: [] })
      .trimEnd()
      .split('\n'),
    ...NEVER_LOGGED_BY_THE_AGENT_PROFILE,
  ];
  // decision: docs/decision-records/0004-how-a-check-is-trusted.md
  return [
    ...rules.map((rule) => reportedUnder(tag, rule)),
    ...reportedQuestions(paths, tag),
    ...quietRefusals(paths.accountHome),
    '',
  ].join('\n');
}

export const askedByUs = ({ markers }: Pick<Workbench, 'markers'>): readonly string[] =>
  markers.flatMap((marker) => marker.askedPaths());

export const profilePaths = (
  bench: Pick<Workbench, 'origin' | 'accountHome' | 'markers'>,
  root: AbsolutePath,
): CheckProfilePaths => ({
  home: bench.origin.home,
  accountHome: bench.accountHome,
  root,
  sources: bench.origin.source.locations,
  askedByUs: askedByUs(bench),
});

export function openSearchPath(searchPath: string, home: AbsolutePath): string {
  const closed = closedFolders(home);
  const isClosed = (folder: string): boolean => closed.some((path) => folder === path || folder.startsWith(`${path}/`));
  return searchPath
    .split(':')
    .filter((folder) => !isClosed(folder))
    .join(':');
}
