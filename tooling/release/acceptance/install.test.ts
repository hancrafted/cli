import { createHash } from 'node:crypto';
import { chmodSync, existsSync, readFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type Outcome, REPOSITORY, temporaryFolder, writeFiles } from '../../suites/acceptance/support/hancrafted.ts';
import { readText, runShell } from '../../suites/acceptance/support/project.ts';

const WORKFLOW = readFileSync(join(REPOSITORY, '.github/workflows/release.yml'), 'utf8');
const INSTALLER = join(REPOSITORY, /[\w./-]+\/install\.sh/.exec(WORKFLOW)?.[0] ?? '');
const MAC = 'hancrafted-darwin-arm64';
const LINUX = 'hancrafted-linux-x64';
const INSTALLED = '.local/bin/hancrafted';
const UNAME = '#!/bin/sh\ncase "$1" in\n  -m) echo "$TEST_MACHINE" ;;\n  *) echo "$TEST_SYSTEM" ;;\nesac\n';

const binaryOf = (version: string): string => `#!/bin/sh\necho ${version}\n`;
const sumOf = (text: string): string => createHash('sha256').update(text).digest('hex');
const published = (folder: string, asset: string, text: string): Record<string, string> => ({
  [`release/${folder}/${asset}`]: text,
  [`release/${folder}/${asset}.sha256`]: `${sumOf(text)}  ${asset}\n`,
});

function machineWith(files: Readonly<Record<string, string>>): string {
  const folder = temporaryFolder();
  writeFiles(folder, { 'commands/uname': UNAME, ...files });
  chmodSync(join(folder, 'commands/uname'), 0o755);
  return folder;
}

function install(folder: string, version = '', platform = 'Darwin arm64'): Outcome {
  const [system = '', machine = ''] = platform.split(' ');
  return runShell(`sh "$TEST_INSTALLER" ${version}`, {
    cwd: folder,
    env: {
      HOME: folder,
      PATH: [join(folder, 'commands'), process.env.PATH ?? ''].join(delimiter),
      HANCRAFTED_RELEASE_BASE: `file://${folder}/release`,
      TEST_INSTALLER: INSTALLER,
      TEST_SYSTEM: system,
      TEST_MACHINE: machine,
    },
  });
}

describe('success cases', () => {
  it.each([
    ['Darwin arm64', 'for the mac'],
    ['Linux x86_64', 'for linux'],
  ])('installs the latest binary for %s in the home folder and runs it', (platform, expected) => {
    // ARRANGE
    const folder = machineWith({
      ...published('latest/download', MAC, binaryOf('for the mac')),
      ...published('latest/download', LINUX, binaryOf('for linux')),
    });

    // ACT
    const outcome = install(folder, '', platform);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain(expected);
    expect(readText(folder, INSTALLED)).toBe(binaryOf(expected));
  });

  it('installs the version that the user names', () => {
    // ARRANGE
    const folder = machineWith({
      ...published('latest/download', MAC, binaryOf('2.0.0')),
      ...published('download/v1.2.3', MAC, binaryOf('1.2.3')),
    });

    // ACT
    const outcome = install(folder, '1.2.3');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(readText(folder, INSTALLED)).toBe(binaryOf('1.2.3'));
  });
});

describe('failure cases', () => {
  it('keeps the installed binary when the download does not match its sum', () => {
    // ARRANGE
    const folder = machineWith({
      ...published('latest/download', MAC, binaryOf('2.0.0')),
      [`release/latest/download/${MAC}`]: binaryOf('replaced'),
      [INSTALLED]: binaryOf('1.0.0'),
    });

    // ACT
    const outcome = install(folder);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('sha256');
    expect(readText(folder, INSTALLED)).toBe(binaryOf('1.0.0'));
  });

  it('installs nothing when the release holds no sum', () => {
    // ARRANGE
    const folder = machineWith({ [`release/latest/download/${MAC}`]: binaryOf('2.0.0') });

    // ACT
    const outcome = install(folder);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(existsSync(join(folder, INSTALLED))).toBe(false);
  });

  it('fails when the installed binary does not run', () => {
    // ARRANGE
    const folder = machineWith(published('latest/download', MAC, '#!/bin/sh\nexit 3\n'));

    // ACT
    const outcome = install(folder);

    // ASSERT
    expect(outcome.status).not.toBe(0);
  });

  it('installs nothing on a machine that has no binary', () => {
    // ARRANGE
    const folder = machineWith(published('latest/download', LINUX, binaryOf('2.0.0')));

    // ACT
    const outcome = install(folder, '', 'SunOS sun4v');

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(existsSync(join(folder, INSTALLED))).toBe(false);
  });
});

describe('edge cases', () => {
  it('does not fall back to the latest release when the named version does not exist', () => {
    // ARRANGE
    const folder = machineWith(published('latest/download', MAC, binaryOf('2.0.0')));

    // ACT
    const outcome = install(folder, '1.2.3');

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(existsSync(join(folder, INSTALLED))).toBe(false);
  });
});
