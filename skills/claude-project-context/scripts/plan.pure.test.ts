import { describe, expect, it } from 'vitest';

import {
  addGitignoreLine,
  CONFIG_PATH,
  CONTRACT_PATH,
  DEFAULT_CANDIDATES,
  diffFolder,
  expandEntries,
  GITIGNORE_LINE,
  parseConfig,
  planCopies,
  proposeCandidates,
  renderConfig,
  renderContract,
  starterList,
} from './plan.pure.ts';

describe('success cases', () => {
  describe('parseConfig', () => {
    it('reads the files and the candidates', () => {
      // ARRANGE
      const text = 'files:\n  - AGENTS.md\n  - docs/*.md\ncandidates:\n  - docs/**/*.md\n';
      const expected = { files: ['AGENTS.md', 'docs/*.md'], candidates: ['docs/**/*.md'] };
      // ACT
      const config = parseConfig(text);
      // ASSERT
      expect(config).toEqual(expected);
    });

    it('defaults a missing key to an empty list', () => {
      // ARRANGE
      const expected = { files: [], candidates: [] };
      // ACT
      const config = parseConfig('');
      // ASSERT
      expect(config).toEqual(expected);
    });
  });

  describe('renderConfig', () => {
    it('writes a config that parses back to the files and the default candidates', () => {
      // ARRANGE
      const files = ['AGENTS.md', 'skills/drive/SKILL.md'];
      const expected = { files, candidates: DEFAULT_CANDIDATES };
      // ACT
      const config = parseConfig(renderConfig(files));
      // ASSERT
      expect(config).toEqual(expected);
    });
  });

  describe('renderContract', () => {
    it('declares the writer version and the contract sections, with no stale_after on the settings file', () => {
      // ARRANGE
      const expected = ['by: claude-project-context@1.2.3', '`config.yml`', 'Format', 'Naming', 'Freshness'];
      // ACT
      const readme = renderContract('1.2.3', '2026-11-30');
      // ASSERT
      for (const text of expected) expect(readme).toContain(text);
      expect(readme).toContain('at: 2026-11-30');
    });
  });

  describe('addGitignoreLine', () => {
    it('appends the synced-folder line once', () => {
      // ARRANGE
      const existing = 'node_modules\n';
      const expected = `node_modules\n${GITIGNORE_LINE}\n`;
      // ACT
      const once = addGitignoreLine(existing);
      const twice = addGitignoreLine(once);
      // ASSERT
      expect(once).toBe(expected);
      expect(twice).toBe(expected);
    });

    it('replaces the line of the old home with the new one', () => {
      // ARRANGE
      const existing = 'node_modules\ndocs/claude-project-context/*/\n';
      const expected = `node_modules\n${GITIGNORE_LINE}\n`;
      // ACT
      const moved = addGitignoreLine(existing);
      // ASSERT
      expect(moved).toBe(expected);
    });

    it('starts the file when there is none', () => {
      // ARRANGE
      const expected = `${GITIGNORE_LINE}\n`;
      // ACT
      const created = addGitignoreLine('');
      // ASSERT
      expect(created).toBe(expected);
    });
  });

  describe('expandEntries', () => {
    it('expands paths and globs in list order, each file once', () => {
      // ARRANGE
      const atRef = ['AGENTS.md', 'docs/a.md', 'docs/b.md'];
      const expected = ['AGENTS.md', 'docs/a.md', 'docs/b.md'];
      // ACT
      const files = expandEntries(['AGENTS.md', 'docs/*.md', 'docs/a.md'], atRef);
      // ASSERT
      expect(files).toEqual(expected);
    });
  });

  describe('planCopies', () => {
    it('keeps the base name of an ordinary file', () => {
      // ARRANGE
      const expected = [{ name: '0001-a.md', source: 'docs/decision-records/0001-a.md' }];
      // ACT
      const copies = planCopies(['docs/decision-records/0001-a.md']);
      // ASSERT
      expect(copies).toEqual(expected);
    });

    it('prefixes a skill file at any depth with its skill name', () => {
      // ARRANGE
      const expected = [
        { name: 'drive-SKILL.md', source: 'skills/drive/SKILL.md' },
        { name: 'drive-worktrees.md', source: 'skills/drive/references/worktrees.md' },
      ];
      // ACT
      const copies = planCopies(['skills/drive/SKILL.md', 'skills/drive/references/worktrees.md']);
      // ASSERT
      expect(copies).toEqual(expected);
    });
  });

  describe('diffFolder', () => {
    it('sorts names into changed, added and removed, leaving identical files out', () => {
      // ARRANGE
      const planned = new Map([
        ['AGENTS.md', 'v2'],
        ['GLOSSARY.md', 'same'],
        ['drive-SKILL.md', 'fresh'],
      ]);
      const current = new Map([
        ['AGENTS.md', 'v1'],
        ['GLOSSARY.md', 'same'],
        ['old-doc.md', 'gone'],
      ]);
      const expected = { changed: ['AGENTS.md'], added: ['drive-SKILL.md'], removed: ['old-doc.md'] };
      // ACT
      const diff = diffFolder(planned, current);
      // ASSERT
      expect(diff).toEqual(expected);
    });
  });

  describe('proposeCandidates', () => {
    const atRef = [
      'AGENTS.md',
      'docs/handoff/new.md',
      'src/app/page.tsx',
      'skills/new-episode/SKILL.md',
      'skills/new-episode/references/style.md',
      'skills/new-episode/scripts/run.ts',
    ];

    it('proposes touched files that match a candidate glob and are not listed, once each, sorted', () => {
      // ARRANGE
      const touched = ['docs/handoff/new.md', 'docs/handoff/new.md', 'AGENTS.md', 'src/app/page.tsx'];
      const expected = ['docs/handoff/new.md'];
      // ACT
      const proposals = proposeCandidates({
        touched,
        listed: ['AGENTS.md'],
        atRef,
        candidates: ['docs/**/*.md', 'AGENTS.md'],
      });
      // ASSERT
      expect(proposals).toEqual(expected);
    });

    it('brings every Markdown file of a skill when any file in its folder was touched', () => {
      // ARRANGE
      const touched = ['skills/new-episode/scripts/run.ts'];
      const expected = ['skills/new-episode/SKILL.md', 'skills/new-episode/references/style.md'];
      // ACT
      const proposals = proposeCandidates({ touched, listed: [], atRef, candidates: [] });
      // ASSERT
      expect(proposals).toEqual(expected);
    });

    it('leaves out the skill files the list already holds', () => {
      // ARRANGE
      const listed = ['skills/new-episode/SKILL.md'];
      const expected = ['skills/new-episode/references/style.md'];
      // ACT
      const proposals = proposeCandidates({ touched: ['skills/new-episode/SKILL.md'], listed, atRef, candidates: [] });
      // ASSERT
      expect(proposals).toEqual(expected);
    });
  });

  describe('starterList', () => {
    it('lists the files that match the default candidates and the skills worked on', () => {
      // ARRANGE
      const atRef = [
        'README.md',
        'docs/agents/domain.md',
        'src/app.ts',
        'skills/drive/SKILL.md',
        'skills/drive/scripts/drive.ts',
        'skills/idle/SKILL.md',
      ];
      const expected = ['README.md', 'docs/agents/domain.md', 'skills/drive/SKILL.md'];
      // ACT
      const starter = starterList(atRef, ['skills/drive/scripts/drive.ts']);
      // ASSERT
      expect(starter).toEqual(expected);
    });

    it('leaves out the config itself', () => {
      // ARRANGE
      const expected = ['README.md'];
      // ACT
      const starter = starterList(['README.md', CONFIG_PATH], []);
      // ASSERT
      expect(starter).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('parseConfig', () => {
    it('names an unknown key, a wrong type and invalid YAML', () => {
      // ARRANGE
      const texts = ['files: [a]\nextra: 1', 'files: a.md', 'candidates: [1]', '- a', 'a: ['];
      const expected = [/extra/, /files/, /candidates/, /mapping/, /YAML/];
      // ACT
      const failures = texts.map((text) => {
        try {
          parseConfig(text);
          return '';
        } catch (error) {
          return String(error);
        }
      });
      // ASSERT
      expected.forEach((pattern, index) => expect(failures[index]).toMatch(pattern));
    });
  });

  describe('expandEntries', () => {
    it('fails when an entry matches no file, so a stale entry is noticed', () => {
      // ARRANGE
      const entry = 'GLOSARY.md';
      // ACT
      const expand = () => expandEntries([entry], ['GLOSSARY.md']);
      // ASSERT
      expect(expand).toThrow(entry);
    });
  });

  describe('planCopies', () => {
    it('names both sources when two files get one upload name', () => {
      // ARRANGE
      const first = 'docs/agents/domain.md';
      const second = 'docs/features/domain.md';
      // ACT
      const plan = () => planCopies([first, second]);
      // ASSERT
      expect(plan).toThrow(first);
      expect(plan).toThrow(second);
    });

    it('fails when a skill file and a plain file get one upload name', () => {
      // ARRANGE
      const skillFile = 'skills/drive/SKILL.md';
      const plainFile = 'docs/drive-SKILL.md';
      // ACT
      const plan = () => planCopies([skillFile, plainFile]);
      // ASSERT
      expect(plan).toThrow(skillFile);
    });
  });
});

describe('edge cases', () => {
  describe('proposeCandidates', () => {
    it('never proposes a file missing at the ref', () => {
      // ARRANGE
      const touched = ['docs/gone.md', 'skills/gone/SKILL.md'];
      // ACT
      const proposals = proposeCandidates({ touched, listed: [], atRef: ['AGENTS.md'], candidates: ['docs/**/*.md'] });
      // ASSERT
      expect(proposals).toEqual([]);
    });

    it('never proposes a skill from .agents/skills or .claude/skills, nor from a nested skills folder', () => {
      // ARRANGE
      const atRef = [
        '.agents/skills/vendored/SKILL.md',
        '.claude/skills/local/SKILL.md',
        'plugins/x/skills/deep/SKILL.md',
      ];
      const touched = [...atRef];
      // ACT
      const proposals = proposeCandidates({ touched, listed: [], atRef, candidates: [] });
      // ASSERT
      expect(proposals).toEqual([]);
    });
  });

  describe('dot directories', () => {
    const atRef = ['.agents/rules/a.md', '.claude/rules/b.md', 'docs/c.md', CONTRACT_PATH, CONFIG_PATH];

    it('never proposes a path under .agents/ or .claude/, even when a candidate glob names it', () => {
      // ARRANGE
      const candidates = ['.agents/**', '.claude/**', 'docs/**/*.md'];
      // ACT
      const proposals = proposeCandidates({ touched: atRef, listed: [], atRef, candidates });
      // ASSERT
      expect(proposals).toEqual(['docs/c.md']);
    });

    it('never lists a path under .agents/ or .claude/ in the starter list, nor the home contract or config', () => {
      // ARRANGE
      const files = [...atRef, '.claude/GLOSSARY.md'];
      // ACT
      const starter = starterList(files, []);
      // ASSERT
      expect(starter).toEqual(['docs/c.md']);
    });
  });

  describe('starterList', () => {
    it('lists only the matching files when no skill was worked on', () => {
      // ARRANGE
      const expected = ['AGENTS.md'];
      // ACT
      const starter = starterList(['AGENTS.md', 'skills/drive/SKILL.md'], []);
      // ASSERT
      expect(starter).toEqual(expected);
    });
  });
});
