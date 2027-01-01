import path from 'node:path';

import type { AbsolutePath, Ports } from '@hancrafted/kernel';

import { claimFailures } from './fixture-claims.pure.ts';
import type { CheckRequest, CheckResult, FixtureFiles } from './fixture-claims.types.ts';

const INDEX_FILE = 'fixtures.json';
const SKILL_ARGUMENT = '{skill}/';

const at = (...parts: string[]): AbsolutePath => path.join(...parts) as AbsolutePath;

function readText(ports: Ports, file: AbsolutePath): string {
  const read = ports.fs.read(file);
  if (read.kind !== 'text') throw new Error(`cannot read ${file}: ${read.kind}`);
  return read.text;
}

function filesUnder(ports: Ports, folder: AbsolutePath, prefix: string): [string, string][] {
  return (ports.fs.list(folder) ?? []).flatMap(({ name, kind }): [string, string][] => {
    const relative = prefix === '' ? name : `${prefix}/${name}`;
    if (kind === 'directory') return filesUnder(ports, at(folder, name), relative);
    return [[relative, readText(ports, at(folder, name))]];
  });
}

function fixturesOf(ports: Ports, evalFolder: string): FixtureFiles {
  const folder = at(evalFolder, 'fixtures');
  const fixtures = (ports.fs.list(folder) ?? []).filter(({ kind }) => kind === 'directory');
  return new Map(fixtures.map(({ name }) => [name, new Map(filesUnder(ports, at(folder, name), ''))]));
}

function indexOf(ports: Ports, evalFolder: string): unknown {
  const read = ports.fs.read(at(evalFolder, 'fixtures', INDEX_FILE));
  return read.kind === 'text' ? JSON.parse(read.text) : undefined;
}

function skillFolderOf(evalFolder: string): AbsolutePath | undefined {
  if (path.basename(path.dirname(evalFolder)) !== 'skills') return undefined;
  return at(evalFolder, '..', '..', '..', 'skills', path.basename(evalFolder));
}

const resolveArgument = (skillFolder: AbsolutePath, argument: string): string =>
  argument.startsWith(SKILL_ARGUMENT) ? at(skillFolder, argument.slice(SKILL_ARGUMENT.length)) : argument;

function checkRunner(ports: Ports, evalFolder: string) {
  const skillFolder = skillFolderOf(evalFolder);
  return async ({ fixture, check, args }: CheckRequest): Promise<CheckResult> => {
    if (skillFolder === undefined) return { code: null, stdout: '', error: 'this eval has no skill folder' };
    const script = at(skillFolder, check);
    if (ports.fs.kindOf(script, true) !== 'file') return { code: null, stdout: '', error: `${script} is missing` };
    const result = await ports.proc.run({
      command: 'bash',
      args: [script, ...args.map((argument) => resolveArgument(skillFolder, argument))],
      cwd: at(evalFolder, 'fixtures', fixture),
      environment: ports.machine.baseEnvironment(),
      output: 'capture',
    });
    return { code: result.code, stdout: result.stdout };
  };
}

export async function fixtureFailures(evalFolder: string, ports: Ports): Promise<string[]> {
  const fixtures = fixturesOf(ports, evalFolder);
  const index = indexOf(ports, evalFolder);
  return claimFailures({ index, fixtures }, checkRunner(ports, evalFolder));
}
