import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

interface Invocation {
  command: string;
  args: readonly string[];
  cwd: string;
  env?: NodeJS.ProcessEnv;
}

export function invoke({ command, args, cwd, env = process.env }: Invocation) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', env });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

export const run = (command: string, args: readonly string[], cwd: string) => invoke({ command, args, cwd });

interface PlatformShape {
  binaryName: string;
  stubSuffix: string;
  boundsSlots: boolean;
  stubScript: (tool: string, exitVariable: string) => string;
}

const POSIX: PlatformShape = {
  binaryName: 'hancrafted',
  stubSuffix: '',
  boundsSlots: true,
  stubScript: (tool, exitVariable) => `#!/bin/sh\necho "${tool} $*" >> "$STUB_LOG"\nexit "\${${exitVariable}:-0}"\n`,
};

const WINDOWS: PlatformShape = {
  binaryName: 'hancrafted.exe',
  stubSuffix: '.cmd',
  boundsSlots: false,
  stubScript: (tool, exitVariable) =>
    [`@>>"%STUB_LOG%" echo ${tool} %*`, `@if defined ${exitVariable} exit /b %${exitVariable}%`, '@exit /b 0', ''].join(
      '\r\n',
    ),
};

export const platformShape = process.platform === 'win32' ? WINDOWS : POSIX;

export function writeStubTool(folder: string, tool: string, exitVariable = 'STUB_EXIT'): void {
  const path = join(folder, `${tool}${platformShape.stubSuffix}`);
  writeFileSync(path, platformShape.stubScript(tool, exitVariable));
  chmodSync(path, 0o755);
}

export function withToolsOnPath(tools: string, environment: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const name = Object.keys(environment).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH';
  return { ...environment, [name]: `${tools}${delimiter}${environment[name] ?? ''}` };
}

export function withoutVariables(prefix: string, environment: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(environment).filter(([name]) => !name.toUpperCase().startsWith(prefix)));
}

export function inTemporaryFolder<Result>(prefix: string, use: (folder: string) => Result): Result {
  const folder = mkdtempSync(join(tmpdir(), prefix));
  try {
    return use(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
