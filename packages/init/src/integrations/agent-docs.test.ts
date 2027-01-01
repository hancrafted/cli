import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { planPacks } from '@hancrafted/adr/contract';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Facts } from '../detect/facts.types.ts';
import type { Answers } from '../plan/plan.types.ts';
import { GREENFIELD, recordingPorts, runHarness, SILENT } from '../testing.ts';

const assets = treeAssets(sourceTreeRoot());

const ENTRY = join(sourceTreeRoot(), 'packages', 'cli', 'src', 'main.ts');

const TRIAGE = ['needs-triage', 'needs-info', 'ready-for-agent', 'ready-for-human', 'wontfix'];

const WAYFINDER = [
  'wayfinder:map',
  'wayfinder:research',
  'wayfinder:prototype',
  'wayfinder:grilling',
  'wayfinder:task',
];

interface FakeGh {
  existing: string[] | undefined;
  failing?: string;
  created: string[];
}

let gh: FakeGh;

function respondAsGh(request: ProcessRequest): ProcessResult | undefined {
  if (request.command !== 'gh') return undefined;
  if (request.args[1] === 'list')
    return gh.existing === undefined ? { ...SILENT, code: 1 } : { ...SILENT, stdout: gh.existing.join('\n') };
  const name = request.args[2] ?? '';
  if (name === gh.failing) return { ...SILENT, code: 1 };
  gh.created.push(name);
  return undefined;
}

const DOCS: Answers = { integrations: ['archgate', 'markdown-harness', 'agent-docs'] };

let cwd: AbsolutePath;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-agent-docs-')) as AbsolutePath;
  gh = { existing: [], created: [] };
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const ports = () => recordingPorts(nodePorts(assets), [], respondAsGh);

const runIn = (target: AbsolutePath, answers: Answers, facts?: Facts) =>
  runHarness(ports(), answers, { cwd: target, facts });

const read = (relative: string, root: string = cwd): string => readFileSync(join(root, relative), 'utf8');

const write = (relative: string, contents: string): void => {
  mkdirSync(join(cwd, dirname(relative)), { recursive: true });
  writeFileSync(join(cwd, relative), contents);
};

const agentDocs = (root: string = cwd): string[] => readdirSync(join(root, 'docs/agents')).sort();

function checkDocs(): number {
  const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
  for (const command of pkg.scripts['check:docs'].split('&&')) {
    const [, ...args] = command.trim().split(/\s+/);
    const result = spawnSync(process.execPath, [ENTRY, ...args], { cwd, encoding: 'utf8' });
    if (result.status !== 0) return result.status ?? 1;
  }
  return 0;
}

describe('success cases', () => {
  describe('agent docs', () => {
    it('writes the docs/agents templates and they pass check:docs', async () => {
      // ARRANGE
      const answers = DOCS;
      // ACT
      await runIn(cwd, answers);
      // ASSERT
      expect(agentDocs()).toEqual(['domain.md', 'grilling-voice.md', 'issue-tracker.md', 'triage-labels.md']);
      expect(checkDocs()).toBe(0);
    });

    it('tells domain-modeling where decision records go and keeps the glossary type in AGENTS.md', async () => {
      // ARRANGE
      const answers = DOCS;
      // ACT
      await runIn(cwd, answers);
      // ASSERT
      const agents = read('AGENTS.md');
      expect(agents).toContain('<!-- harness:begin -->');
      expect(agents).toContain('`/domain-modeling`');
      expect(agents).toContain('`docs/decision-records/`');
      expect(agents).toContain('`type: decision-record`');
      expect(agents).toContain('`type: glossary`');
      for (const rule of ['`/commit`', '`/tdd`', '`npm run verify`', '`/drive`']) expect(agents).toContain(rule);
    });

    it('puts the decision-records override in docs/agents/domain.md', async () => {
      // ARRANGE
      const answers = DOCS;
      // ACT
      await runIn(cwd, answers);
      // ASSERT
      const domain = read('docs/agents/domain.md');
      expect(domain).toContain('`docs/decision-records/`');
      expect(domain).toContain('type: decision-record');
      expect(domain).toContain('type: glossary');
    });

    it('lists every installed harness ADR in CODING_STANDARDS.md', async () => {
      // ARRANGE
      const answers: Answers = { ...DOCS, archgate: { packs: ['hmod'] } };
      // ACT
      await runIn(cwd, answers);
      // ASSERT
      const standards = read('CODING_STANDARDS.md');
      const installed = planPacks(assets, ['hmod']).adrs;
      expect(installed.some((adr) => adr.id.startsWith('HMOD-'))).toBe(true);
      for (const adr of installed) {
        expect(standards).toContain(`.archgate/adrs/${adr.doc}`);
        expect(existsSync(join(cwd, '.archgate/adrs', adr.doc))).toBe(true);
      }
    });

    it('tells a reader how ADR packs are chosen and kept, naming the installed and the optional packs', async () => {
      // ARRANGE
      const answers: Answers = { ...DOCS, archgate: { packs: [] } };
      // ACT
      await runIn(cwd, answers);
      // ASSERT
      const standards = read('CODING_STANDARDS.md');
      for (const needle of [
        '## ADR packs',
        'adrPacks',
        'harness.config.json',
        'hancrafted adr sync --pack hmod',
        'hancrafted adr packs list',
      ]) {
        expect(standards).toContain(needle);
      }
      expect(standards).toContain('Installed: core.');
      expect(standards).toContain('installs the core pack only');
      expect(standards).toContain('`hmod`');
      expect(read('AGENTS.md')).toContain('ADR packs');
    });

    it('lists a chosen optional pack as installed', async () => {
      // ARRANGE
      const answers: Answers = { ...DOCS, archgate: { packs: ['hmod'] } };
      // ACT
      await runIn(cwd, answers);
      // ASSERT
      expect(read('CODING_STANDARDS.md')).toContain('Installed: core, hmod.');
    });

    it('creates only the triage and wayfinder labels the tracker lacks', async () => {
      // ARRANGE
      gh.existing = ['wontfix', 'wayfinder:map', 'bug'];
      // ACT
      const { notices } = await runIn(cwd, DOCS);
      // ASSERT
      const expected = [...TRIAGE, ...WAYFINDER].filter((name) => name !== 'wontfix' && name !== 'wayfinder:map');
      expect(gh.created.sort()).toEqual(expected.sort());
      expect(notices).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('agent docs', () => {
    it('prints the gh label commands in the summary when gh cannot reach the tracker', async () => {
      // ARRANGE
      gh.existing = undefined;
      // ACT
      const { notices } = await runIn(cwd, DOCS);
      // ASSERT
      expect(gh.created).toEqual([]);
      const printed = notices.join('\n');
      for (const name of [...TRIAGE, ...WAYFINDER]) expect(printed).toContain(`gh label create "${name}"`);
    });

    it('prints the command of a label whose create fails and keeps the others', async () => {
      // ARRANGE
      gh.failing = 'wontfix';
      // ACT
      const { notices } = await runIn(cwd, DOCS);
      // ASSERT
      expect(gh.created).toHaveLength(TRIAGE.length + WAYFINDER.length - 1);
      expect(notices.join('\n')).toContain('gh label create "wontfix"');
      expect(notices.join('\n')).not.toContain('gh label create "needs-triage"');
    });
  });
});

describe('edge cases', () => {
  describe('agent docs', () => {
    it('replaces only the managed block of an existing AGENTS.md on a re-run', async () => {
      // ARRANGE
      write('AGENTS.md', '# My project\n\nOwn rule above.\n');
      await runIn(cwd, DOCS);
      const first = read('AGENTS.md');
      write('AGENTS.md', `${first}\nOwn rule below.\n`);
      // ACT
      await runIn(cwd, DOCS);
      // ASSERT
      const second = read('AGENTS.md');
      expect(second.startsWith('# My project\n\nOwn rule above.\n')).toBe(true);
      expect(second.endsWith('\nOwn rule below.\n')).toBe(true);
      expect(second.match(/harness:begin/g)).toHaveLength(1);
      expect(second).toBe(`${first}\nOwn rule below.\n`);
    });

    it('writes the same docs/agents files into two different projects', async () => {
      // ARRANGE
      const other = mkdtempSync(join(tmpdir(), 'harness-agent-docs-other-')) as AbsolutePath;
      write('package.json', '{ "name": "first-project" }\n');
      writeFileSync(join(other, 'package.json'), '{ "name": "second-project" }\n');
      // ACT
      await runIn(cwd, DOCS);
      await runIn(other, DOCS, { ...GREENFIELD, defaultBranch: 'trunk' });
      // ASSERT
      for (const doc of agentDocs()) {
        expect(read(`docs/agents/${doc}`)).toBe(read(`docs/agents/${doc}`, other));
        expect(read(`docs/agents/${doc}`)).not.toContain('first-project');
      }
      rmSync(other, { recursive: true, force: true });
    });

    it('leaves the grilling format to drive', async () => {
      // ARRANGE
      const answers = DOCS;
      // ACT
      await runIn(cwd, answers);
      // ASSERT
      expect(existsSync(join(cwd, 'docs/agents/grilling-format.md'))).toBe(false);
      expect(read('AGENTS.md')).toContain('`docs/agents/grilling-format.md`');
    });

    it('writes no CODING_STANDARDS.md and no standards pointer without archgate', async () => {
      // ARRANGE
      const answers: Answers = { integrations: ['agent-docs'] };
      // ACT
      await runIn(cwd, answers);
      // ASSERT
      expect(existsSync(join(cwd, 'CODING_STANDARDS.md'))).toBe(false);
      expect(read('AGENTS.md')).not.toContain('CODING_STANDARDS.md');
    });

    it('keeps a CLAUDE.md the project already has and creates one that imports AGENTS.md', async () => {
      // ARRANGE
      const other = mkdtempSync(join(tmpdir(), 'harness-agent-docs-claude-')) as AbsolutePath;
      write('CLAUDE.md', '# Own\n');
      // ACT
      await runIn(cwd, DOCS);
      await runIn(other, DOCS);
      // ASSERT
      expect(read('CLAUDE.md')).toBe('# Own\n');
      expect(read('CLAUDE.md', other)).toBe('@AGENTS.md\n');
      rmSync(other, { recursive: true, force: true });
    });
  });
});
