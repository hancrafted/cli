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
  it('keeps what an agent needs to run', () => {
    // ARRANGE
    const names = ['HOME', 'PATH', 'USER', 'ANTHROPIC_API_KEY'];
    // ACT
    const actual = names.filter((name) => environment.omits(name));
    // ASSERT
    expect(actual).toEqual([]);
  });
});
