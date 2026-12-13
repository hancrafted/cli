export function appendedText(existing: string, lines: readonly string[]): string | undefined {
  const present = new Set(existing.split('\n').map((line) => line.trim()));
  const missing = [...new Set(lines)].filter((line) => !present.has(line.trim()));
  if (missing.length === 0) return undefined;
  const prefix = existing !== '' && !existing.endsWith('\n') ? '\n' : '';
  return `${existing}${prefix}${missing.join('\n')}\n`;
}
