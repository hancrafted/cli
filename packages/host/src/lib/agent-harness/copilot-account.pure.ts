import type { AccountQuestion } from './agent-cli.types.ts';
import { jsonLines, recordAt, textAt } from './json-lines.pure.ts';

const MESSAGE_HEADER = /Content-Length: \d+\r\n/g;

const STATUS_REQUEST = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'auth.getStatus', params: {} });

export const ACCOUNT_QUESTION: AccountQuestion = {
  args: ['--headless', '--stdio', '--no-auto-update', '--log-level', 'none'],
  input: `Content-Length: ${STATUS_REQUEST.length}\r\n\r\n${STATUS_REQUEST}`,
};

export function accountFileText(answer: string): string | undefined {
  const messages = jsonLines(answer.replaceAll(MESSAGE_HEADER, '\n'));
  const status = recordAt(messages.find((message) => message.id === 1) ?? {}, 'result');
  const account = { host: textAt(status, 'host'), login: textAt(status, 'login') };
  if (status.authType !== 'user' || account.host === '' || account.login === '') return undefined;
  return JSON.stringify({ loggedInUsers: [account], lastLoggedInUser: account });
}
