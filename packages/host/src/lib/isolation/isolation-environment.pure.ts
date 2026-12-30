import type { IsolatedEnvironment } from './isolation.types.ts';

const OMITTED: ReadonlySet<string> = new Set([
  'GH_TOKEN',
  'GITHUB_TOKEN',
  'GH_ENTERPRISE_TOKEN',
  'GITHUB_ENTERPRISE_TOKEN',
  'COPILOT_GITHUB_TOKEN',
  'SSH_AUTH_SOCK',
  'GIT_ASKPASS',
  'SSH_ASKPASS',
  'CLAUDECODE',
  'CLAUDE_CONFIG_DIR',
  'COPILOT_HOME',
]);

const PROXY_VARIABLES = ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy'];

const INHERITED: ReadonlySet<string> = new Set(['HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'TERM', 'TZ']);

export const inheritsInIsolation = (name: string): boolean => INHERITED.has(name) || name.startsWith('LC_');

const omitsInIsolation = (name: string): boolean => OMITTED.has(name) || name.startsWith('GIT_');

export const scriptVariables = (temporary: string, searchPath: string): Readonly<Record<string, string>> => ({
  PATH: searchPath,
  TMPDIR: temporary,
  TMP: temporary,
  TEMP: temporary,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
  DO_NOT_TRACK: '1',
});

export function isolationEnvironment(temporary: string, proxyPort: number, searchPath: string): IsolatedEnvironment {
  const proxy = `http://127.0.0.1:${proxyPort}`;
  return {
    additions: {
      ...Object.fromEntries(PROXY_VARIABLES.map((name) => [name, proxy])),
      NO_PROXY: 'localhost,127.0.0.1',
      no_proxy: 'localhost,127.0.0.1',
      ...scriptVariables(temporary, searchPath),
      CLAUDE_CODE_TMPDIR: temporary,
      DISABLE_TELEMETRY: '1',
      DISABLE_ERROR_REPORTING: '1',
      DISABLE_AUTOUPDATER: '1',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      COPILOT_AUTO_UPDATE: 'false',
    },
    omits: omitsInIsolation,
    inherits: inheritsInIsolation,
  };
}
