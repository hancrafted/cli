import { describe, expect, it } from 'vitest';

import { makeDir, runBash, writeTree } from './test-helpers.ts';

const VERSION = '0.5.0';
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
  it('asks for Project setup when no home exists', () => {
    // ARRANGE
    const dir = repo({ 'README.md': 'x\n' });
    const expected = 'State: setup\n';
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Next: .*Project setup/m);
  });

  it('stops with the migrate line when only the 0.2.0 home exists', () => {
    // ARRANGE
    const dir = repo({ [`${OLD_HOME}/README.md`]: contract('0.2.0'), [`${OLD_HOME}/workflow.yml`]: 'base: main\n' });
    const expected = 'State: move\n';
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Next: Stop.*\/refine migrate/m);
    expect(result.stdout).not.toMatch(/on the Maintainer's yes/);
  });

  it('continues on a home that records another version and names /refine migrate', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract('0.2.9'), [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: ready\n';
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Note: .*\/refine migrate/m);
    expect(result.stdout).not.toMatch(/Home migration/);
  });

  it('asks for User setup with the note when an older home has no local folder', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract('0.2.9') });
    const expected = 'State: user-setup\n';
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Note: .*\/refine migrate/m);
  });

  it('asks for User setup when the local folder is missing', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION) });
    const expected = 'State: user-setup\n';
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Next: .*User setup/m);
  });

  it('reports State: migrate for a version difference', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract('0.2.9'), [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: migrate\n';
    // ACT
    const result = runBash('home.sh', [VERSION, '--migrate'], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Next: .*Home migration/m);
  });

  it('reports State: ready for a current home', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: ready\n';
    // ACT
    const result = runBash('home.sh', [VERSION, '--migrate'], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
  });

  it('names /refine migrate in the Next line', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${OLD_HOME}/README.md`]: contract('0.2.0') });
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toMatch(/^Next: .*\/refine migrate/m);
  });
});

describe('failure cases', () => {
  it('refuses a call without a version', () => {
    // ARRANGE
    const dir = repo({});
    const expected = 'Usage';
    const usageExit = 2;
    // ACT
    const result = runBash('home.sh', [], dir);
    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain(expected);
  });

  it('stops when the old and the new home both hold a contract', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${OLD_HOME}/README.md`]: contract('0.2.0') });
    const expected = 'State: conflict\n';
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('stops when the new home folder exists beside a 0.2.0 home', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/workflow.yml`]: 'base: main\n', [`${OLD_HOME}/README.md`]: contract('0.2.0') });
    const expected = 'State: conflict\n';
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('refuses an unknown second argument', () => {
    // ARRANGE
    const dir = repo({});
    const usageExit = 2;
    // ACT
    const result = runBash('home.sh', [VERSION, '--other'], dir);
    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain('Usage');
  });
});

describe('edge cases', () => {
  it('reports a ready home', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: ready\n';
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).not.toMatch(/^Note:/m);
  });

  it('moves a local folder the old home left behind', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${OLD_HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: move-local\n';
    const command = `mv ${OLD_HOME}/local ${HOME}/local`;
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toContain(command);
  });

  it('reads the version from a contract with quoted values', () => {
    // ARRANGE
    const quoted = contract(VERSION).replace(`by: refine@${VERSION}`, `by: 'refine@${VERSION}'`);
    const dir = repo({ [`${HOME}/AGENTS.md`]: quoted, [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: ready\n';
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
  });

  it('stops with the migrate line when a current-version home still has roles:', () => {
    // ARRANGE
    const dir = repo({
      [`${HOME}/AGENTS.md`]: contract(VERSION),
      [`${HOME}/workflow.yml`]: 'base: main\nroles:\n  tech-lead:\n    ask: [scope]\n',
      [`${HOME}/local/calibration.md`]: 'x\n',
    });
    const expected = 'State: migrate\n';
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Next: Stop.*\/refine migrate/m);
    expect(result.stdout).not.toMatch(/on the Maintainer's yes/);
  });

  it('reports a ready home whose workflow.yml has concerns: and a commented roles:', () => {
    // ARRANGE
    const dir = repo({
      [`${HOME}/AGENTS.md`]: contract(VERSION),
      [`${HOME}/workflow.yml`]: '# roles: were renamed\nconcerns:\n  product:\n    ask: [scope]\n',
      [`${HOME}/local/calibration.md`]: 'x\n',
    });
    const expected = 'State: ready\n';
    // ACT
    const result = runBash('home.sh', [VERSION], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
  });

  it('keeps the setup, move and conflict states', () => {
    // ARRANGE
    const setup = repo({ 'README.md': 'x\n' });
    const move = repo({ [`${OLD_HOME}/README.md`]: contract('0.2.0') });
    // ACT
    const setupResult = runBash('home.sh', [VERSION, '--migrate'], setup);
    const moveResult = runBash('home.sh', [VERSION, '--migrate'], move);
    // ASSERT
    expect(setupResult.stdout).toContain('State: setup\n');
    expect(moveResult.stdout).toContain('State: move\n');
  });
});
