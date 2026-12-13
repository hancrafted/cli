import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { planPacks } from '@hancrafted/adr/contract';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LabelTracker } from '../apply/labels.impure.ts';
import type { Facts } from '../plan/facts.types.ts';
import type { Answers, Label } from '../plan/plan.types.ts';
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

const TRIAGE = ['needs-triage', 'needs-info', 'ready-for-agent', 'ready-for-human', 'wontfix'];

const WAYFINDER = [
  'wayfinder:map',
  'wayfinder:research',
  'wayfinder:prototype',
  'wayfinder:grilling',
  'wayfinder:task',
];

interface FakeTracker extends LabelTracker {
  created: string[];
  listed: number;
}

function fakeTracker(existing: string[] | undefined): FakeTracker {
  const tracker: FakeTracker = {
    created: [],
    listed: 0,
    listLabels: async () => {
      tracker.listed += 1;
      return existing;
    },
    createLabel: async (_cwd: AbsolutePath, label: Label) => {
      tracker.created.push(label.name);
    },
  };
  return tracker;
}

const DOCS: Answers = { integrations: ['archgate', 'markdown-harness', 'agent-docs'] };

let cwd: AbsolutePath;

let tracker: FakeTracker;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-agent-docs-')) as AbsolutePath;
  tracker = fakeTracker([]);
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

interface RunOptions {
  facts?: Facts;
  tracker?: LabelTracker;
  dryRun?: boolean;
}

const ports = () => {
  const real = nodePorts(assets);
  return { ...real, proc: { ...real.proc, run: async () => ({ code: 0, stdout: '', stderr: '', milliseconds: 0 }) } };
};

const runIn = (target: AbsolutePath, answers: Answers, options: Partial<RunOptions> = {}) =>
  runHarness(ports(), answers, {
    cwd: target,
    facts: options.facts ?? greenfield,
    yes: false,
    version: '0.2.0',
    tracker: 'tracker' in options ? options.tracker : tracker,
    dryRun: options.dryRun,
  });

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

    it('creates only the triage and wayfinder labels the tracker lacks', async () => {
      // ARRANGE
      tracker = fakeTracker(['wontfix', 'wayfinder:map', 'bug']);
      // ACT
      const { notices } = await runIn(cwd, DOCS);
      // ASSERT
      const expected = [...TRIAGE, ...WAYFINDER].filter((name) => name !== 'wontfix' && name !== 'wayfinder:map');
      expect(tracker.created.sort()).toEqual(expected.sort());
      expect(notices).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('agent docs', () => {
    it('prints the gh label commands in the summary when gh cannot reach the tracker', async () => {
      // ARRANGE
      tracker = fakeTracker(undefined);
      // ACT
      const { notices } = await runIn(cwd, DOCS);
      // ASSERT
      expect(tracker.created).toEqual([]);
      const printed = notices.join('\n');
      for (const name of [...TRIAGE, ...WAYFINDER]) expect(printed).toContain(`gh label create "${name}"`);
    });

    it('prints the command of a label whose create fails and keeps the others', async () => {
      // ARRANGE
      tracker = fakeTracker([]);
      const createLabel = tracker.createLabel.bind(tracker);
      tracker.createLabel = async (target, label) => {
        if (label.name === 'wontfix') throw new Error('forbidden');
        await createLabel(target, label);
      };
      // ACT
      const { notices } = await runIn(cwd, DOCS);
      // ASSERT
      expect(tracker.created).toHaveLength(TRIAGE.length + WAYFINDER.length - 1);
      expect(notices.join('\n')).toContain('gh label create "wontfix"');
      expect(notices.join('\n')).not.toContain('gh label create "needs-triage"');
    });

    it('prints the commands when no tracker port is given, so nothing reaches GitHub by default', async () => {
      // ARRANGE
      const opts: Partial<RunOptions> = { tracker: undefined };
      // ACT
      const { notices } = await runIn(cwd, DOCS, opts);
      // ASSERT
      expect(notices.join('\n')).toContain('gh label create "needs-triage"');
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
      await runIn(other, DOCS, { facts: { ...greenfield, defaultBranch: 'trunk' } });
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

    it('asks the tracker nothing in a dry run', async () => {
      // ARRANGE
      const opts: Partial<RunOptions> = { dryRun: true };
      // ACT
      await runIn(cwd, DOCS, opts);
      // ASSERT
      expect(tracker.listed).toBe(0);
      expect(tracker.created).toEqual([]);
    });
  });
});
