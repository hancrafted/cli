import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { run } from './binary-smoke-tools.ts';
import { installFor, latestScripts, RELEASES, versionScripts } from './install-commands.ts';
import { cleanMachine, describeRun, type Machine, runOn, withoutBin } from './install-smoke-process.ts';
import { projectProblems } from './install-smoke-project.ts';
import { BROKEN_VERSION, withLocalRelease } from './install-smoke-release.ts';

const platform = installFor(process.platform);
const problems: string[] = [];

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { project: { type: 'boolean', default: false }, published: { type: 'string' } },
});

interface Expected {
  line: string;
  version: string;
}

const writtenAt = (path: string): number | undefined => statSync(path, { throwIfNoEntry: false })?.mtimeMs;

async function installs(label: string, machine: Machine, { line, version }: Expected): Promise<void> {
  const before = writtenAt(machine.binary);
  const ran = await runOn(withoutBin(machine), platform.shell(line));
  const answer = await runOn(machine, [machine.binary, '--version']);
  const reported = answer.output.trim() === version && ran.output.includes(`installed hancrafted ${version}`);
  const replaced = writtenAt(machine.binary) !== before;
  if (ran.code !== 0 || !reported || !replaced || !ran.output.includes('is not on your PATH'))
    return void problems.push(describeRun(`${label}: ${line}`, ran), describeRun('--version', answer));
  console.log(`install smoke: ${label}: ${line}`);
}

interface Refusal {
  version: string;
  reason: string;
}

async function refuses(machine: Machine, base: string, { version, reason }: Refusal): Promise<void> {
  const before = readFileSync(machine.binary);
  const ran = await runOn(machine, platform.shell(platform.line(latestScripts(base), version)));
  const untouched = readFileSync(machine.binary).equals(before);
  if (ran.code === 0 || !ran.output.includes(reason) || !untouched)
    return void problems.push(describeRun(`version ${version} was not refused with '${reason}'`, ran));
  console.log(`install smoke: refused ${version}: ${reason}`);
}

async function localRelease(home: string, binary: string): Promise<void> {
  const version = run(binary, ['--version'], home).stdout.trim();
  const release = { asset: platform.asset, bytes: readFileSync(binary), version };
  await withLocalRelease(release, async (base) => {
    const machine = cleanMachine(home, { HANCRAFTED_RELEASE_BASE: base });
    await installs('latest', machine, { line: platform.line(latestScripts(base)), version });
    await installs('pinned, over the first', machine, { line: platform.line(latestScripts(base), version), version });
    if (problems.length > 0) return;
    await refuses(machine, base, { version: BROKEN_VERSION, reason: 'sha256 mismatch' });
    await refuses(machine, base, { version: '1.2', reason: 'is not a semantic version' });
  });
}

async function publishedRelease(home: string, tag: string): Promise<void> {
  const version = tag.replace(/^v/, '');
  const machine = cleanMachine(home, {});
  const pinned = platform.line(versionScripts(RELEASES, version), version);
  await installs('published, pinned', machine, { line: pinned, version });
  if (!version.includes('-'))
    await installs('published, latest', machine, { line: platform.line(latestScripts(RELEASES)), version });
}

async function smoke(home: string): Promise<void> {
  if (options.published === undefined) await localRelease(home, resolve(positionals[0] ?? 'dist/hancrafted'));
  else await publishedRelease(home, options.published);
  if (options.project && problems.length === 0) problems.push(...(await projectProblems(cleanMachine(home, {}))));
}

const home = mkdtempSync(join(tmpdir(), 'install-smoke-'));
try {
  await smoke(home);
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 5 });
}
for (const problem of problems) console.error(`install smoke: ${problem}`);
console.log(problems.length === 0 ? 'install smoke: passed' : `install smoke: ${problems.length} problem(s)`);
process.exitCode = problems.length === 0 ? 0 : 1;
