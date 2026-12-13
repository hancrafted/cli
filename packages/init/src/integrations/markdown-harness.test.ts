import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Facts } from '../plan/facts.types.ts';
import type { Answers } from '../plan/plan.types.ts';
import { runHarness } from './run-harness.impure.ts';

const greenfield: Facts = {
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  commentString: '#',
  existing: [],
};

const assets = treeAssets(sourceTreeRoot());

const ENTRY = join(sourceTreeRoot(), 'packages', 'cli', 'src', 'main.ts');

let cwd: AbsolutePath;

let calls: ProcessRequest[];

const ports = () => {
  const real = nodePorts(assets);
  const run = async (request: ProcessRequest) => {
    calls.push(request);
    return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
  };
  return { ...real, proc: { ...real.proc, run } };
};

const run = (answers: Answers) =>
  runHarness(ports(), answers, { cwd, facts: greenfield, yes: false, version: '0.2.0' });

beforeEach(async () => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-mh-')) as AbsolutePath;
  calls = [];
  await run({ integrations: ['archgate', 'markdown-harness'] });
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

function checkDocs(): number {
  const pkg = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  const commands = pkg.scripts['check:docs'].split('&&').map((command) => command.trim().split(/\s+/));
  for (const [bin, ...args] of commands) {
    expect(bin).toBe('hancrafted');
    const result = spawnSync(process.execPath, [ENTRY, ...args], { cwd, encoding: 'utf8' });
    if (result.status !== 0) return result.status ?? 1;
  }
  return 0;
}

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
});

describe('edge cases', () => {
  describe('markdown-harness', () => {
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
