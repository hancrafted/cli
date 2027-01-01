import type { AbsolutePath } from '@hancrafted/kernel';

import type { Bootstrap, GitPorts } from './bootstrap.types.ts';
import { digester } from './digest.pure.ts';
import { extract } from './extract.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Recorded } from './manifest.types.ts';
import type { Part, PartKey } from './part.types.ts';
import { written } from './record.pure.ts';

async function git(ports: GitPorts, cwd: AbsolutePath, args: string[]): Promise<string | undefined> {
  const environment = ports.machine.baseEnvironment();
  const result = await ports.proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
  return result.code === 0 ? result.stdout : undefined;
}

function partIn(part: Part, text: string): string | undefined {
  try {
    return extract(part.locator, text);
  } catch {
    return undefined;
  }
}

const CONFIG_FILE = 'harness.config.json';

async function initCommit(ports: GitPorts, cwd: AbsolutePath): Promise<string | undefined> {
  const commits = await git(ports, cwd, ['log', '--reverse', '--format=%H', '--', CONFIG_FILE]);
  return commits?.split('\n').find((line) => line !== '');
}

async function initialTexts(
  parts: readonly Part[],
  path: string,
  { ports, cwd, commit }: { ports: GitPorts; cwd: AbsolutePath; commit: string | undefined },
): Promise<Map<PartKey, string>> {
  const text = commit === undefined ? undefined : await git(ports, cwd, ['show', `${commit}:${path}`]);
  const held = parts.map((part) => [part.key, text === undefined ? undefined : partIn(part, text)] as const);
  return new Map(held.flatMap(([key, found]) => (found === undefined ? [] : [[key, found] as const])));
}

export async function bootstrapManifest(
  parts: readonly Part[],
  writer: string,
  context: { ports: GitPorts; cwd: AbsolutePath },
): Promise<Bootstrap> {
  const digest = digester(context.ports.hash);
  const commit = await initCommit(context.ports, context.cwd);
  const byPath = new Map<string, Part[]>();
  for (const part of parts) {
    const path = pathOf(part.locator);
    byPath.set(path, [...(byPath.get(path) ?? []), part]);
  }
  const recorded: [PartKey, Recorded][] = [];
  const unknown: Part[] = [];
  for (const [path, group] of byPath) {
    const texts = await initialTexts(group, path, { ...context, commit });
    for (const part of group) {
      const text = texts.get(part.key);
      if (text !== undefined) recorded.push([part.key, written(part.locator, part.policy, digest(text))]);
      else if (part.policy !== 'union') unknown.push(part);
    }
  }
  return { manifest: { schema: 1, writer, parts: Object.fromEntries(recorded) }, unknown };
}
