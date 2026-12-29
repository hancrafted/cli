import { describe, expect, it } from 'vitest';
import { ACCOUNT_QUESTION, accountFileText } from './copilot-account.pure.ts';

const framed = (message: object): string => {
  const text = JSON.stringify(message);
  return `Content-Length: ${text.length}\r\n\r\n${text}`;
};

const answerWith = (result: object): string => framed({ jsonrpc: '2.0', id: 1, result });

const SIGNED_IN = { isAuthenticated: true, authType: 'user', host: 'https://github.com', login: 'octocat' };

const FILE = {
  loggedInUsers: [{ host: 'https://github.com', login: 'octocat' }],
  lastLoggedInUser: { host: 'https://github.com', login: 'octocat' },
};

describe('success cases', () => {
  it('asks for the sign-in in one framed message, without a prompt', () => {
    // ARRANGE
    const body = '{"jsonrpc":"2.0","id":1,"method":"auth.getStatus","params":{}}';
    // ACT
    const { args, input } = ACCOUNT_QUESTION;
    // ASSERT
    expect(input).toBe(`Content-Length: 62\r\n\r\n${body}`);
    expect(args).toEqual(['--headless', '--stdio', '--no-auto-update', '--log-level', 'none']);
  });

  it('names the account in the file and nothing else that the answer holds', () => {
    // ARRANGE
    const answer = answerWith({ ...SIGNED_IN, statusMessage: 'Signed in', token: 'a-secret' });
    // ACT
    const text = accountFileText(answer);
    // ASSERT
    expect(JSON.parse(text ?? '')).toEqual(FILE);
  });
});

describe('failure cases', () => {
  it.each([
    ['no answer', ''],
    ['an error', framed({ jsonrpc: '2.0', id: 1, error: { code: -32_601, message: 'Unhandled method' } })],
    ['nobody signed in', answerWith({ isAuthenticated: false })],
    ['a sign-in that is not in the keychain of Copilot', answerWith({ ...SIGNED_IN, authType: 'gh-cli' })],
    ['a sign-in without a name', answerWith({ ...SIGNED_IN, login: undefined })],
  ])('makes no file from %s', (_name, answer) => {
    // ARRANGE
    const none = undefined;
    // ACT
    const actual = accountFileText(answer);
    // ASSERT
    expect(actual).toBe(none);
  });
});

describe('edge cases', () => {
  it('finds the answer between other messages', () => {
    // ARRANGE
    const notice = framed({ jsonrpc: '2.0', method: 'log', params: {} });
    // ACT
    const text = accountFileText(`${notice}${answerWith(SIGNED_IN)}${notice}`);
    // ASSERT
    expect(JSON.parse(text ?? '')).toEqual(FILE);
  });
});
