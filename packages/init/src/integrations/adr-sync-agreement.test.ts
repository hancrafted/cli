import { observe, planPacks, planSync } from '@hancrafted/adr/contract';
import { sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { Facts } from '../plan/facts.types.ts';
import { runHarness } from './run-harness.impure.ts';

const CWD = '/project' as AbsolutePath;
const ROOT = 'packages/adr/packs';

const markdown = (id: string, title: string, paths: string): string =>
  `---\ntype: adr\nid: ${id}\ntitle: '${title}'\npaths: ${paths}\n---\n\n# ${title}\n`;

const MANIFEST = {
  domains: { 'harness-adr': 'HADR' },
  packs: [{ id: 'core', label: 'Core ADRs', optional: false, adrs: ['HADR-001', 'HADR-002'] }],
  history: ['GEN-001-adr', 'HADR-001-content', 'HADR-002-plain'],
  supportingFiles: ['rules.d.ts'],
};

const tree = treeAssets(sourceTreeRoot());

const ASSETS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(tree.list('packages/init/assets/').map((id) => [id, tree.text(id)])),
  [`${ROOT}/packs.json`]: JSON.stringify(MANIFEST),
  [`${ROOT}/rules.d.ts`]: 'declare const rules: 1;\n',
  [`${ROOT}/adrs/HADR-001-content.md`]: markdown('HADR-001', 'Content', "['.archgate/adrs/*.md']"),
  [`${ROOT}/adrs/HADR-002-plain.md`]: markdown('HADR-002', 'Plain', '[]'),
};

const FACTS: Facts = {
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'none',
  apiDependentTools: [],
  commentString: '#',
  existing: [],
};

async function initThenDrift(seed: MemorySeed = {}): Promise<string[]> {
  const ports = memoryPorts({ assets: ASSETS, directories: [CWD], ...seed });
  const request = { cwd: CWD, facts: FACTS, yes: true, version: '9.9.9' };
  await runHarness(ports, { integrations: ['archgate'], archgate: { packs: [] } }, request);
  const { desired } = planPacks(ports.assets, []);
  const { changes, conflicts } = planSync(desired, observe(ports.fs, CWD, desired));
  return [
    ...changes.map((change) => `${change.kind} ${change.path}`),
    ...conflicts.map(({ path }) => `in the way ${path}`),
  ];
}

describe('success cases', () => {
  describe('init with archgate', () => {
    it('leaves a new project exactly as adr sync would, so the adr sync planner finds nothing left to change', async () => {
      // ARRANGE
      // ACT
      const drift = await initThenDrift();
      // ASSERT
      expect(drift).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('init with archgate', () => {
    it('stops on an .archgate/config.json that is not JSON, as adr sync does', async () => {
      // ARRANGE
      const seed: MemorySeed = { files: { [`${CWD}/.archgate/config.json`]: '{ nope' } };
      const expected = '.archgate/config.json is not valid JSON';
      // ACT
      const outcome = initThenDrift(seed);
      // ASSERT
      await expect(outcome).rejects.toThrow(expected);
    });
  });
});

describe('edge cases', () => {
  describe('init with archgate', () => {
    it('keeps a regular file that sits at a rules link path, as adr sync does', async () => {
      // ARRANGE
      const path = `${CWD}/.claude/rules/hadr-001-content.md`;
      const mine = 'my notes\n';
      const ports = memoryPorts({ assets: ASSETS, directories: [CWD], files: { [path]: mine } });
      const request = { cwd: CWD, facts: FACTS, yes: true, version: '9.9.9' };
      // ACT
      const outcome = runHarness(ports, { integrations: ['archgate'], archgate: { packs: [] } }, request);
      // ASSERT
      await expect(outcome).rejects.toThrow('.claude/rules/hadr-001-content.md');
      expect(ports.fs.read(path as AbsolutePath)).toEqual({ kind: 'text', text: mine });
    });

    it('removes a rules link to an ADR the packs no longer scope, as adr sync does', async () => {
      // ARRANGE
      const seed: MemorySeed = {
        symlinks: { [`${CWD}/.claude/rules/hadr-002-plain.md`]: '../../.archgate/adrs/HADR-002-plain.md' },
      };
      // ACT
      const drift = await initThenDrift(seed);
      // ASSERT
      expect(drift).toEqual([]);
    });

    it('retires a dropped harness ADR and its rules link, as adr sync does', async () => {
      // ARRANGE
      const seed: MemorySeed = {
        files: { [`${CWD}/.archgate/adrs/GEN-001-adr.md`]: 'old\n' },
        symlinks: { [`${CWD}/.claude/rules/gen-001-adr.md`]: '../../.archgate/adrs/GEN-001-adr.md' },
      };
      // ACT
      const drift = await initThenDrift(seed);
      // ASSERT
      expect(drift).toEqual([]);
    });
  });
});
