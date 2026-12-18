import type { FsRead } from '@hancrafted/kernel';
import type { SkipMarkerShell, SkippedHook, SkippedHookName } from './skipped-hook.types.ts';

export const SKIPPED_HOOKS_GIT_PATH = 'hancrafted/skipped';

export const SKIPPED_HOOK_NAMES: readonly SkippedHookName[] = ['pre-commit', 'pre-push'];

const MARKER_VARIABLE = '"$hancrafted_marker"';

const UNKNOWN = 'unknown';

const HEAD_REVISION: Record<SkippedHookName, string> = { 'pre-commit': 'HEAD', 'pre-push': "'@{push}'" };

const singleQuoted = (text: string): string => `'${text.replaceAll("'", `'\\''`)}'`;

export function skipMarkerShell(hook: SkippedHookName, tool: string, command: string): SkipMarkerShell {
  const gitPath = `${SKIPPED_HOOKS_GIT_PATH}/${hook}`;
  const fields = [hook, tool, command].map(singleQuoted).join(' ');
  return {
    locate: `hancrafted_marker="$(git rev-parse --path-format=absolute --git-path ${gitPath} 2>/dev/null)" || hancrafted_marker=`,
    onSkip: [
      `  if [ -n ${MARKER_VARIABLE} ] && [ ! -f ${MARKER_VARIABLE} ]; then`,
      `    hancrafted_head="$(git rev-parse --verify --quiet ${HEAD_REVISION[hook]})" || hancrafted_head=`,
      `    { mkdir -p "$(dirname ${MARKER_VARIABLE})" && printf 'hook=%s\\ntool=%s\\ncommand=%s\\nskipped_at=%s\\nhead=%s\\n' ${fields} "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$hancrafted_head" > ${MARKER_VARIABLE}; } 2>/dev/null || :`,
      '  fi',
    ].join('\n'),
    onPass: `  [ -z ${MARKER_VARIABLE} ] || rm -f ${MARKER_VARIABLE}`,
  };
}

const keyValues = (text: string): Map<string, string> =>
  new Map(
    text
      .split('\n')
      .filter((line) => line.indexOf('=') > 0)
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
  );

export function parseSkippedHook(hook: SkippedHookName, path: string, text: string): SkippedHook {
  const values = keyValues(text);
  const valueOf = (key: string): string => values.get(key) ?? UNKNOWN;
  const head = values.get('head') ?? '';
  return {
    hook,
    tool: valueOf('tool'),
    command: valueOf('command'),
    skippedAt: valueOf('skipped_at'),
    head: head === '' ? undefined : head,
    path,
  };
}

const NEXT_RUN: Record<SkippedHookName, string> = { 'pre-commit': 'commit', 'pre-push': 'push' };

export function skippedHookText({ hook, tool, command, skippedAt, head, path }: SkippedHook): string {
  const range = head === undefined ? 'commits' : `commits since ${head}`;
  return `the ${hook} hook skipped ${command} on ${skippedAt} because ${tool} was not installed, so ${range} went unchecked; the next ${NEXT_RUN[hook]} with ${tool} installed clears it, or delete ${path}`;
}

export function skippedHookLine(hook: SkippedHookName, path: string, read: FsRead): string | undefined {
  if (read.kind === 'text') return skippedHookText(parseSkippedHook(hook, path, read.text));
  if (read.kind === 'failed') {
    return `the ${hook} hook left a marker at ${path} that could not be read (${read.code}); delete it once the ${hook} check has run`;
  }
  return undefined;
}
