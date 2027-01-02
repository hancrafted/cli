import { posix } from 'node:path';

import { sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { memoryPorts, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { withWrittenChoices, writtenChoices } from '../config/config-choices.pure.ts';
import { CONFIG, configFrom, writtenIn } from '../config/project-setup.testing.ts';
import { detect } from '../detect/detect.impure.ts';
import { createInitCommand } from '../index.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import { registry } from '../plan/registry.pure.ts';
import { fakeInstalls, SILENT, withFakeHashes } from '../testing.ts';
import { decide } from './decide.pure.ts';
import { digester } from './digest.pure.ts';
import { extract } from './extract.pure.ts';
import { pathOf } from './locator.pure.ts';
import { parseManifest, serializeManifest } from './manifest.pure.ts';
import type { Manifest } from './manifest.types.ts';
import type { Part } from './part.types.ts';
import { partsOf } from './parts.pure.ts';
import { record } from './record.pure.ts';

const CWD = '/project' as AbsolutePath;

const VERSION = '9.9.9';

const tree = treeAssets(sourceTreeRoot());

const ASSETS: Readonly<Record<string, string>> = Object.fromEntries(
  ['packages/adr/packs/', 'packages/init/assets/']
    .flatMap((prefix) => tree.list(prefix))
    .map((id) => [id, tree.text(id)])
    .map(([id, text]) => [
      id,
      id.endsWith('assets/skills-lock.json') ? withFakeHashes(text, memoryPorts().hash) : text,
    ]),
);

type Ports = ReturnType<typeof memoryPorts>;

const io: Io = { out: () => undefined, err: () => undefined, readStdin: async () => '' };

const GH_FAILS = { ...SILENT, code: 1 };

const acceptedBranchName = ({ command, args }: ProcessRequest): ProcessResult | undefined =>
  command === 'git' && args[0] === 'check-ref-format' ? { ...SILENT, stdout: `${args.at(-1)}\n` } : undefined;

async function initProject({ ghFails = false }: { ghFails?: boolean } = {}): Promise<Ports> {
  const ports: Ports = memoryPorts({
    assets: ASSETS,
    directories: [CWD],
    respond: (request) =>
      ghFails && request.command === 'gh'
        ? GH_FAILS
        : (acceptedBranchName(request) ?? fakeInstalls(ports)(request) ?? SILENT),
  });
  const code = await createInitCommand(ports, { version: VERSION, config: configFrom(undefined) }).run(
    ['--yes'],
    io,
    placeAt(CWD),
  );
  if (code !== 'succeeded') throw new Error(`init exited ${code}`);
  return ports;
}

const absolute = (relative: string): AbsolutePath => `${CWD}/${relative}` as AbsolutePath;

function textOf(ports: Ports, relative: string): string | undefined {
  const read = ports.fs.read(absolute(relative));
  return read.kind === 'text' ? read.text : undefined;
}

function linkText(ports: Ports, relative: string, target: string): string | undefined {
  if (ports.fs.kindOf(absolute(relative), false) !== 'symlink') return undefined;
  const linked = ports.fs.realPath(absolute(relative));
  const wanted = ports.fs.realPath(absolute(posix.join(posix.dirname(relative), target)));
  return linked !== undefined && linked === wanted ? target : undefined;
}

function currentOf(ports: Ports, { locator, shipped }: Part): string | undefined {
  if (locator.kind === 'yaml') return undefined;
  if (locator.kind !== 'link') return extract(locator, textOf(ports, pathOf(locator)));
  return 'text' in shipped ? linkText(ports, locator.path, shipped.text) : undefined;
}

async function stubCheck(ports: Ports): Promise<string[]> {
  const config = configFrom(textOf(ports, CONFIG));
  const choices = writtenChoices(config);
  const manifest: Manifest = parseManifest(textOf(ports, '.hancrafted/manifest.json') ?? '', VERSION);
  const facts = await detect(ports, CWD, config);
  const parts = partsOf(
    planHarness(ports, CWD, {
      answers: withWrittenChoices(
        { integrations: [] },
        config,
        registry.map(({ id }) => id),
      ),
      facts,
      version: VERSION,
    }),
    VERSION,
  );
  const digest = digester(ports.hash);
  return parts.flatMap((part) => {
    const base = manifest.parts[part.key];
    const decision = decide(part, {
      current: part.locator.kind === 'yaml' ? choices.get(part.locator.pointer) : currentOf(ports, part),
      base,
      force: 'off',
      digest,
    });
    const recorded = record(part, decision, { base, digest });
    const drift = decision.do === 'none' || decision.do === 'leave' ? [] : [`${decision.do} ${part.key}`];
    const unrecorded = JSON.stringify(recorded) === JSON.stringify(base) ? [] : [`unrecorded ${part.key}`];
    return [...drift, ...unrecorded];
  });
}

const manifestOf = (ports: Ports): Manifest => parseManifest(textOf(ports, '.hancrafted/manifest.json') ?? '', VERSION);

const policyOf = (manifest: Manifest, key: string): string | undefined =>
  Object.entries(manifest.parts).find(([name]) => name === key)?.[1].policy;

describe('success cases', () => {
  describe('init then a stub update --check', () => {
    it('finds nothing to do and nothing to record', async () => {
      // ARRANGE
      const ports = await initProject();
      // ACT
      const lines = await stubCheck(ports);
      // ASSERT
      expect(lines).toEqual([]);
    });
  });

  describe('the manifest', () => {
    it('is written by the binary version and holds digests only, with the comment style of each block', async () => {
      // ARRANGE
      const ports = await initProject();
      const fields = ['digest', 'policy'];
      const blockFields = ['comment', 'digest', 'policy'];
      const skillFields = ['digest', 'policy'];
      // ACT
      const raw = JSON.parse(textOf(ports, '.hancrafted/manifest.json') ?? '{}') as Manifest;
      // ASSERT
      expect(raw.schema).toBe(1);
      expect(raw.writer).toBe(VERSION);
      for (const [key, entry] of Object.entries(raw.parts)) {
        const wanted = key.startsWith('block:') ? blockFields : key.startsWith('skill:') ? skillFields : fields;
        expect(Object.keys(entry).sort()).toEqual(wanted);
      }
      expect(raw.parts['block:.husky/pre-commit#checks' as keyof Manifest['parts']]).toMatchObject({ comment: 'hash' });
    });

    it('records the digest of the tracker labels once gh created them', async () => {
      // ARRANGE
      const ports = await initProject();
      // ACT
      const manifest = manifestOf(ports);
      // ASSERT
      expect(manifest.labels).toMatch(/^sha256:[0-9a-f]{64}$/);
    });

    it('records the tracker labels as not created when gh fails', async () => {
      // ARRANGE
      const ports = await initProject({ ghFails: true });
      // ACT
      const raw = JSON.parse(textOf(ports, '.hancrafted/manifest.json') ?? '{}') as { labels?: unknown };
      // ASSERT
      expect(raw.labels).toEqual({ pending: expect.stringMatching(/^sha256:[0-9a-f]{64}$/) });
    });

    it('records an exact dev dependency spec as a tool part at its saved range and a loose one as an add-only part', async () => {
      // ARRANGE
      const ports = await initProject();
      // ACT
      const manifest = manifestOf(ports);
      // ASSERT
      expect(policyOf(manifest, 'json:package.json#/devDependencies/archgate')).toBe('tool');
      expect(policyOf(manifest, 'json:package.json#/devDependencies/fallow')).toBe('tool');
      expect(policyOf(manifest, 'json:package.json#/devDependencies/husky')).toBe('union');
    });

    it('records the grader kit files as tool parts and the seeded config as a seed', async () => {
      // ARRANGE
      const ports = await initProject();
      // ACT
      const manifest = manifestOf(ports);
      // ASSERT
      expect(policyOf(manifest, 'file:evals/harness/graders/verdict.pure.ts')).toBe('tool');
      expect(policyOf(manifest, 'file:evals/harness/graders/grader.types.ts')).toBe('tool');
      expect(policyOf(manifest, 'file:hancrafted.config.yaml')).toBe('seed');
      expect(policyOf(manifest, 'yaml:hancrafted.config.yaml#/hancraftedVersion')).toBe('tool');
    });

    it('records blocks, scripts, links, union lines and array items', async () => {
      // ARRANGE
      const ports = await initProject();
      // ACT
      const keys = Object.keys(manifestOf(ports).parts);
      // ASSERT
      expect(keys).toContain('block:.husky/pre-commit#checks');
      expect(keys).toContain('json:package.json#/scripts/verify');
      expect(keys.some((key) => key.startsWith('link:.claude/rules/'))).toBe(true);
      expect(keys).toContain('line:.gitignore#node_modules/');
      expect(keys.some((key) => key.startsWith('jsonItem:'))).toBe(true);
    });
  });

  describe('hancrafted.config.yaml', () => {
    it('keeps the three setup choices the update plan needs', async () => {
      // ARRANGE
      const ports = await initProject();
      // ACT
      const { init, verify } = writtenIn(textOf(ports, CONFIG) ?? '');
      // ASSERT
      expect(init?.integrations).toContain('archgate');
      expect(init?.lintRules).toEqual(['complexity', 'max-lines-per-function', 'max-params', 'max-depth', 'max-lines']);
      expect(verify?.gitHooks).toEqual({ 'pre-commit': 'commit', 'pre-push': 'push' });
    });
  });
});

describe('failure cases', () => {
  describe('a stub update --check', () => {
    it('reports a part that left the manifest', async () => {
      // ARRANGE
      const ports = await initProject();
      const manifest = manifestOf(ports);
      const kept = Object.fromEntries(Object.entries(manifest.parts).filter(([key]) => key !== 'file:.oxlintrc.json'));
      ports.fs.write(absolute('.hancrafted/manifest.json'), serializeManifest({ ...manifest, parts: kept }));
      // ACT
      const lines = await stubCheck(ports);
      // ASSERT
      expect(lines).toEqual(['unrecorded file:.oxlintrc.json']);
    });

    it('reads an edited tool file as the user’s, not as an older template', async () => {
      // ARRANGE
      const ports = await initProject();
      ports.fs.write(absolute('.oxlintrc.json'), '{}\n');
      // ACT
      const lines = await stubCheck(ports);
      // ASSERT
      expect(lines).toEqual(['conflict file:.oxlintrc.json']);
    });
  });
});

describe('edge cases', () => {
  describe('the manifest', () => {
    it('is byte for byte the same for two projects made by the same binary', async () => {
      // ARRANGE
      const first = await initProject();
      const second = await initProject();
      // ACT
      const manifests = [first, second].map((ports) => textOf(ports, '.hancrafted/manifest.json'));
      // ASSERT
      expect(manifests[0]).toBeDefined();
      expect(manifests[1]).toBe(manifests[0]);
    });
  });
});
