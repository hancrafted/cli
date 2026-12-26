import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { claimFailures } from './fixture-claims.pure.ts';
import type { CheckRequest, CheckResult, FixtureFiles } from './fixture-claims.types.ts';

const run = (args: string[], cwd: string): Promise<CheckResult> =>
  new Promise((resolve) => {
    const child = execFile('bash', args, { cwd }, (_, stdout) => resolve({ code: child.exitCode, stdout }));
  });

const INDEX_FILE = 'fixtures.json';
const SKILL_ARGUMENT = '{skill}/';

function filesUnder(folder: string): Map<string, string> {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  return new Map(
    files.map(({ parentPath, name }) => {
      const file = path.join(parentPath, name);
      return [path.relative(folder, file).replaceAll(path.sep, '/'), readFileSync(file, 'utf8')];
    }),
  );
}

function fixturesOf(evalFolder: string): FixtureFiles {
  const folder = path.join(evalFolder, 'fixtures');
  if (!existsSync(folder)) return new Map();
  const fixtures = readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  return new Map(fixtures.map(({ name }) => [name, filesUnder(path.join(folder, name))]));
}

function indexOf(evalFolder: string): unknown {
  const file = path.join(evalFolder, 'fixtures', INDEX_FILE);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
}

function checkRunner(evalFolder: string) {
  const skillFolder = path.resolve(evalFolder, '../../../skills', path.basename(evalFolder));
  const resolved = (argument: string): string =>
    argument.startsWith(SKILL_ARGUMENT) ? path.join(skillFolder, argument.slice(SKILL_ARGUMENT.length)) : argument;
  return async ({ fixture, check, args }: CheckRequest): Promise<CheckResult> => {
    const script = path.join(skillFolder, check);
    if (!existsSync(script)) return { code: null, stdout: '', error: `${script} is missing` };
    return run([script, ...args.map(resolved)], path.join(evalFolder, 'fixtures', fixture));
  };
}

export const fixtureFailures = (evalFolder: string): Promise<string[]> =>
  claimFailures({ index: indexOf(evalFolder), fixtures: fixturesOf(evalFolder) }, checkRunner(evalFolder));
