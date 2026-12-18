import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sourceTreeRoot } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ACTION_PINS } from './action-pins.pure.ts';

const ROOT = sourceTreeRoot();

const readRoot = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

interface Step {
  name?: string;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
}

interface Job {
  'runs-on'?: string;
  needs?: string | string[];
  permissions?: Record<string, string>;
  steps: Step[];
}

interface Workflow {
  on?: unknown;
  permissions?: unknown;
  concurrency?: unknown;
  jobs: Record<string, Job>;
}

const releaseText = readRoot('.github/workflows/release.yml');

const workflow = parse(releaseText) as Workflow;

const needsOf = (job: Job): string[] => [job.needs ?? []].flat();

const stepNamed = (job: Job, name: string): Step => job.steps.find((step) => step.name === name)!;

const stepRunning = (job: Job, fragment: string): Step => job.steps.find((step) => step.run?.includes(fragment))!;

const stepUsing = (job: Job, action: string): Step => job.steps.find((step) => step.uses?.startsWith(`${action}@`))!;

const runsOf = (job: Job): string => job.steps.flatMap((step) => step.run ?? []).join('\n');

const sourceVersion = (): string =>
  /HANCRAFTED_VERSION = '([^']+)'/.exec(readRoot('packages/cli/src/lib/version.pure.ts'))![1];

const TAG_CHECK = 'Check the tag names this version';

const TAG_FROM_REF = '${{ github.ref_name }}';

function checkTag(tag: string): number | null {
  const step = stepNamed(workflow.jobs.verify, TAG_CHECK);
  return spawnSync('bash', ['-e', '-c', step.run!], { cwd: ROOT, env: { PATH: process.env.PATH ?? '', TAG: tag } })
    .status;
}

const ASSETS = [
  'dist/hancrafted-darwin-arm64',
  'dist/hancrafted-darwin-arm64.sha256',
  'dist/hancrafted-linux-x64',
  'dist/hancrafted-linux-x64.sha256',
  'scripts/install.sh',
];

const ATTESTED = [ASSETS[0], ASSETS[2], ASSETS[4]];

describe('success cases', () => {
  describe('the trigger', () => {
    it('runs on a pushed tag that starts with v and nothing else', () => {
      // ARRANGE
      const expectedTrigger = { push: { tags: ['v*'] } };
      // ACT
      const trigger = workflow.on;
      // ASSERT
      expect(trigger).toEqual(expectedTrigger);
    });

    it('grants no permission at the top and never cancels a release run', () => {
      // ARRANGE
      const expectedConcurrency = { group: 'release-${{ github.ref }}', 'cancel-in-progress': false };
      // ACT
      const { permissions, concurrency } = workflow;
      // ASSERT
      expect(permissions).toEqual({});
      expect(concurrency).toEqual(expectedConcurrency);
    });
  });

  describe('the jobs', () => {
    it('gives every job its own permissions and only publish write access', () => {
      // ARRANGE
      const expected = {
        verify: { contents: 'read' },
        'build-linux': { contents: 'read' },
        'build-darwin': { contents: 'read' },
        publish: { contents: 'write', 'id-token': 'write', attestations: 'write' },
      };
      // ACT
      const actual = Object.fromEntries(Object.entries(workflow.jobs).map(([id, job]) => [id, job.permissions]));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('builds only after verify and publishes only after both builds', () => {
      // ARRANGE
      const expected = {
        verify: [],
        'build-linux': ['verify'],
        'build-darwin': ['verify'],
        publish: ['build-linux', 'build-darwin'],
      };
      // ACT
      const needs = Object.fromEntries(Object.entries(workflow.jobs).map(([id, job]) => [id, needsOf(job)]));
      // ASSERT
      expect(needs).toEqual(expected);
    });

    it('runs the gate in verify and builds darwin on a macOS runner', () => {
      // ARRANGE
      const { verify, 'build-darwin': darwin } = workflow.jobs;
      const macRunner = 'macos-latest';
      // ACT
      const gate = stepRunning(verify, 'npm run gate');
      // ASSERT
      expect(gate).toBeDefined();
      expect(darwin['runs-on']).toBe(macRunner);
    });
  });

  describe('the tag check', () => {
    it('passes when the tag is v and the version in version.pure.ts', () => {
      // ARRANGE
      const tag = `v${sourceVersion()}`;
      const expectedCode = 0;
      // ACT
      const code = checkTag(tag);
      // ASSERT
      expect(code).toBe(expectedCode);
    });

    it('takes the tag from the environment and never interpolates an expression into run', () => {
      // ARRANGE
      const step = stepNamed(workflow.jobs.verify, TAG_CHECK);
      // ACT
      const run = step.run!;
      // ASSERT
      expect(step.env).toEqual({ TAG: TAG_FROM_REF });
      expect(run).not.toContain('${{');
    });
  });

  describe('the builds', () => {
    it('builds the linux asset, checks it is an x86-64 ELF file, runs it and writes its sum', () => {
      // ARRANGE
      const job = workflow.jobs['build-linux'];
      // ACT
      const runs = runsOf(job);
      // ASSERT
      expect(runs).toContain('npm run gen:embedded');
      expect(runs).toContain('npm run build:bin:linux-x64');
      expect(runs).toContain('npm run check:linux-asset');
      expect(runs).toContain('dist/hancrafted-linux-x64 --version');
      expect(runs).toContain('shasum -a 256 hancrafted-linux-x64 > hancrafted-linux-x64.sha256');
    });

    it('builds the darwin asset natively, runs it and writes its sum', () => {
      // ARRANGE
      const job = workflow.jobs['build-darwin'];
      // ACT
      const runs = runsOf(job);
      // ASSERT
      expect(runs).toContain('uname -s');
      expect(runs).toContain('uname -m');
      expect(runs).toContain('npm run build:bin');
      expect(runs).toContain('dist/hancrafted-darwin-arm64 --version');
      expect(runs).toContain('shasum -a 256 hancrafted-darwin-arm64 > hancrafted-darwin-arm64.sha256');
    });

    it.each(['build-linux', 'build-darwin'])(
      '%s compares the smoke run version with the version without the v',
      (id) => {
        // ARRANGE
        const job = workflow.jobs[id];
        // ACT
        const smoke = stepRunning(job, '--version');
        // ASSERT
        expect(smoke.env?.TAG).toBe(TAG_FROM_REF);
        expect(smoke.run).toContain('${TAG#v}');
        expect(smoke.run).not.toContain('${{');
      },
    );

    it.each(['build-linux', 'build-darwin'])('%s uploads the binary and its sum', (id) => {
      // ARRANGE
      const job = workflow.jobs[id];
      // ACT
      const upload = stepUsing(job, 'actions/upload-artifact');
      // ASSERT
      expect(String(upload.with?.path)).toContain('.sha256');
      expect(upload.with?.['if-no-files-found']).toBe('error');
    });
  });

  describe('publish', () => {
    it('verifies each downloaded sum before it attests or releases', () => {
      // ARRANGE
      const job = workflow.jobs.publish;
      // ACT
      const check = job.steps.findIndex((step) => step.run?.includes('shasum -a 256 -c'));
      const attest = job.steps.findIndex((step) => step.uses?.startsWith('actions/attest-build-provenance@'));
      const release = job.steps.findIndex((step) => step.run?.includes('gh release create'));
      // ASSERT
      expect(check).toBeGreaterThanOrEqual(0);
      expect(check).toBeLessThan(attest);
      expect(attest).toBeLessThan(release);
    });

    it('attests both binaries and install.sh', () => {
      // ARRANGE
      const job = workflow.jobs.publish;
      // ACT
      const attest = stepUsing(job, 'actions/attest-build-provenance');
      // ASSERT
      const subjects = String(attest.with?.['subject-path'])
        .split('\n')
        .filter((line) => line !== '');
      expect(subjects).toEqual(ATTESTED);
    });

    it('creates a draft release for the tag with the five assets through gh and the workflow token', () => {
      // ARRANGE
      const job = workflow.jobs.publish;
      const expectedEnv = { GH_TOKEN: '${{ github.token }}', TAG: TAG_FROM_REF };
      // ACT
      const step = stepRunning(job, 'gh release create');
      // ASSERT
      expect(step.run).toContain('gh release create "$TAG" --draft --verify-tag');
      expect(step.run).toContain('--repo "$GITHUB_REPOSITORY"');
      for (const asset of ASSETS) expect(step.run).toContain(asset);
      expect(step.env).toEqual(expectedEnv);
      expect(step.run).not.toContain('${{');
    });

    it('checks out without keeping credentials', () => {
      // ARRANGE
      const job = workflow.jobs.publish;
      // ACT
      const checkout = stepUsing(job, 'actions/checkout');
      // ASSERT
      expect(checkout.with?.['persist-credentials']).toBe(false);
    });
  });

  describe('the action pins', () => {
    it('pins attest-build-provenance in the action table', () => {
      // ARRANGE
      const expected = {
        repository: 'actions/attest-build-provenance',
        commit: '4d101475d8b20a2381f78447822ac1eab6504dd8',
        version: 'v4.2.2',
      };
      // ACT
      const pin = (ACTION_PINS as Record<string, unknown>).attestBuildProvenance;
      // ASSERT
      expect(pin).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('the tag check', () => {
    it.each([
      ['a tag for another version', 'v9.9.9'],
      ['the version without the v', sourceVersion()],
      ['a tag with a suffix', `v${sourceVersion()}-rc.1`],
      ['a tag with a longer patch', `v${sourceVersion()}0`],
      ['an empty tag', ''],
    ])('fails for %s', (_name, tag) => {
      // ARRANGE
      const expectedCode = 1;
      // ACT
      const code = checkTag(tag);
      // ASSERT
      expect(code).toBe(expectedCode);
    });
  });

  describe('the permissions', () => {
    it('gives no build or verify job the right to write', () => {
      // ARRANGE
      const readOnly = ['verify', 'build-linux', 'build-darwin'];
      // ACT
      const writers = readOnly.filter((id) =>
        Object.values(workflow.jobs[id].permissions ?? {}).some((level) => level === 'write'),
      );
      // ASSERT
      expect(writers).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('the release step', () => {
    it('is the only place that writes a release and uses no third-party release action', () => {
      // ARRANGE
      const creates = releaseText.split('gh release create').length - 1;
      // ACT
      const thirdParty = ['softprops', 'action-gh-release', 'ncipollo'].filter((name) => releaseText.includes(name));
      // ASSERT
      expect(creates).toBe(1);
      expect(thirdParty).toEqual([]);
    });

    it('keeps the draft and verify-tag flags', () => {
      // ARRANGE
      const flags = ['--draft', '--verify-tag'];
      // ACT
      const missing = flags.filter((flag) => !releaseText.includes(flag));
      // ASSERT
      expect(missing).toEqual([]);
    });
  });
});
