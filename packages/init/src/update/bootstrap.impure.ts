import type { AbsolutePath } from '@hancrafted/kernel';
import type { Bootstrap, GitPorts } from './bootstrap.types.ts';
import { digester } from './digest.pure.ts';
import { extract } from './extract.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Recorded } from './manifest.types.ts';
import type { Part, PartKey } from './part.types.ts';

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

function claim(parts: readonly Part[], text: string, found: Map<PartKey, string>): void {
  for (const part of parts) {
    const held = found.has(part.key) ? undefined : partIn(part, text);
    if (held !== undefined) found.set(part.key, held);
  }
}

async function oldestTexts(
  parts: readonly Part[],
  path: string,
  { ports, cwd }: { ports: GitPorts; cwd: AbsolutePath },
): Promise<Map<PartKey, string>> {
  const found = new Map<PartKey, string>();
  const commits = (await git(ports, cwd, ['log', '--reverse', '--format=%H', '--', path])) ?? '';
  for (const commit of commits.split('\n').filter((line) => line !== '')) {
    if (found.size === parts.length) break;
    const text = await git(ports, cwd, ['show', `${commit}:${path}`]);
    if (text !== undefined) claim(parts, text, found);
  }
  return found;
}

export async function bootstrapManifest(
  parts: readonly Part[],
  writer: string,
  context: { ports: GitPorts; cwd: AbsolutePath },
): Promise<Bootstrap> {
  const digest = digester(context.ports.hash);
  const byPath = new Map<string, Part[]>();
  for (const part of parts.filter(({ policy }) => policy !== 'union')) {
    const path = pathOf(part.locator);
    byPath.set(path, [...(byPath.get(path) ?? []), part]);
  }
  const recorded: [PartKey, Recorded][] = [];
  const unknown: Part[] = [];
  for (const [path, group] of byPath) {
    const texts = await oldestTexts(group, path, context);
    for (const part of group) {
      const text = texts.get(part.key);
      if (text === undefined) unknown.push(part);
      else recorded.push([part.key, { policy: part.policy === 'seed' ? 'seed' : 'tool', digest: digest(text) }]);
    }
  }
  return { manifest: { schema: 1, writer, parts: Object.fromEntries(recorded) }, unknown };
}
