import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';

const KIT_SOURCE = 'packages/evals/evals/harness';
const KIT_COPIES = 'packages/init/assets/grader-kit';
const KIT_SUFFIX = '.asset';

const MANIFEST = posix.join(KIT_SOURCE, 'grader-kit.json');

function filesUnder(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = posix.join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

export function kitCopies(root: string): Record<string, string> {
  const manifest = JSON.parse(readFileSync(posix.join(root, MANIFEST), 'utf8')) as { files: string[] };
  return Object.fromEntries(
    manifest.files.map((file) => [
      posix.join(KIT_COPIES, `${file}${KIT_SUFFIX}`),
      readFileSync(posix.join(root, KIT_SOURCE, file), 'utf8'),
    ]),
  );
}

export function staleCopies(root: string, copies: Record<string, string>): string[] {
  const missing = Object.keys(copies).filter((path) => !existsSync(posix.join(root, path)));
  const differing = Object.entries(copies)
    .filter(
      ([path, contents]) =>
        existsSync(posix.join(root, path)) && readFileSync(posix.join(root, path), 'utf8') !== contents,
    )
    .map(([path]) => path);
  const extra = filesUnder(posix.join(root, KIT_COPIES))
    .map((path) => posix.relative(root, path))
    .filter((path) => !(path in copies));
  return [
    ...missing.map((path) => `missing: ${path}`),
    ...differing.map((path) => `differs from its source: ${path}`),
    ...extra.map((path) => `not in the kit manifest: ${path}`),
  ];
}
