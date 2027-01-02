const REASONS: Readonly<Record<string, string>> = {
  EACCES: 'permission denied',
  EPERM: 'operation not permitted',
  EROFS: 'read-only file system',
  ENOTDIR: 'not a directory',
};

export function unwritableReason(error: unknown): string | undefined {
  const code = error instanceof Error && 'code' in error ? String(error.code) : '';
  return Object.hasOwn(REASONS, code) ? `${code}: ${REASONS[code]}` : undefined;
}

export const poolOffLine = (folder: string, reason: string): string =>
  `! the slot pool is off for this call, because it cannot write ${folder} (${reason})`;
