import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { REPOSITORY } from '../../acceptance/hancrafted.ts';
import { readText } from '../../acceptance/repository.ts';

interface Step {
  readonly name?: string;
  readonly run?: string;
  readonly with?: Readonly<Record<string, unknown>>;
}

interface Job {
  readonly needs?: string | readonly string[];
  readonly steps: readonly Step[];
}

const TEXT = readText(REPOSITORY, '.github/workflows/release.yml');
const WORKFLOW = parse(TEXT) as { readonly on: unknown; readonly jobs: Readonly<Record<string, Job>> };

const stepOf = (job: string, name: string): Step | undefined =>
  WORKFLOW.jobs[job].steps.find((step) => step.name === name);

const uploadOf = (job: string): unknown => stepOf(job, 'Upload the binary and its sum')?.with;

const PUBLISH = `gh release create "$TAG" --draft --verify-tag --title "hancrafted $TAG" --repo "$GITHUB_REPOSITORY" \\
  dist/hancrafted-darwin-arm64 \\
  dist/hancrafted-darwin-arm64.sha256 \\
  dist/hancrafted-linux-x64 \\
  dist/hancrafted-linux-x64.sha256 \\
  dist/hancrafted-windows-x64.exe \\
  dist/hancrafted-windows-x64.exe.sha256 \\
  scripts/install.sh \\
  scripts/install.ps1
`;

describe('success cases', () => {
  it('starts for a version tag, and publishes only after the gate and every build', () => {
    // ARRANGE
    const builds = ['build-linux', 'build-darwin', 'build-windows'];

    // ACT
    const order = Object.entries(WORKFLOW.jobs).map(([name, { needs }]) => [name, needs]);

    // ASSERT
    expect(WORKFLOW.on).toEqual({ push: { tags: ['v*'] } });
    expect(order).toEqual([['verify', undefined], ...builds.map((name) => [name, 'verify']), ['publish', builds]]);
  });

  it('runs the whole gate', () => {
    // ARRANGE
    const expected = { name: 'Run the gate', run: 'npm run gate' };

    // ACT
    const gate = stepOf('verify', 'Run the gate');

    // ASSERT
    expect(gate).toEqual(expected);
  });

  it('publishes a draft with each binary, its sum and both installers', () => {
    // ARRANGE
    const expected = PUBLISH;

    // ACT
    const command = stepOf('publish', 'Create the draft release')?.run;

    // ASSERT
    expect(command).toBe(expected);
  });

  it.each([
    ['build-linux', 'hancrafted-linux-x64', 'hancrafted-linux-x64'],
    ['build-darwin', 'hancrafted-darwin-arm64', 'hancrafted-darwin-arm64'],
    ['build-windows', 'hancrafted-windows-x64', 'hancrafted-windows-x64.exe'],
  ])('uploads the binary and its sum in the job %s', (job, name, file) => {
    // ARRANGE
    const expected = { name, path: `dist/${file}\ndist/${file}.sha256\n`, 'if-no-files-found': 'error' };

    // ACT
    const upload = uploadOf(job);

    // ASSERT
    expect(upload).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('stops for a tag that is not on main', () => {
    // ARRANGE
    const expected = `if ! git merge-base --is-ancestor "$GITHUB_SHA" origin/main; then
  echo "::error::the tagged commit $GITHUB_SHA is not on main. Merge it to main, then tag the merge commit."
  exit 1
fi
`;

    // ACT
    const check = stepOf('verify', 'Check the tagged commit is on main');

    // ASSERT
    expect(check?.run).toBe(expected);
  });

  it('checks that the Linux binary is for Linux on x64', () => {
    // ARRANGE
    const expected = 'npm run gen:embedded\nnpm run build:bin:linux-x64\nnpm run check:linux-asset\n';

    // ACT
    const build = stepOf('build-linux', 'Build the linux-x64 binary');

    // ASSERT
    expect(build?.run).toBe(expected);
  });

  it('checks each downloaded sum before it publishes', () => {
    // ARRANGE
    const files = ['hancrafted-linux-x64', 'hancrafted-darwin-arm64', 'hancrafted-windows-x64.exe'];

    // ACT
    const check = stepOf('publish', 'Check each downloaded sum');

    // ASSERT
    expect(check?.run).toBe(['cd dist', ...files.map((file) => `shasum -a 256 -c ${file}.sha256`), ''].join('\n'));
  });
});

describe('edge cases', () => {
  it('skips no job and no step, and lets none of them fail in silence', () => {
    // ARRANGE
    const ways = ['if', 'continue-on-error'];

    // ACT
    const parts = Object.values(WORKFLOW.jobs).flatMap((job) => [job, ...job.steps]);

    // ASSERT
    expect(parts.flatMap((part) => ways.filter((way) => way in part))).toEqual([]);
  });

  it('names only npm scripts and files that exist', () => {
    // ARRANGE
    const { scripts } = JSON.parse(readText(REPOSITORY, 'package.json')) as { scripts: Record<string, string> };

    // ACT
    const names = [...TEXT.matchAll(/npm run (?:-s )?([\w:-]+)/g)].map(([, name = '']) => name);
    const files = [...TEXT.matchAll(/(?:scripts|tooling|packages)\/[\w./-]+\.\w+/g)].map(([path]) => path);

    // ASSERT
    expect(names.filter((name) => scripts[name] === undefined)).toEqual([]);
    expect(files.filter((path) => !existsSync(join(REPOSITORY, path)))).toEqual([]);
  });
});
