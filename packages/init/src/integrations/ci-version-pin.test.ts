import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { setupSteps } from './github-ci-steps.pure.ts';

interface Step {
  readonly name?: string;
  readonly run?: string;
}

const ASKED = `globalThis.fetch = (address) => {
  console.log(/download\\/v(.*)\\//.exec(address)[1]);
  process.exit(0);
};
`;

const made: string[] = [];

afterEach(() => {
  for (const folder of made.splice(0)) rmSync(folder, { recursive: true });
});

function installWith(config: string) {
  const steps = parse(setupSteps(false).join('\n')) as readonly Step[];
  const script = steps.find(({ name }) => name === 'Install hancrafted')?.run ?? '';
  const cwd = mkdtempSync(join(tmpdir(), 'pin-'));
  made.push(cwd);
  writeFileSync(join(cwd, 'hancrafted.config.yaml'), config);
  writeFileSync(join(cwd, 'install.cjs'), ASKED + script);
  const env = { PATH: '', RUNNER_TEMP: cwd };
  const { stdout, stderr, status } = spawnSync(process.execPath, ['install.cjs'], { cwd, env, encoding: 'utf8' });
  return { version: stdout.trim(), problem: stderr.trim(), status };
}

describe('success cases', () => {
  it.each([
    'hancraftedVersion: 0.4.0\n',
    "# ours\nhancraftedVersion: '0.4.0'\n",
    'hancraftedVersion: "0.4.0-rc.1" # the candidate\n',
    'hancraftedVersion:   0.4.0   # the release\n',
    "\uFEFFhancraftedVersion: '0.4.0'\r\nproject:\r\n  baseBranch: main\r\n",
    "init:\n  integrations: []\nhancraftedVersion: '0.4.0'",
  ])('installs the release that the config names in %j', (config) => {
    // ARRANGE
    const { hancraftedVersion } = parse(config) as { hancraftedVersion: string };
    // ACT
    const actual = installWith(config);
    // ASSERT
    expect(actual).toEqual({ version: hancraftedVersion, problem: '', status: 0 });
  });
});

describe('failure cases', () => {
  it.each(['hancraftedVersion: "0.4.0 draft"\n', 'hancraftedVersion: 0.4.0 draft\n', "hancraftedVersion: 'latest'\n"])(
    'refuses %j, which is no version, and does not install a part of it',
    (config) => {
      // ARRANGE
      const problem = '::error::hancraftedVersion in hancrafted.config.yaml is not a semantic version';
      // ACT
      const actual = installWith(config);
      // ASSERT
      expect(actual).toEqual({ version: '', problem, status: 1 });
    },
  );
});

describe('edge cases', () => {
  it.each([
    "{ hancraftedVersion: '0.4.0', project: { baseBranch: main } }\n",
    "{\nhancraftedVersion: '0.4.0',\n}\n",
    "hancraftedVersion:\n  '0.4.0'\n",
    "project:\n  hancraftedVersion: '0.4.0'\n",
    'project: {}\n',
  ])('says how to write the version when it does not stand on a line of its own, as in %j', (config) => {
    // ARRANGE
    const wayOut = "Write it at the start of a line of its own, such as hancraftedVersion: '1.2.3'.";
    // ACT
    const actual = installWith(config);
    // ASSERT
    expect(actual).toMatchObject({ version: '', status: 1 });
    expect(actual.problem).toContain(wayOut);
  });
});
