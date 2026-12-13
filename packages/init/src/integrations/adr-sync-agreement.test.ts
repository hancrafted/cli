import { createAdrCommand } from '@hancrafted/adr';
import { sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, ExitCode, Io } from '@hancrafted/kernel';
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
  retired: ['GEN-001-adr'],
  projectOwned: [],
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

async function initThenCheck(seed: MemorySeed = {}): Promise<{ code: ExitCode; err: string }> {
  const ports = memoryPorts({ assets: ASSETS, directories: [CWD], ...seed });
  const request = { cwd: CWD, facts: FACTS, yes: true, version: '9.9.9' };
  await runHarness(ports, { integrations: ['archgate'], archgate: { packs: [] } }, request);
  let err = '';
  const io: Io = { out: () => undefined, err: (text) => void (err += text), readStdin: async () => '' };
  const code = await createAdrCommand(ports).run(['sync', '--check'], io, CWD);
  return { code, err };
}

describe('success cases', () => {
  describe('init with archgate', () => {
    it('leaves a new project exactly as adr sync would, so adr sync --check passes', async () => {
      // ARRANGE
      // ACT
      const { code, err } = await initThenCheck();
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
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
      const outcome = initThenCheck(seed);
      // ASSERT
      await expect(outcome).rejects.toThrow(expected);
    });
  });
});

describe('edge cases', () => {
  describe('init with archgate', () => {
    it('removes a rules link to an ADR the packs no longer scope, as adr sync does', async () => {
      // ARRANGE
      const seed: MemorySeed = {
        symlinks: { [`${CWD}/.claude/rules/hadr-002-plain.md`]: '../../.archgate/adrs/HADR-002-plain.md' },
      };
      // ACT
      const { code, err } = await initThenCheck(seed);
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
    });

    it('retires a dropped harness ADR and its rules link, as adr sync does', async () => {
      // ARRANGE
      const seed: MemorySeed = {
        files: { [`${CWD}/.archgate/adrs/GEN-001-adr.md`]: 'old\n' },
        symlinks: { [`${CWD}/.claude/rules/gen-001-adr.md`]: '../../.archgate/adrs/GEN-001-adr.md' },
      };
      // ACT
      const { code, err } = await initThenCheck(seed);
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
    });
  });
});
