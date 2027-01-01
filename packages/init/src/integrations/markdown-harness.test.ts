import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Answers } from '../plan/plan.types.ts';
import { recordingPorts, runHarness } from '../testing.ts';
import { SKILL_MARKDOWN_CONFIG } from './skill-markdown-config.pure.ts';

const assets = treeAssets(sourceTreeRoot());

const ENTRY = join(sourceTreeRoot(), 'packages', 'cli', 'src', 'main.ts');

let cwd: AbsolutePath;

let calls: ProcessRequest[];

const ports = () => recordingPorts(nodePorts(assets), calls);

const run = (answers: Answers) => runHarness(ports(), answers, { cwd });

beforeEach(async () => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-mh-')) as AbsolutePath;
  calls = [];
  await run({ integrations: ['archgate', 'markdown-harness', 'eval'] });
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const write = (relative: string, contents: string): void => {
  mkdirSync(join(cwd, dirname(relative)), { recursive: true });
  writeFileSync(join(cwd, relative), contents);
};

const doc = (frontmatter: Record<string, string>): string => {
  const lines = Object.entries(frontmatter).map(([key, value]) => `${key}: ${value}`);
  return `${lines.length ? `---\n${lines.join('\n')}\n---\n\n` : ''}# Heading\n`;
};

let lastStdout = '';

function checkDocs(): number {
  lastStdout = '';
  const pkg = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  const commands = pkg.scripts['check:docs'].split('&&').map((command) => command.trim().split(/\s+/));
  for (const [bin, ...args] of commands) {
    expect(bin).toBe('hancrafted');
    const result = spawnSync(process.execPath, [ENTRY, ...args], { cwd, encoding: 'utf8' });
    lastStdout += result.stdout;
    if (result.status !== 0) return result.status ?? 1;
  }
  return 0;
}

const SAMPLE_SKILL = join(
  sourceTreeRoot(),
  'packages',
  'evals',
  'evals',
  'harness',
  'testing',
  'skills',
  'sample-skill',
);

const SKILL_CONFIG = 'markdown-harness.config.yaml';

const copySampleSkill = (): void => {
  cpSync(SAMPLE_SKILL, join(cwd, 'skills', 'sample-skill'), { recursive: true });
};

const editSampleSkill = (relative: string, edit: (text: string) => string): void => {
  const path = join(cwd, 'skills', 'sample-skill', relative);
  writeFileSync(path, edit(readFileSync(path, 'utf8')));
};

describe('success cases', () => {
  describe('markdown-harness', () => {
    it('passes a corpus whose governed files carry their frontmatter', () => {
      // ARRANGE
      write('docs/decision-records/0001-tool.md', doc({ type: 'decision-record', title: 'Tool' }));
      write('docs/agents/domain.md', doc({ type: 'agent-doc' }));
      write('GLOSSARY.md', doc({ type: 'glossary' }));
      write('.archgate/adrs/PRJ-001-own.md', doc({ type: 'adr', title: 'Own decision' }));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(0);
    });

    it('passes the sample skill copied into a fresh project, governed by its own config', () => {
      // ARRANGE
      copySampleSkill();
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(0);
    });

    it('passes the example skill that the eval integration seeds', async () => {
      // ARRANGE
      await run({ integrations: ['markdown-harness', 'eval'] });
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(0);
    });

    it('seeds the example skill with a config of its own', async () => {
      // ARRANGE
      await run({ integrations: ['markdown-harness', 'eval'] });
      // ACT
      const seeded = readFileSync(join(cwd, 'skills', 'example', SKILL_CONFIG), 'utf8');
      // ASSERT
      expect(seeded).toBe(SKILL_MARKDOWN_CONFIG);
    });

    it('seeds the example skill with the same config the sample skill ships', () => {
      // ARRANGE
      const shipped = readFileSync(join(SAMPLE_SKILL, SKILL_CONFIG), 'utf8');
      // ACT
      const seeded = SKILL_MARKDOWN_CONFIG;
      // ASSERT
      expect(seeded).toBe(shipped);
    });

    it('installs no markdown dependency, since the check runs in the hancrafted binary', () => {
      // ARRANGE
      const install = calls.find((call) => call.command === 'npm' && call.args[0] === 'install');
      // ACT
      const dep = install?.args.find((arg) => arg.includes('markdown-harness'));
      // ASSERT
      expect(dep).toBeUndefined();
    });
  });
});

describe('failure cases', () => {
  describe('markdown-harness', () => {
    it('fails a decision record without a title', () => {
      // ARRANGE
      write('docs/decision-records/0001-tool.md', doc({ type: 'decision-record' }));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(1);
    });
  });

  describe('markdown-harness', () => {
    it('fails a decision record without type: decision-record', () => {
      // ARRANGE
      write('docs/decision-records/0001-tool.md', doc({ title: 'Tool' }));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(1);
    });

    it('fails a docs/agents file without type: agent-doc', () => {
      // ARRANGE
      write('docs/agents/domain.md', doc({ type: 'agent-guide' }));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(1);
    });

    it('fails a GLOSSARY.md without type: glossary', () => {
      // ARRANGE
      write('GLOSSARY.md', doc({}));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(1);
    });

    it('fails an archgate ADR without type: adr', () => {
      // ARRANGE
      write('.archgate/adrs/PRJ-001-own.md', doc({ title: 'Own decision' }));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(1);
    });
  });
  describe('markdown-harness skills', () => {
    it.each([
      ['a renamed body heading', 'SKILL.md', (text: string) => text.replace('## Overview', '## Summary')],
      ['an unknown frontmatter key', 'SKILL.md', (text: string) => text.replace(/^---\n/, '---\nflavour: mint\n')],
      [
        'a description without Use when',
        'SKILL.md',
        (text: string) => text.replace(/^description:.*$/m, 'description: Sets up repositories.'),
      ],
      ['a name with capitals', 'SKILL.md', (text: string) => text.replace(/^name:.*$/m, 'name: Setup_Skill')],
      [
        'a heading under Overview',
        'SKILL.md',
        (text: string) => text.replace('## Overview\n', '## Overview\n\n### Extra\n'),
      ],
      [
        'frontmatter in a references file',
        'references/note-format.md',
        (text: string) => `---\ntype: reference\n---\n\n${text}`,
      ],
    ])('fails %s', (_label, file, edit) => {
      // ARRANGE
      copySampleSkill();
      editSampleSkill(file, edit);
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(1);
    });

    it('fails when the eval project has lost its skills folder', () => {
      // ARRANGE
      rmSync(join(cwd, 'skills'), { recursive: true });
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(2);
    });

    it('fails a skill folder that holds no SKILL.md its config governs', () => {
      // ARRANGE
      rmSync(join(cwd, 'skills', 'example', 'SKILL.md'));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(1);
    });

    it('fails a skill.md written in lower case, which the config does not govern', () => {
      // ARRANGE
      renameSync(join(cwd, 'skills', 'example', 'SKILL.md'), join(cwd, 'skills', 'example', 'skill.md'));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(1);
    });

    it('fails a second skill that carries the config, whichever folder runs first', () => {
      // ARRANGE
      copySampleSkill();
      write('skills/another/SKILL.md', doc({ name: 'another', description: 'No trigger here.' }));
      write(`skills/another/${SKILL_CONFIG}`, SKILL_MARKDOWN_CONFIG);
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(1);
    });
  });
});

describe('edge cases', () => {
  describe('markdown-harness', () => {
    it('lists a skill without its own config as ungoverned and does not fail it', () => {
      // ARRANGE
      write('skills/other/SKILL.md', doc({ name: 'Other_Skill', description: 'No trigger here.' }));
      copySampleSkill();
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(0);
      expect(JSON.parse(lastStdout.slice(lastStdout.indexOf('{\n  "command": "each"'))).ungoverned).toEqual([
        'skills/other',
      ]);
    });

    it('stops governing a copied skill whose config is removed, so the config is what governs it', () => {
      // ARRANGE
      copySampleSkill();
      rmSync(join(cwd, 'skills', 'sample-skill', SKILL_CONFIG));
      editSampleSkill('SKILL.md', (text) => text.replace('## Overview', '## Summary'));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(0);
    });

    it('names no skills folder in check:docs when eval is not chosen, so a project without skills passes', async () => {
      // ARRANGE
      rmSync(cwd, { recursive: true, force: true });
      cwd = mkdtempSync(join(tmpdir(), 'harness-mh-')) as AbsolutePath;
      await run({ integrations: ['archgate', 'markdown-harness'] });
      // ACT
      const status = checkDocs();
      const script = (
        JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
      ).scripts['check:docs'];
      // ASSERT
      expect(status).toBe(0);
      expect(script).not.toContain('--each');
    });

    it('passes a markdown file without frontmatter at an ungoverned path', () => {
      // ARRANGE
      write('notes/idea.md', doc({}));
      write('docs/guide.md', doc({}));
      write('docs/GLOSSARY.md', doc({}));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(0);
    });

    it('leaves a top-level adrs/ folder of the project ungoverned', () => {
      // ARRANGE
      write('adrs/0001-own.md', doc({}));
      write('docs/adrs/0002-own.md', doc({}));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(0);
    });

    it('checks only the root corpus when archgate is not selected', async () => {
      // ARRANGE
      rmSync(join(cwd, '.archgate'), { recursive: true, force: true });
      await run({ integrations: ['markdown-harness'] });
      write('GLOSSARY.md', doc({ type: 'glossary' }));
      // ACT
      const status = checkDocs();
      // ASSERT
      expect(status).toBe(0);
    });

    it('keeps a root config the project already has', async () => {
      // ARRANGE
      write('markdown-harness.config.yaml', 'frontmatter:\n  rules: []\n');
      // ACT
      await run({ integrations: ['markdown-harness'] });
      // ASSERT
      expect(readFileSync(join(cwd, 'markdown-harness.config.yaml'), 'utf8')).toBe('frontmatter:\n  rules: []\n');
    });
  });
});
