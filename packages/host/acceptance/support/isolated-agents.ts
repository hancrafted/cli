import { chmodSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { AbsolutePath, Fs, ProcessResult } from '@hancrafted/kernel';
import { onTestFinished } from 'vitest';
import { git, writeFiles } from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

export const KEYCHAIN = '/usr/bin/security';
export const SANDBOX = '/usr/bin/sandbox-exec';
export const TOKEN = 'made-up-token';

export const answered = (result: Partial<ProcessResult> = {}): ProcessResult => ({
  code: 0,
  stdout: '',
  stderr: '',
  milliseconds: 0,
  ...result,
});

export interface IsolatedAgent {
  readonly agent: 'claude' | 'copilot';
  readonly service: string;
  readonly tokenVariable: string;
  readonly modelHosts: readonly string[];
  readonly signInHosts: readonly string[];
  readonly says: (text: string, toolInput?: unknown) => string;
}

const lines = (...events: readonly unknown[]): string => events.map((event) => `${JSON.stringify(event)}\n`).join('');

export const ISOLATED_AGENTS: readonly IsolatedAgent[] = [
  {
    agent: 'claude',
    service: 'hancrafted-isolated-claude',
    tokenVariable: 'CLAUDE_CODE_OAUTH_TOKEN',
    modelHosts: ['api.anthropic.com'],
    signInHosts: [],
    says: (text, input = {}) =>
      lines(
        { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input }] } },
        { type: 'result', is_error: false, result: text },
      ),
  },
  {
    agent: 'copilot',
    service: 'hancrafted-isolated-copilot',
    tokenVariable: 'COPILOT_GITHUB_TOKEN',
    modelHosts: [
      'api.individual.githubcopilot.com',
      'api.business.githubcopilot.com',
      'api.enterprise.githubcopilot.com',
    ],
    signInHosts: ['api.github.com'],
    says: (text, input = {}) =>
      lines(
        { type: 'tool.execution_start', data: { toolName: 'bash', arguments: input } },
        { type: 'assistant.message', data: { content: text } },
        { type: 'result', exitCode: 0 },
      ),
  },
];

export function watchTemporaryFolders<Files extends Fs>(fs: Files) {
  const made: AbsolutePath[] = [];
  const makeTemporaryDirectory = (prefix: string): AbsolutePath => {
    const folder = fs.makeTemporaryDirectory(prefix);
    made.push(folder);
    return folder;
  };
  return { made, fs: { ...fs, makeTemporaryDirectory } };
}

export async function answeringServer(): Promise<number> {
  const server = createServer((_request, response) => response.end('answer'));
  onTestFinished(() => void server.close());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port;
}

export const dialOnly = (port: number) => () => connect(port, '127.0.0.1');

export function tunnelStatus(proxy: string, authority: string): Promise<number | undefined> {
  const { hostname, port } = new URL(proxy);
  return new Promise((resolve, reject) => {
    const tunnel = httpRequest({ hostname, port, method: 'CONNECT', path: authority });
    tunnel.once('error', reject);
    tunnel.once('connect', ({ statusCode }, socket) => {
      socket.destroy();
      resolve(statusCode);
    });
    tunnel.end();
  });
}

export function commitRepository(
  source: string,
  files: Readonly<Record<string, string>>,
  script: string,
): AbsolutePath {
  writeFiles(source, { ...files, 'stand-in.sh': script });
  chmodSync(join(source, 'stand-in.sh'), 0o755);
  git(source, 'init', '--quiet');
  git(source, 'add', '--all');
  git(source, 'commit', '--quiet', '--message', 'committed');
  return source as AbsolutePath;
}
