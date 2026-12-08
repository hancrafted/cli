import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const EVALS = path.join(import.meta.dirname, '..');
const SKIPPED_FOLDERS = new Set(['tracing', 'node_modules']);
const FORBIDDEN = /token|secret|password|api[_-]?key|hancrafted|han che|@[a-z0-9-]+\.[a-z]{2,}/i;

function fixtureFiles(folder: string, inside = false): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isFile()) return inside ? [full] : [];
    if (SKIPPED_FOLDERS.has(entry.name) || entry.name === '.promptfoo') return [];
    return fixtureFiles(full, inside || entry.name === 'fixtures');
  });
}

describe('every eval fixture', () => {
  describe('success cases', () => {
    it('is found under evals, calibration and workflow included', () => {
      // ACT
      const files = fixtureFiles(EVALS);

      // ASSERT
      expect(files.some((file) => file.includes('calibration/fixtures'))).toBe(true);
      expect(files.some((file) => file.includes('workflow/fixtures'))).toBe(true);
    });
  });

  describe('failure cases', () => {
    it('holds no secret, key, e-mail address or owner name', () => {
      // ACT
      const offenders = fixtureFiles(EVALS)
        .filter((file) => FORBIDDEN.test(readFileSync(file, 'utf8')))
        .map((file) => path.relative(EVALS, file));

      // ASSERT
      expect(offenders).toEqual([]);
    });
  });
});
