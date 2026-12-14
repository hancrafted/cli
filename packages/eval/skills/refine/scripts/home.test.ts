import { describe, expect, it } from 'vitest';

import { bashRunner, makeDir, writeTree } from './test-helpers.ts';

const runBash = bashRunner(import.meta.dirname);

const VERSION = '0.4.0';
const HOME = 'docs/agents/skill-home/refine';
const OLD_HOME = 'docs/refine';

function contract(version: string): string {
  return [
    '---',
    'type: agent-guide',
    'generated:',
    `  by: refine@${version}`,
    '  at: 2026-12-08',
    '---',
    '',
    '# Refine',
    '',
  ].join('\n');
}

function repo(files: Record<string, string>): string {
  const dir = makeDir('home');
  writeTree(dir, files);
  return dir;
}

describe('success cases', () => {
  it('asks for Project setup when no home exists', async () => {
    // ARRANGE
    const dir = repo({ 'README.md': 'x\n' });
    const expected = 'State: setup\n';
    // ACT
    const result = await runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Next: .*Project setup/m);
  });

  it('asks for Home migration when only the 0.2.0 home exists', async () => {
    // ARRANGE
    const dir = repo({ [`${OLD_HOME}/README.md`]: contract('0.2.0'), [`${OLD_HOME}/workflow.yml`]: 'base: main\n' });
    const expected = 'State: move\n';
    // ACT
    const result = await runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Next: .*Home migration/m);
  });

  it('asks for Home migration when the home records another version', async () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract('0.2.9'), [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: migrate\n';
    // ACT
    const result = await runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Next: .*Home migration/m);
  });

  it('asks for User setup when the local folder is missing', async () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION) });
    const expected = 'State: user-setup\n';
    // ACT
    const result = await runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Next: .*User setup/m);
  });
});

describe('failure cases', () => {
  it('refuses a call without a version', async () => {
    // ARRANGE
    const dir = repo({});
    const expected = 'Usage';
    const usageExit = 2;
    // ACT
    const result = await runBash('home.sh', [], dir);
    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain(expected);
  });

  it('stops when the old and the new home both hold a contract', async () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${OLD_HOME}/README.md`]: contract('0.2.0') });
    const expected = 'State: conflict\n';
    // ACT
    const result = await runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('stops when the new home folder exists beside a 0.2.0 home', async () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/workflow.yml`]: 'base: main\n', [`${OLD_HOME}/README.md`]: contract('0.2.0') });
    const expected = 'State: conflict\n';
    // ACT
    const result = await runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });
});

describe('edge cases', () => {
  it('reports a ready home', async () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: ready\n';
    // ACT
    const result = await runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
  });

  it('moves a local folder the old home left behind', async () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${OLD_HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: move-local\n';
    const command = `mv ${OLD_HOME}/local ${HOME}/local`;
    // ACT
    const result = await runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toContain(command);
  });

  it('reads the version from a contract with quoted values', async () => {
    // ARRANGE
    const quoted = contract(VERSION).replace(`by: refine@${VERSION}`, `by: 'refine@${VERSION}'`);
    const dir = repo({ [`${HOME}/AGENTS.md`]: quoted, [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: ready\n';
    // ACT
    const result = await runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
  });

  it('asks for Home migration when a current-version home still has roles:', async () => {
    // ARRANGE
    const dir = repo({
      [`${HOME}/AGENTS.md`]: contract(VERSION),
      [`${HOME}/workflow.yml`]: 'base: main\nroles:\n  tech-lead:\n    ask: [scope]\n',
      [`${HOME}/local/calibration.md`]: 'x\n',
    });
    const expected = 'State: migrate\n';
    // ACT
    const result = await runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Next: .*roles:.*concerns:/m);
  });

  it('reports a ready home whose workflow.yml has concerns: and a commented roles:', async () => {
    // ARRANGE
    const dir = repo({
      [`${HOME}/AGENTS.md`]: contract(VERSION),
      [`${HOME}/workflow.yml`]: '# roles: were renamed\nconcerns:\n  product:\n    ask: [scope]\n',
      [`${HOME}/local/calibration.md`]: 'x\n',
    });
    const expected = 'State: ready\n';
    // ACT
    const result = await runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
  });
});
