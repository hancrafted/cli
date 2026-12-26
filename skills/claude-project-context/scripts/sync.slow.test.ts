import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { CONFIG_PATH, CONTRACT_PATH, DEFAULT_CANDIDATES, GITIGNORE_LINE, parseConfig } from './plan.pure.ts';

const CLI = path.join(import.meta.dirname, 'sync.ts');
const LONG_AGO = '2020-01-01T00:00:00Z';
const SOMETIME_RECENT = 'now';

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();

function write(root: string, files: Record<string, string>): void {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
}

function commit(main: string, files: Record<string, string>, when: string): void {
  write(main, files);
  git(main, 'add', '-A');
  const date = when === SOMETIME_RECENT ? {} : { GIT_COMMITTER_DATE: when, GIT_AUTHOR_DATE: when };
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'c'], {
    cwd: main,
    env: { ...process.env, ...date },
  });
}

function configText(files: string[], candidates = DEFAULT_CANDIDATES): string {
  return `files:\n${files.map((file) => `  - ${file}`).join('\n')}\ncandidates:\n${candidates.map((glob) => `  - '${glob}'`).join('\n')}\n`;
}

function fixture(files: Record<string, string>) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'cpc-cli-')));
  const main = path.join(root, 'main');
  const home = path.join(root, 'home');
  mkdirSync(main);
  mkdirSync(home);
  git(main, 'init', '-q', '-b', 'main');
  commit(main, files, LONG_AGO);
  return { root, main, home };
}

function sessionEdit({ home, main }: { home: string; main: string }, name: string, edited: string[]): void {
  const logDirectory = path.join(home, '.claude', 'projects', main.replaceAll(/[/.]/g, '-'));
  const lines = edited.map((file) =>
    JSON.stringify({ message: { content: [{ type: 'tool_use', name: 'Edit', input: { file_path: file } }] } }),
  );
  write(logDirectory, { [`${name}.jsonl`]: lines.join('\n') + '\n' });
}

function run(cwd: string, home: string, ...args: string[]) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, HOME: home },
  });
  return { status: result.status, out: result.stdout + result.stderr };
}

const OLD_HOME = 'docs/claude-project-context';
const SKILL = '---\nname: x\n---\n# X\n';
const BASE_FILES = {
  'README.md': 'readme',
  'AGENTS.md': 'agents',
  'docs/a.md': 'doc a',
  'src/app.ts': 'code',
};

describe('success cases', () => {
  describe('setup', () => {
    it('proposes the default-candidate files and the skills a recent commit touched, writing nothing', () => {
      // ARRANGE
      const { main, home } = fixture({ ...BASE_FILES, 'skills/old/SKILL.md': SKILL, 'skills/new/SKILL.md': SKILL });
      commit(main, { 'skills/new/scripts/run.ts': 'x' }, SOMETIME_RECENT);
      const expectedLines = ['  - README.md', '  - docs/a.md', '  - skills/new/SKILL.md'];
      const unexpected = ['skills/old/SKILL.md', 'src/app.ts'];
      // ACT
      const result = run(main, home, '--setup');
      // ASSERT
      expect(result.status).toBe(0);
      for (const line of expectedLines) expect(result.out).toContain(line);
      for (const file of unexpected) expect(result.out).not.toContain(file);
      expect(existsSync(path.join(main, CONFIG_PATH))).toBe(false);
    });

    it('writes the home AGENTS.md as the contract, stamped with the skill version', () => {
      // ARRANGE
      const { main, home } = fixture({ ...BASE_FILES });
      const version = /version: '([^']+)'/.exec(
        readFileSync(path.join(import.meta.dirname, '..', 'SKILL.md'), 'utf8'),
      )?.[1];
      // ACT
      const result = run(main, home, '--setup', '--write', 'README.md');
      // ASSERT
      const contract = readFileSync(path.join(main, CONTRACT_PATH), 'utf8');
      expect(result.status).toBe(0);
      expect(contract).toContain(`by: claude-project-context@${version}`);
    });

    it('rewrites the AGENTS.md stamp on --migrate and warns on a plain run when it differs', () => {
      // ARRANGE
      const { main, home } = fixture({ ...BASE_FILES, [CONFIG_PATH]: configText(['README.md']) });
      write(main, { [CONTRACT_PATH]: '---\ngenerated:\n  by: claude-project-context@0.0.1\n---\n' });
      git(main, 'add', '-A');
      // ACT
      const warned = run(main, home);
      const migrated = run(main, home, '--migrate');
      const after = run(main, home);
      // ASSERT
      expect(warned.out).toContain('--migrate');
      expect(migrated.status).toBe(0);
      expect(readFileSync(path.join(main, CONTRACT_PATH), 'utf8')).not.toContain('0.0.1');
      expect(after.out).not.toContain('--migrate');
    });

    it('moves an old home on --migrate, keeping the config and its upload folders, and is idempotent', () => {
      // ARRANGE
      const { main, home } = fixture({
        ...BASE_FILES,
        '.gitignore': `node_modules\n${OLD_HOME}/*/\n`,
        [`${OLD_HOME}/config.yml`]: configText(['docs/a.md']),
        [`${OLD_HOME}/README.md`]: '---\ngenerated:\n  by: claude-project-context@1.1.0\n---\n',
      });
      write(main, { [`${OLD_HOME}/main/a.md`]: 'uploaded', [`${OLD_HOME}/main/.synced`]: LONG_AGO });
      // ACT
      const first = run(main, home, '--migrate');
      const second = run(main, home, '--migrate');
      // ASSERT
      expect(first.status).toBe(0);
      expect(second.status).toBe(0);
      expect(existsSync(path.join(main, OLD_HOME))).toBe(false);
      expect(readFileSync(path.join(main, CONFIG_PATH), 'utf8')).toBe(configText(['docs/a.md']));
      expect(readFileSync(path.join(main, CONTRACT_PATH), 'utf8')).not.toContain('1.1.0');
      expect(readFileSync(path.join(main, path.dirname(CONFIG_PATH), 'main', 'a.md'), 'utf8')).toBe('uploaded');
      expect(readFileSync(path.join(main, '.gitignore'), 'utf8')).toBe(`node_modules\n${GITIGNORE_LINE}\n`);
    });

    it('moves the old home with git mv and renames its README.md to AGENTS.md, so git shows renames', () => {
      // ARRANGE
      const { main, home } = fixture({
        ...BASE_FILES,
        [`${OLD_HOME}/config.yml`]: configText(['docs/a.md']),
        [`${OLD_HOME}/README.md`]: '---\ngenerated:\n  by: claude-project-context@1.1.0\n---\n',
      });
      const expectedRenames = [
        `R  ${OLD_HOME}/config.yml -> ${CONFIG_PATH}`,
        `RM ${OLD_HOME}/README.md -> ${CONTRACT_PATH}`,
      ];
      // ACT
      const result = run(main, home, '--migrate');
      const staged = git(main, 'status', '--porcelain').split('\n');
      // ASSERT
      expect(result.status).toBe(0);
      expect(staged).toEqual(expect.arrayContaining(expectedRenames));
    });

    it('refuses to move an old home when the new one already has a config', () => {
      // ARRANGE
      const { main, home } = fixture({
        ...BASE_FILES,
        [`${OLD_HOME}/config.yml`]: configText(['docs/a.md']),
        [CONFIG_PATH]: configText(['README.md']),
      });
      // ACT
      const result = run(main, home, '--migrate');
      // ASSERT
      expect(result.status).toBe(1);
      expect(result.out).toContain('both');
      expect(existsSync(path.join(main, OLD_HOME, 'config.yml'))).toBe(true);
    });

    it('refuses to move an old home when the new home exists without a clashing file', () => {
      // ARRANGE
      const { main, home } = fixture({
        ...BASE_FILES,
        [`${OLD_HOME}/config.yml`]: configText(['docs/a.md']),
        [CONTRACT_PATH]: '---\ngenerated:\n  by: claude-project-context@2.0.0\n---\n',
      });
      const expected = `both ${OLD_HOME}/ and ${path.dirname(CONFIG_PATH)}/ exist; merge them by hand, then rerun`;
      // ACT
      const result = run(main, home, '--migrate');
      // ASSERT
      expect(result.status).toBe(1);
      expect(result.out).toContain(expected);
      expect(existsSync(path.join(main, OLD_HOME, 'config.yml'))).toBe(true);
    });

    it('points a plain run at --migrate while the home is at the old path', () => {
      // ARRANGE
      const { main, home } = fixture({ ...BASE_FILES, [`${OLD_HOME}/config.yml`]: configText(['docs/a.md']) });
      // ACT
      const result = run(main, home);
      // ASSERT
      expect(result.status).toBe(1);
      expect(result.out).toContain('--migrate');
    });

    it('writes the confirmed list as the config and adds the gitignore line once', () => {
      // ARRANGE
      const { main, home } = fixture({ ...BASE_FILES, '.gitignore': 'node_modules\n' });
      const confirmed = ['README.md', 'docs/a.md'];
      const expectedConfig = { files: confirmed, candidates: DEFAULT_CANDIDATES };
      // ACT
      const result = run(main, home, '--setup', '--write', ...confirmed);
      // ASSERT
      const config = parseConfig(readFileSync(path.join(main, CONFIG_PATH), 'utf8'));
      const ignore = readFileSync(path.join(main, '.gitignore'), 'utf8');
      expect(result.status).toBe(0);
      expect(config).toEqual(expectedConfig);
      expect(ignore).toBe(`node_modules\n${GITIGNORE_LINE}\n`);
    });
  });

  describe('dry run', () => {
    it('reports added files, proposes a session-edited doc and writes nothing', () => {
      // ARRANGE
      const { main, home } = fixture({ ...BASE_FILES, 'docs/b.md': 'doc b', [CONFIG_PATH]: configText(['README.md']) });
      sessionEdit({ home, main }, 'one', [path.join(main, 'docs/b.md'), path.join(main, 'src/app.ts')]);
      const expected = ['added: README.md', 'propose adding: docs/b.md', 'dry run'];
      const folder = path.join(main, 'docs', 'agents', 'skill-home', 'claude-project-context', 'main');
      // ACT
      const result = run(main, home);
      // ASSERT
      expect(result.status).toBe(0);
      for (const line of expected) expect(result.out).toContain(line);
      expect(result.out).not.toContain('src/app.ts');
      expect(existsSync(folder)).toBe(false);
    });

    it('proposes every Markdown file of a skill whose script a commit touched, and not the other skills', () => {
      // ARRANGE
      const { main, home } = fixture({
        ...BASE_FILES,
        'skills/idle/SKILL.md': SKILL,
        'skills/busy/SKILL.md': SKILL,
        'skills/busy/references/deep.md': 'deep',
        [CONFIG_PATH]: configText(['README.md']),
      });
      commit(main, { 'skills/busy/scripts/run.ts': 'x' }, SOMETIME_RECENT);
      const expected = 'propose adding: skills/busy/SKILL.md, skills/busy/references/deep.md';
      const unexpected = 'skills/idle';
      // ACT
      const result = run(main, home);
      // ASSERT
      expect(result.out).toContain(expected);
      expect(result.out).not.toContain(unexpected);
    });

    it('counts a session edit in another worktree for main/ but not for the branch folder', () => {
      // ARRANGE
      const { main, home } = fixture({ ...BASE_FILES, 'docs/b.md': 'b', [CONFIG_PATH]: configText(['README.md']) });
      git(main, 'branch', 'feat/x');
      const tree = path.join(path.dirname(main), 'tree');
      git(main, 'worktree', 'add', '-q', tree, 'feat/x');
      sessionEdit({ home, main }, 'other', [path.join(main, 'docs/b.md')]);
      const branchHeading = 'docs/agents/skill-home/claude-project-context/feat-x/ (feat/x)';
      const proposal = 'propose adding: docs/b.md';
      // ACT
      const result = run(tree, home);
      // ASSERT
      const mainSection = result.out.slice(0, result.out.indexOf(branchHeading));
      const branchSection = result.out.slice(result.out.indexOf(branchHeading));
      expect(mainSection).toContain(proposal);
      expect(branchSection).not.toContain(proposal);
    });
  });

  describe('apply', () => {
    it('writes each file under its upload name, stamps the folder and names the folder to upload', () => {
      // ARRANGE
      const { main, home } = fixture({
        ...BASE_FILES,
        'skills/drive/SKILL.md': SKILL,
        'skills/drive/references/worktrees.md': 'wt',
        [CONFIG_PATH]: configText(['README.md', 'skills/drive/**/*.md']),
      });
      const folder = path.join(main, 'docs', 'agents', 'skill-home', 'claude-project-context', 'main');
      const expectedNames = ['README.md', 'drive-SKILL.md', 'drive-worktrees.md'];
      // ACT
      const result = run(main, home, '--apply');
      // ASSERT
      expect(result.status).toBe(0);
      for (const name of expectedNames) expect(existsSync(path.join(folder, name))).toBe(true);
      expect(readFileSync(path.join(folder, 'drive-SKILL.md'), 'utf8')).toBe(SKILL);
      expect(existsSync(path.join(folder, '.synced'))).toBe(true);
      expect(result.out).toContain(`upload folder: ${folder}`);
    });

    it('names as the upload folder only the targets it wrote, not main/ when main has no config', () => {
      // ARRANGE
      const { main, home } = fixture({ ...BASE_FILES });
      git(main, 'checkout', '-q', '-b', 'feat/x');
      commit(main, { [CONFIG_PATH]: configText(['README.md']) }, SOMETIME_RECENT);
      const contextRoot = path.join(main, 'docs', 'agents', 'skill-home', 'claude-project-context');
      // ACT
      const result = run(main, home, '--apply');
      // ASSERT
      expect(result.out).toContain(`upload folder: ${path.join(contextRoot, 'feat-x')}`);
      expect(result.out).not.toContain(`upload folder: ${path.join(contextRoot, 'main')}`);
    });

    it('falls back to the 7-day lookback when the .synced stamp is corrupt', () => {
      // ARRANGE
      const { main, home } = fixture({ ...BASE_FILES, [CONFIG_PATH]: configText(['README.md']) });
      const folder = path.join(main, 'docs', 'agents', 'skill-home', 'claude-project-context', 'main');
      write(folder, { '.synced': 'not a date\n' });
      // ACT
      const result = run(main, home);
      // ASSERT
      expect(result.status).toBe(0);
      expect(result.out).toContain('dry run');
    });

    it('syncs main/ and the branch folder, from each ref, whichever worktree runs it', () => {
      // ARRANGE
      const { main, home } = fixture({ ...BASE_FILES, [CONFIG_PATH]: configText(['README.md']) });
      git(main, 'checkout', '-q', '-b', 'feat/x');
      commit(main, { 'README.md': 'branch readme' }, SOMETIME_RECENT);
      const contextRoot = path.join(main, 'docs', 'agents', 'skill-home', 'claude-project-context');
      // ACT
      const result = run(main, home, '--apply');
      // ASSERT
      expect(readFileSync(path.join(contextRoot, 'main', 'README.md'), 'utf8')).toBe(BASE_FILES['README.md']);
      expect(readFileSync(path.join(contextRoot, 'feat-x', 'README.md'), 'utf8')).toBe('branch readme');
      expect(result.out).toContain(`upload folder: ${path.join(contextRoot, 'feat-x')}`);
    });

    it('starts the next proposals from the stamp', () => {
      // ARRANGE
      const { main, home } = fixture({ ...BASE_FILES, 'docs/b.md': 'b', [CONFIG_PATH]: configText(['README.md']) });
      sessionEdit({ home, main }, 'one', [path.join(main, 'docs/b.md')]);
      const proposal = 'propose adding: docs/b.md';
      const before = run(main, home);
      // ACT
      run(main, home, '--apply');
      const after = run(main, home);
      // ASSERT
      expect(before.out).toContain(proposal);
      expect(after.out).not.toContain(proposal);
    });
  });
});

describe('failure cases', () => {
  it('stops without syncing when no config is committed, showing the starter list and what to do', () => {
    // ARRANGE
    const { main, home } = fixture(BASE_FILES);
    const expected = ['  - README.md', 'commit'];
    const folder = path.join(main, 'docs', 'agents', 'skill-home', 'claude-project-context');
    // ACT
    const result = run(main, home, '--apply');
    // ASSERT
    expect(result.status).toBe(1);
    for (const line of expected) expect(result.out).toContain(line);
    expect(existsSync(folder)).toBe(false);
  });

  it('fails naming both sources when two files get one upload name', () => {
    // ARRANGE
    const { main, home } = fixture({
      'docs/x/domain.md': '1',
      'docs/y/domain.md': '2',
      [CONFIG_PATH]: configText(['docs/x/domain.md', 'docs/y/domain.md']),
    });
    const expected = ['docs/x/domain.md', 'docs/y/domain.md'];
    // ACT
    const result = run(main, home, '--apply');
    // ASSERT
    expect(result.status).toBe(1);
    for (const source of expected) expect(result.out).toContain(source);
  });

  it('fails when a files entry matches no file at the ref', () => {
    // ARRANGE
    const { main, home } = fixture({ ...BASE_FILES, [CONFIG_PATH]: configText(['README.md', 'GLOSARY.md']) });
    const stale = 'GLOSARY.md';
    // ACT
    const result = run(main, home);
    // ASSERT
    expect(result.status).toBe(1);
    expect(result.out).toContain(stale);
  });

  it('refuses to overwrite an existing config in setup', () => {
    // ARRANGE
    const { main, home } = fixture({ ...BASE_FILES, [CONFIG_PATH]: configText(['README.md']) });
    const before = readFileSync(path.join(main, CONFIG_PATH), 'utf8');
    // ACT
    const result = run(main, home, '--setup', '--write', 'AGENTS.md');
    // ASSERT
    expect(result.status).toBe(1);
    expect(readFileSync(path.join(main, CONFIG_PATH), 'utf8')).toBe(before);
  });
});

describe('edge cases', () => {
  it('syncs main/ only on a detached HEAD, with a notice', () => {
    // ARRANGE
    const { main, home } = fixture({ ...BASE_FILES, [CONFIG_PATH]: configText(['README.md']) });
    git(main, 'checkout', '-q', '--detach');
    const notice = 'detached HEAD';
    const contextRoot = path.join(main, 'docs', 'agents', 'skill-home', 'claude-project-context');
    // ACT
    const result = run(main, home, '--apply');
    // ASSERT
    expect(result.status).toBe(0);
    expect(result.out).toContain(notice);
    expect(existsSync(path.join(contextRoot, 'main', 'README.md'))).toBe(true);
  });

  it('reports a folder whose branch is gone as orphaned and leaves it on disk', () => {
    // ARRANGE
    const { main, home } = fixture({ ...BASE_FILES, [CONFIG_PATH]: configText(['README.md']) });
    const orphan = path.join(main, 'docs', 'agents', 'skill-home', 'claude-project-context', 'gone-branch');
    write(orphan, { 'README.md': 'old' });
    const expected = 'orphaned: docs/agents/skill-home/claude-project-context/gone-branch/';
    // ACT
    const result = run(main, home, '--apply');
    // ASSERT
    expect(result.out).toContain(expected);
    expect(existsSync(path.join(orphan, 'README.md'))).toBe(true);
  });

  it('never proposes skills from .agents/skills or .claude/skills', () => {
    // ARRANGE
    const { main, home } = fixture({ ...BASE_FILES, [CONFIG_PATH]: configText(['README.md']) });
    commit(
      main,
      { '.agents/skills/v/SKILL.md': SKILL, '.claude/skills/l/SKILL.md': SKILL, '.agents/skills/v/run.ts': 'x' },
      SOMETIME_RECENT,
    );
    const unexpected = ['.agents/skills', '.claude/skills'];
    // ACT
    const result = run(main, home);
    // ASSERT
    for (const file of unexpected) expect(result.out).not.toContain(file);
  });

  it('runs with no Claude Code logs at all', () => {
    // ARRANGE
    const { main, home } = fixture({ ...BASE_FILES, [CONFIG_PATH]: configText(['README.md']) });
    const expected = 'added: README.md';
    // ACT
    const result = run(main, home);
    // ASSERT
    expect(result.status).toBe(0);
    expect(result.out).toContain(expected);
  });
});
