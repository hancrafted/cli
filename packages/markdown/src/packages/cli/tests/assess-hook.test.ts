// `hancrafted markdown assess --hook`: a PostToolUse payload on stdin, additionalContext JSON on stdout.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const CONFIG_NAME = 'markdown-harness.config.yaml';
const LONG_PAST = '2000-01-01T00:00:00Z';
const FAR_FUTURE = '2999-01-01T00:00:00Z';
const STALE_INSTRUCTION = 'Re-run these steps against the live system before following them.';
const RUNBOOK_INTENT = 'A runbook that has drifted from the system it describes is worse than none';
const UNPROMPTED_INTENT = 'An unprompted note still says how fresh it is';
const MIXED_INSTRUCTION = 'Check this note against what it describes.';
const MIXED_INTENT = 'Everything filed here declares how fresh it is';

const CONFIG = [
  'frontmatter:',
  '  rules:',
  '    - ruleId: runbooks',
  '      folders: [docs/runbooks/]',
  `      intent: ${RUNBOOK_INTENT}`,
  '      assess:',
  `        stale: ${STALE_INSTRUCTION}`,
  '      fields:',
  '        stale_after: { presence: required, format: datetime }',
  '    - ruleId: unprompted',
  '      folders: [docs/unprompted/]',
  `      intent: ${UNPROMPTED_INTENT}`,
  '      fields:',
  '        stale_after: { presence: required, format: datetime }',
  '    - ruleId: mixed',
  '      folders: [docs/mixed/]',
  `      intent: ${MIXED_INTENT}`,
  '      assess:',
  `        stale: ${MIXED_INSTRUCTION}`,
  '      fields:',
  '        stale_after: { presence: required, format: datetime }',
  '',
].join('\n');

let governed = '';
let unconfigured = '';
let broken = '';
const entry = resolve('../cli/src/main.ts');

function dated(instant: string): string {
  return `---\nstale_after: ${instant}\n---\n\nbody\n`;
}

function plant(root: string, files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

beforeAll(() => {
  governed = mkdtempSync(join(tmpdir(), 'mh-hook-governed-'));
  plant(governed, {
    [CONFIG_NAME]: CONFIG,
    'docs/runbooks/stale.md': dated(LONG_PAST),
    'docs/runbooks/fresh.md': dated(FAR_FUTURE),
    'docs/runbooks/undated.md': '---\ntitle: no date\n---\n\nbody\n',
    'docs/unprompted/stale.md': dated(LONG_PAST),
    'docs/mixed/notes.txt': dated(LONG_PAST),
    'docs/mixed/note.md': dated(LONG_PAST),
    'notes/loose.md': dated(LONG_PAST),
  });
  unconfigured = mkdtempSync(join(tmpdir(), 'mh-hook-unconfigured-'));
  plant(unconfigured, { 'docs/runbooks/stale.md': dated(LONG_PAST) });
  broken = mkdtempSync(join(tmpdir(), 'mh-hook-broken-'));
  plant(broken, {
    [CONFIG_NAME]: CONFIG.replace(/^ {4}- ruleId: runbooks$/m, '    -'),
    'docs/runbooks/stale.md': dated(LONG_PAST),
  });
});

afterAll(() => {
  for (const root of [governed, unconfigured, broken]) rmSync(root, { recursive: true, force: true });
});

function hook(stdin: string, cwd: string): { stdout: string; stderr: string; code: number | null } {
  const run = spawnSync(process.execPath, [entry, 'markdown', 'assess', '--hook'], {
    cwd,
    encoding: 'utf8',
    input: stdin,
  });
  return { stdout: run.stdout, stderr: run.stderr, code: run.status };
}

function onRead(session: string, filePath: string) {
  const payload = { hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: { file_path: filePath } };
  return hook(JSON.stringify(payload), session);
}

function contextFrom(stdout: string): string {
  if (stdout.trim() === '') return '';
  const answered = JSON.parse(stdout) as { hookSpecificOutput?: { additionalContext?: string } };
  return answered.hookSpecificOutput?.additionalContext ?? '';
}

describe('success cases', () => {
  describe('the assess hook', () => {
    it("hands the agent the Operator's own sentence when the file it just read is stale", () => {
      // ARRANGE
      const nothingWrong = 0;
      const empty = '';
      const event = 'PostToolUse';
      const file = join(governed, 'docs', 'runbooks', 'stale.md');
      // ACT
      const run = onRead(governed, file);
      const answered = JSON.parse(run.stdout) as {
        hookSpecificOutput: { hookEventName: string; additionalContext: string };
      };
      // ASSERT
      expect(run.code).toBe(nothingWrong);
      expect(run.stderr).toBe(empty);
      expect(answered.hookSpecificOutput.hookEventName).toBe(event);
      expect(answered.hookSpecificOutput.additionalContext).toContain(STALE_INSTRUCTION);
    });

    it('names the file, the date it went stale, and the rule that judged it', () => {
      // ARRANGE
      const shownPath = 'docs/runbooks/stale.md';
      const ruleId = 'runbooks';
      const file = join(governed, 'docs', 'runbooks', 'stale.md');
      // ACT
      const context = contextFrom(onRead(governed, file).stdout);
      // ASSERT
      expect(context).toContain(shownPath);
      expect(context).toContain(LONG_PAST);
      expect(context).toContain(ruleId);
      expect(context).toContain(RUNBOOK_INTENT);
    });

    it('relativises the absolute path it is handed, which is the whole of its work', () => {
      // Assess anchors the config's globs at the working directory, so an absolute path alone reads ungoverned.
      // ARRANGE
      const unseen = 'ungoverned';
      const file = join(governed, 'docs', 'runbooks', 'stale.md');
      // ACT
      const raw = spawnSync(process.execPath, [entry, 'markdown', 'assess', file], { encoding: 'utf8', cwd: governed });
      const straightThrough = (JSON.parse(raw.stdout) as { result: { state: string } }).result.state;
      const throughHook = contextFrom(onRead(governed, file).stdout);
      // ASSERT
      expect(straightThrough).toBe(unseen);
      expect(throughHook).toContain(STALE_INSTRUCTION);
    });
  });
});

describe('failure cases', () => {
  describe('the assess hook', () => {
    it('says nothing when no config governs the tree, because governance is opt-in', () => {
      // ARRANGE
      const silent = '';
      const file = join(unconfigured, 'docs', 'runbooks', 'stale.md');
      // ACT
      const run = onRead(unconfigured, file);
      // ASSERT
      expect(run.stdout.trim()).toBe(silent);
      expect(run.code).toBe(0);
    });

    it('says nothing when the config is broken, which is a report the gate makes', () => {
      // ARRANGE
      const silent = '';
      const file = join(broken, 'docs', 'runbooks', 'stale.md');
      // ACT
      const run = onRead(broken, file);
      // ASSERT
      expect(run.stdout.trim()).toBe(silent);
      expect(run.code).toBe(0);
    });

    it('exits 0 on input that is not JSON at all, rather than failing the tool call', () => {
      // ARRANGE
      const silent = '';
      const notJson = 'this is not a hook payload';
      // ACT
      const run = hook(notJson, governed);
      // ASSERT
      expect(run.stdout.trim()).toBe(silent);
      expect(run.code).toBe(0);
    });
  });
});

describe('edge cases', () => {
  describe('the assess hook', () => {
    it.each([
      ['a file that is still fresh', 'docs/runbooks/fresh.md'],
      ['a file no rule names', 'notes/loose.md'],
      ['a governed file that cannot answer, which check already owns', 'docs/runbooks/undated.md'],
      ['a file that is not markdown, even where a rule governs the folder', 'docs/mixed/notes.txt'],
    ])('stays silent on %s', (_why, path) => {
      // ARRANGE
      const silent = '';
      const file = join(governed, ...path.split('/'));
      // ACT
      const context = contextFrom(onRead(governed, file).stdout);
      // ASSERT
      expect(context).toBe(silent);
    });

    it('speaks on the markdown sibling of a file it skipped', () => {
      // ARRANGE
      const file = join(governed, 'docs', 'mixed', 'note.md');
      // ACT
      const context = contextFrom(onRead(governed, file).stdout);
      // ASSERT
      expect(context).toContain(MIXED_INSTRUCTION);
    });

    it('finds the root from the file, not from the directory the session happens to be in', () => {
      // ARRANGE
      const startedIn = join(governed, 'docs');
      const file = join(governed, 'docs', 'runbooks', 'stale.md');
      // ACT
      const context = contextFrom(onRead(startedIn, file).stdout);
      // ASSERT
      expect(context).toContain(STALE_INSTRUCTION);
    });

    it('still reports a stale file whose rule configured no sentence, carrying the evidence instead', () => {
      // ARRANGE
      const ruleId = 'unprompted';
      const file = join(governed, 'docs', 'unprompted', 'stale.md');
      // ACT
      const context = contextFrom(onRead(governed, file).stdout);
      // ASSERT
      expect(context).toContain(LONG_PAST);
      expect(context).toContain(ruleId);
      expect(context).toContain(UNPROMPTED_INTENT);
    });
  });
});
