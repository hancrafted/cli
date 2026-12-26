import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const EDITING_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);

function editedIn(line: string): string[] {
  let entry: { message?: { content?: unknown } };
  try {
    entry = JSON.parse(line);
  } catch {
    return [];
  }
  const content = entry.message?.content;
  if (!Array.isArray(content)) return [];
  return content
    .filter((part) => part?.type === 'tool_use' && EDITING_TOOLS.has(part.name))
    .map((part) => part.input?.file_path ?? part.input?.notebook_path)
    .filter((file): file is string => typeof file === 'string');
}

export function sessionPaths(
  { mainRoot, worktreeRootsLongestFirst }: { mainRoot: string; worktreeRootsLongestFirst: string[] },
  sessionEditCheckouts: string[],
  since: Date,
): string[] {
  const projects = path.join(homedir(), '.claude', 'projects');
  if (!existsSync(projects)) return [];
  const logDirectoryPrefixOfEveryCheckout = mainRoot.replaceAll(/[/.]/g, '-');
  const logs = readdirSync(projects)
    .filter((dir) => dir.startsWith(logDirectoryPrefixOfEveryCheckout))
    .flatMap((dir) => readdirSync(path.join(projects, dir)).map((name) => path.join(projects, dir, name)))
    .filter((log) => log.endsWith('.jsonl') && statSync(log).mtime >= since);
  const owner = (file: string) => worktreeRootsLongestFirst.find((root) => file.startsWith(root + '/'));
  return logs
    .flatMap((log) => readFileSync(log, 'utf8').split('\n').flatMap(editedIn))
    .filter((file) => sessionEditCheckouts.includes(owner(file) ?? ''))
    .map((file) => path.relative(owner(file) ?? '', file));
}
