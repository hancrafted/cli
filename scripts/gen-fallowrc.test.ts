import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';

const SCRIPT = join(process.cwd(), 'scripts/gen-fallowrc.ts');
const COPIED = ['hancrafted.config.yaml', '.fallowrc.json', '.oxfmtrc.json'];
const REGENERATE = 'npm run gen:fallowrc';
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function workspace(): string {
  const directory = mkdtempSync(join(tmpdir(), 'gen-fallowrc-'));
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }));
  for (const file of COPIED) copyFileSync(file, join(directory, file));
  symlinkSync(join(process.cwd(), 'node_modules'), join(directory, 'node_modules'));
  return directory;
}

function run(directory: string, ...args: string[]): { code: number | null; out: string; err: string } {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: directory, encoding: 'utf8' });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

function editJson(directory: string, file: string, edit: (parsed: Record<string, any>) => void): void {
  const path = join(directory, file);
  const parsed = JSON.parse(readFileSync(path, 'utf8'));
  edit(parsed);
  writeFileSync(path, `${JSON.stringify(parsed, null, 2)}\n`);
}

function editZones(directory: string, edit: (zones: Record<string, any>) => void): void {
  const path = join(directory, 'hancrafted.config.yaml');
  const parsed = parse(readFileSync(path, 'utf8'));
  edit(parsed.project.zones);
  writeFileSync(path, stringify(parsed));
}

describe('success cases', () => {
  describe('gen-fallowrc', () => {
    it('accepts the .fallowrc.json that this repository commits', () => {
      // ARRANGE
      const directory = workspace();
      // ACT
      const actual = run(directory, '--check');
      // ASSERT
      expect(actual).toEqual({ code: 0, out: '', err: '' });
    });

    it('writes the file back to the generated text after a hand edit, and --check then accepts it', () => {
      // ARRANGE
      const directory = workspace();
      editJson(directory, '.fallowrc.json', (parsed) => parsed.boundaries.rules[2].allow.push('cli'));
      // ACT
      const written = run(directory);
      const checked = run(directory, '--check');
      // ASSERT
      expect([written.code, checked.code]).toEqual([0, 0]);
    });
  });
});

describe('failure cases', () => {
  describe('gen-fallowrc --check', () => {
    it('fails and names the rule when an allow list of .fallowrc.json is widened by hand', () => {
      // ARRANGE
      const directory = workspace();
      editJson(directory, '.fallowrc.json', (parsed) => {
        const rule = parsed.boundaries.rules.find((candidate: { from: string }) => candidate.from === 'host');
        rule.allow.push('cli');
      });
      // ACT
      const actual = run(directory, '--check');
      // ASSERT
      expect(actual.code).toBe(1);
      expect(actual.err).toContain('rule differs: host');
      expect(actual.err).toContain(REGENERATE);
    });

    it('fails and names the zone when a zone is added to hancrafted.config.yaml and not regenerated', () => {
      // ARRANGE
      const directory = workspace();
      editZones(directory, (zones) => {
        zones.stray = { files: ['packages/stray/src/**'], mayImport: ['kernel'] };
      });
      // ACT
      const actual = run(directory, '--check');
      // ASSERT
      expect(actual.code).toBe(1);
      expect(actual.err).toContain('zone missing from .fallowrc.json: stray');
    });

    it('fails and says why when a narrower zone is listed after the broader one', () => {
      // ARRANGE
      const directory = workspace();
      editZones(directory, (zones) => {
        const narrow = zones['slots:test'];
        delete zones['slots:test'];
        zones['slots:test'] = narrow;
      });
      // ACT
      const actual = run(directory, '--check');
      // ASSERT
      expect(actual.code).toBe(1);
      expect(actual.err).toContain("zone 'slots:test' is listed after 'slots'");
    });
  });
});

describe('edge cases', () => {
  describe('gen-fallowrc --check', () => {
    it('fails when .fallowrc.json does not exist', () => {
      // ARRANGE
      const directory = workspace();
      rmSync(join(directory, '.fallowrc.json'));
      // ACT
      const actual = run(directory, '--check');
      // ASSERT
      expect(actual.code).toBe(1);
      expect(actual.err).toContain('.fallowrc.json does not exist');
    });

    it('fails on a change of text alone, where every zone, rule and call ban still matches', () => {
      // ARRANGE
      const directory = workspace();
      const path = join(directory, '.fallowrc.json');
      writeFileSync(path, `${readFileSync(path, 'utf8')}\n`);
      // ACT
      const actual = run(directory, '--check');
      // ASSERT
      expect(actual.code).toBe(1);
      expect(actual.err).toContain('.fallowrc.json differs from the generated text');
    });
  });
});
