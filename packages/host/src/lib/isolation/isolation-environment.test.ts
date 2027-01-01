import { describe, expect, it } from 'vitest';

import { isolationEnvironment } from './isolation-environment.pure.ts';

const environment = isolationEnvironment('/copy/.iso-tmp', 5000, '/tools:/usr/bin');

describe('success cases', () => {
  it('sends HTTP to the proxy and temporary files into the copy', () => {
    // ARRANGE
    const proxy = 'http://127.0.0.1:5000';
    // ACT
    const { HTTPS_PROXY, https_proxy, HTTP_PROXY, TMPDIR, PATH } = environment.additions;
    // ASSERT
    expect([HTTPS_PROXY, https_proxy, HTTP_PROXY]).toEqual([proxy, proxy, proxy]);
    expect([TMPDIR, PATH]).toEqual(['/copy/.iso-tmp', '/tools:/usr/bin']);
  });
});

describe('failure cases', () => {
  it('omits every token and socket that reaches the tracker', () => {
    // ARRANGE
    const names = [
      'GH_TOKEN',
      'GITHUB_TOKEN',
      'GH_ENTERPRISE_TOKEN',
      'GITHUB_ENTERPRISE_TOKEN',
      'COPILOT_GITHUB_TOKEN',
      'SSH_AUTH_SOCK',
      'GIT_ASKPASS',
      'SSH_ASKPASS',
      'GIT_DIR',
      'CLAUDECODE',
    ];
    // ACT
    const actual = names.filter((name) => !environment.omits(name));
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('edge cases', () => {
  it('hands on from the shell what a program needs to run, and no other variable, so no credential', () => {
    // ARRANGE
    const needed = ['HOME', 'USER', 'SHELL', 'LANG', 'LC_ALL', 'TERM', 'TZ'];
    const others = ['ANTHROPIC_API_KEY', 'NPM_TOKEN', 'AWS_SECRET_ACCESS_KEY', 'A_NAME_THAT_NO_LIST_KNOWS'];
    // ACT
    const actual = [...needed, ...others].filter((name) => environment.inherits(name));
    // ASSERT
    expect(actual).toEqual(needed);
  });
});
