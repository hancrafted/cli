import { copyFileSync, mkdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { git, makeDir, REFINE_SCRIPTS, runBash, type RunResult, writeTree } from './test-helpers.ts';

const VERSION = '0.5.0';
const HOME = 'docs/agents/skill-home/refine';
const OLD_HOME = 'docs/refine';
const MENTAL_MODEL = '2. **C5 Disagreement**: push back or flag once.\n';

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

interface Checkouts {
  main: string;
  worktree: string;
}

function commitHome(dir: string): void {
  git(dir, ['init', '--quiet', '--initial-branch=main']);
  writeTree(dir, { '.gitignore': `${HOME}/local/\n`, [`${HOME}/AGENTS.md`]: contract(VERSION) });
  git(dir, ['add', '.']);
  git(dir, ['commit', '--quiet', '-m', 'home']);
}

function linkedWorktree(mainLocal: Record<string, string>, worktreeLocal: Record<string, string>): Checkouts {
  const root = realpathSync(makeDir('home-worktree'));
  const main = join(root, 'main checkout');
  const worktree = join(root, 'linked worktree');
  mkdirSync(main);
  commitHome(main);
  git(main, ['worktree', 'add', '--quiet', '--detach', worktree]);
  writeTree(join(main, HOME, 'local'), mainLocal);
  writeTree(join(worktree, HOME, 'local'), worktreeLocal);
  return { main, worktree };
}

const CURRENT_PROFILE = '---\nquestions:\n  trust: 00000000\n---\n\n- **C5 Disagreement:** push back.\n';
const CHANGED_PROFILE = '---\nquestions:\n  disagreement: 00000000\n---\n\n- **C5 Disagreement:** push back.\n';

function installedHomeScript(skillText: string): string {
  const skill = makeDir('skill');
  writeTree(skill, { 'SKILL.md': skillText, 'scripts/README.md': 'x\n', 'references/mental-model.md': MENTAL_MODEL });
  copyFileSync(join(REFINE_SCRIPTS, 'profile.sh'), join(skill, 'scripts/profile.sh'));
  const script = join(skill, 'scripts/home.sh');
  copyFileSync(join(REFINE_SCRIPTS, 'home.sh'), script);
  return script;
}

const SKILL_TEXT = `---\nname: refine\nmetadata:\n  version: '${VERSION}'\n---\n\n# Refine\n`;

const runHome = (args: string[], dir: string, skillText = SKILL_TEXT): RunResult =>
  runBash(installedHomeScript(skillText), args, dir);

describe('success cases', () => {
  it('asks for Project setup when no home exists', () => {
    // ARRANGE
    const dir = repo({ 'README.md': 'x\n' });
    const expected = 'State: setup\n';
    // ACT
    const result = runHome([], dir);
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
    const result = runHome([], dir);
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
    const result = runHome([], dir);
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
    const result = runHome([], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Note: .*\/refine migrate/m);
  });

  it('asks for User setup when the local folder is missing', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION) });
    const expected = 'State: user-setup\n';
    // ACT
    const result = runHome([], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).toMatch(/^Next: .*User setup/m);
  });

  it('reports State: migrate for a version difference', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract('0.2.9'), [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: migrate\n';
    // ACT
    const result = runHome(['--migrate'], dir);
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
    const result = runHome(['--migrate'], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
  });

  it('names the version of its own SKILL.md in the note', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract('0.2.9'), [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'the home is on refine@0.2.9 and this skill is refine@0.5.0;';
    // ACT
    const result = runHome([], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
  });

  it('tells the agent in the Next line to open its reply with the note', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract('0.2.9'), [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = /^Next: Open your reply to the Refiner with the Note line below, verbatim\. .*start the Session$/m;
    // ACT
    const result = runHome([], dir);
    // ASSERT
    expect(result.stdout).toMatch(expected);
  });

  it('names /refine migrate in the Next line', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${OLD_HOME}/README.md`]: contract('0.2.0') });
    // ACT
    const result = runHome([], dir);
    // ASSERT
    expect(result.stdout).toMatch(/^Next: .*\/refine migrate/m);
  });
});

describe('failure cases', () => {
  it('stops when its own SKILL.md states no version', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${HOME}/local/calibration.md`]: 'x\n' });
    const skillText = '---\nname: refine\n---\n\n# Refine\n';
    // ACT
    const result = runHome([], dir, skillText);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('no metadata.version');
    expect(result.stdout).toBe('');
  });

  it('stops when the old and the new home both hold a contract', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${OLD_HOME}/README.md`]: contract('0.2.0') });
    const expected = 'State: conflict\n';
    // ACT
    const result = runHome([], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('stops when the new home folder exists beside a 0.2.0 home', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/workflow.yml`]: 'base: main\n', [`${OLD_HOME}/README.md`]: contract('0.2.0') });
    const expected = 'State: conflict\n';
    // ACT
    const result = runHome([], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('refuses an unknown argument', () => {
    // ARRANGE
    const dir = repo({});
    const usageExit = 2;
    // ACT
    const result = runHome(['--other'], dir);
    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain('Usage');
  });
});

describe('edge cases', () => {
  it('names each file it finds in the local folder of a ready home', () => {
    // ARRANGE
    const dir = repo({
      [`${HOME}/AGENTS.md`]: contract(VERSION),
      [`${HOME}/local/calibration.md`]: 'x\n',
      [`${HOME}/local/grilling-format.md`]: 'x\n',
    });
    const profileLine = `Local: ${HOME}/local/calibration.md\n`;
    const formatLine = `Local: ${HOME}/local/grilling-format.md\n`;
    // ACT
    const result = runHome([], dir);
    // ASSERT
    expect(result.stdout).toContain(profileLine);
    expect(result.stdout).toContain(formatLine);
    expect(result.stdout).toMatch(/^Next: .*each Local file below/m);
  });

  it('names a profile question whose text changed since the profile was saved', () => {
    // ARRANGE
    const saved = '---\nquestions:\n  disagreement: 00000000\n---\n\n- **C5 Disagreement:** push back.\n';
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${HOME}/local/calibration.md`]: saved });
    const expected = 'Ask again: C5 disagreement: changed\n';
    // ACT
    const result = runHome([], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });

  it('names no question again for a profile that answers every question', () => {
    // ARRANGE
    const saved = '---\nquestions:\n  trust: 00000000\n---\n\n- **C5 Disagreement:** push back.\n';
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${HOME}/local/calibration.md`]: saved });
    const expected = 'Ask again: none, unless its stale_after has passed\n';
    // ACT
    const result = runHome([], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
  });

  it('says the local folder of a ready home holds no file refine reads', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${HOME}/local/notes.md`]: 'x\n' });
    const expected = 'Local: none\n';
    // ACT
    const result = runHome([], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).not.toContain('notes.md');
  });

  it('reports a ready home', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: ready\n';
    // ACT
    const result = runHome([], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(result.stdout).not.toMatch(/Note/);
  });

  it('moves a local folder the old home left behind', () => {
    // ARRANGE
    const dir = repo({ [`${HOME}/AGENTS.md`]: contract(VERSION), [`${OLD_HOME}/local/calibration.md`]: 'x\n' });
    const expected = 'State: move-local\n';
    const command = `mv ${OLD_HOME}/local ${HOME}/local`;
    // ACT
    const result = runHome([], dir);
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
    const result = runHome([], dir);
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
    const result = runHome([], dir);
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
    const result = runHome([], dir);
    // ASSERT
    expect(result.stdout).toContain(expected);
  });

  it('keeps the setup, move and conflict states', () => {
    // ARRANGE
    const setup = repo({ 'README.md': 'x\n' });
    const move = repo({ [`${OLD_HOME}/README.md`]: contract('0.2.0') });
    // ACT
    const setupResult = runHome(['--migrate'], setup);
    const moveResult = runHome(['--migrate'], move);
    // ASSERT
    expect(setupResult.stdout).toContain('State: setup\n');
    expect(moveResult.stdout).toContain('State: move\n');
  });

  it('uses the profile of the main checkout when the worktree has no local folder', () => {
    // ARRANGE
    const { main, worktree } = linkedWorktree({ 'calibration.md': CHANGED_PROFILE }, {});
    // ACT
    const result = runHome([], worktree);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('State: ready\n');
    expect(result.stdout).toContain(`Local: ${main}/${HOME}/local/calibration.md\n`);
    expect(result.stdout).toContain('Ask again: C5 disagreement: changed\n');
  });

  it('prefers the file of the worktree and asks again from that same file', () => {
    // ARRANGE
    const { main, worktree } = linkedWorktree(
      { 'calibration.md': CHANGED_PROFILE },
      { 'calibration.md': CURRENT_PROFILE },
    );
    // ACT
    const result = runHome([], worktree);
    // ASSERT
    expect(result.stdout).toContain(`Local: ${HOME}/local/calibration.md\n`);
    expect(result.stdout).not.toContain(`Local: ${main}`);
    expect(result.stdout).toContain('Ask again: none, unless its stale_after has passed\n');
  });

  it('resolves each file on its own when each checkout holds one', () => {
    // ARRANGE
    const { main, worktree } = linkedWorktree({ 'calibration.md': CURRENT_PROFILE }, { 'grilling-format.md': 'x\n' });
    // ACT
    const result = runHome([], worktree);
    // ASSERT
    expect(result.stdout).toContain(`Local: ${main}/${HOME}/local/calibration.md\n`);
    expect(result.stdout).toContain(`Local: ${HOME}/local/grilling-format.md\n`);
  });

  it('asks for User setup in the main checkout when neither has a local folder', () => {
    // ARRANGE
    const { main, worktree } = linkedWorktree({}, {});
    // ACT
    const result = runHome([], worktree);
    // ASSERT
    expect(result.stdout).toContain('State: user-setup\n');
    expect(result.stdout).toContain(`create ${main}/${HOME}/local/\n`);
  });

  it('names the main checkout as the place to save', () => {
    // ARRANGE
    const { main, worktree } = linkedWorktree({}, { 'grilling-format.md': 'x\n' });
    // ACT
    const result = runHome([], worktree);
    // ASSERT
    expect(result.stdout).toContain(`Save to: ${main}/${HOME}/local/\n`);
    expect(result.stdout).not.toMatch(/^Hidden:/m);
  });

  it('says that the profile of the worktree hides one saved to the main checkout', () => {
    // ARRANGE
    const { main, worktree } = linkedWorktree({}, { 'calibration.md': CURRENT_PROFILE });
    // ACT
    const result = runHome([], worktree);
    // ASSERT
    expect(result.stdout).toContain(`Save to: ${main}/${HOME}/local/\n`);
    expect(result.stdout).toMatch(/^Hidden: /m);
  });

  it('judges the old local folder on the worktree, whatever the main checkout holds', () => {
    // ARRANGE
    const { worktree } = linkedWorktree({ 'calibration.md': CURRENT_PROFILE }, {});
    writeTree(worktree, { [`${OLD_HOME}/local/calibration.md`]: 'x\n' });
    // ACT
    const result = runHome([], worktree);
    // ASSERT
    expect(result.stdout).toContain('State: move-local\n');
  });

  it('moves the old local folder of the main checkout instead of creating an empty one beside it', () => {
    // ARRANGE
    const { main, worktree } = linkedWorktree({}, {});
    writeTree(main, { [`${OLD_HOME}/local/calibration.md`]: CURRENT_PROFILE });
    // ACT
    const result = runHome([], worktree);
    // ASSERT
    expect(result.stdout).toContain('State: user-setup\n');
    expect(result.stdout).toContain(`mv "${main}/${OLD_HOME}/local" "${main}/${HOME}/local"\n`);
  });

  it('leaves a main checkout alone whose branch still has the 0.2.0 home', () => {
    // ARRANGE
    const { main, worktree } = linkedWorktree({}, {});
    git(main, ['rm', '--quiet', '-r', HOME]);
    writeTree(main, { [`${OLD_HOME}/README.md`]: contract('0.2.0') });
    // ACT
    const result = runHome([], worktree);
    // ASSERT
    expect(result.stdout).toContain(`create ${HOME}/local/\n`);
    expect(result.stdout).not.toContain(main);
  });

  it('keeps the output for a home in a subfolder of a plain checkout', () => {
    // ARRANGE
    const { main } = linkedWorktree({}, {});
    const subfolder = join(main, 'package');
    writeTree(subfolder, { [`${HOME}/AGENTS.md`]: contract(VERSION), [`${HOME}/local/calibration.md`]: 'x\n' });
    // ACT
    const result = runHome([], subfolder);
    // ASSERT
    expect(result.stdout).toContain(`Local: ${HOME}/local/calibration.md\n`);
    expect(result.stdout).not.toMatch(/^(Save to|Hidden):/m);
  });

  it('keeps the output of a plain checkout that has a linked worktree', () => {
    // ARRANGE
    const { main } = linkedWorktree({ 'calibration.md': CURRENT_PROFILE }, { 'grilling-format.md': 'x\n' });
    const expected = [
      'State: ready',
      `Next: Read ${HOME}/AGENTS.md and each Local file below, then start the Session`,
      `Local: ${HOME}/local/calibration.md`,
      'Ask again: none, unless its stale_after has passed',
      '',
    ].join('\n');
    // ACT
    const result = runHome([], main);
    // ASSERT
    expect(result.stdout).toBe(expected);
  });

  it('asks for User setup in the worktree of a bare repository', () => {
    // ARRANGE
    const { main } = linkedWorktree({}, {});
    const root = realpathSync(makeDir('home-bare'));
    const worktree = join(root, 'worktree');
    git(root, ['clone', '--quiet', '--bare', main, 'bare.git']);
    git(join(root, 'bare.git'), ['worktree', 'add', '--quiet', '--detach', worktree]);
    // ACT
    const result = runHome([], worktree);
    // ASSERT
    expect(result.stdout).toContain('State: user-setup\n');
    expect(result.stdout).toContain(`create ${HOME}/local/\n`);
  });

  it('asks for User setup in a submodule and in a worktree of it', () => {
    // ARRANGE
    const { main } = linkedWorktree({}, {});
    const root = realpathSync(makeDir('home-super'));
    const submodule = join(root, 'sub');
    const worktree = join(realpathSync(makeDir('home-sub')), 'worktree');
    git(root, ['init', '--quiet']);
    git(root, ['-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'add', main, 'sub']);
    git(submodule, ['worktree', 'add', '--quiet', '--detach', worktree]);
    // ACT
    const inSubmodule = runHome([], submodule);
    const inWorktree = runHome([], worktree);
    // ASSERT
    expect(inSubmodule.stdout).toContain(`create ${HOME}/local/\n`);
    expect(inWorktree.stdout).toContain(`create ${HOME}/local/\n`);
  });
});
