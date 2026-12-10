import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { Span } from '../trace-store.ts';
import { fileTraceStore, latestRunId } from './file-trace-store.ts';

const scratch = mkdtempSync(path.join(tmpdir(), 'trace-store-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const span: Span = {
  traceId: 'a'.repeat(32),
  spanId: 'b'.repeat(16),
  name: 'claude_code.interaction',
  startTime: 1796859438737.5,
  attributes: { 'eval.run_id': 'a1b2c3d4' },
};

function results(...folders: string[]): string {
  const root = mkdtempSync(path.join(scratch, 'results-'));
  for (const folder of folders) mkdirSync(path.join(root, folder));
  return root;
}

describe('file trace store', () => {
  describe('success cases', () => {
    it('writes the spans as traces.json in the run folder that ends with the run id, and reads them back', async () => {
      // ARRANGE
      const root = results('2026-12-09T23-37-15Z-a1b2c3d4', '2026-12-09T23-40-00Z-ffffffff');
      const store = fileTraceStore(root);

      // ACT
      await store.store('a1b2c3d4', [span]);
      const spans = await store.read('a1b2c3d4');

      // ASSERT
      expect(spans).toEqual([span]);
      const saved = JSON.parse(readFileSync(path.join(root, '2026-12-09T23-37-15Z-a1b2c3d4/traces.json'), 'utf8'));
      expect(saved).toEqual({ runId: 'a1b2c3d4', spans: [span] });
    });

    it('names the latest run as the last folder by timestamp', () => {
      // ARRANGE
      const root = results(
        '2026-12-09T23-37-15Z-a1b2c3d4',
        '2026-12-10T08-00-00Z-0f0f0f0f',
        '2026-12-08T09-00-00Z-11111111',
      );

      // ACT
      const runId = latestRunId(root);

      // ASSERT
      expect(runId).toBe('0f0f0f0f');
    });
  });

  describe('failure cases', () => {
    it('refuses to store for a run that has no results folder, naming the run', async () => {
      // ARRANGE
      const store = fileTraceStore(results('2026-12-09T23-37-15Z-a1b2c3d4'));

      // ACT
      const run = store.store('deadbeef', [span]);

      // ASSERT
      await expect(run).rejects.toThrow(/no results folder for run deadbeef/);
    });

    it('refuses to read a run that stored no traces, saying tracing may have been off', async () => {
      // ARRANGE
      const store = fileTraceStore(results('2026-12-09T23-37-15Z-a1b2c3d4'));

      // ACT
      const read = store.read('a1b2c3d4');

      // ASSERT
      await expect(read).rejects.toThrow(/no traces\.json.*tracing/);
    });

    it('refuses a traces.json that is not a span list', async () => {
      // ARRANGE
      const root = results('2026-12-09T23-37-15Z-a1b2c3d4');
      writeFileSync(path.join(root, '2026-12-09T23-37-15Z-a1b2c3d4/traces.json'), '{"spans":"no"}');

      // ACT
      const read = fileTraceStore(root).read('a1b2c3d4');

      // ASSERT
      await expect(read).rejects.toThrow(/spans/);
    });

    it('finds no latest run in an empty or missing results folder', () => {
      // ARRANGE
      const empty = results();

      // ACT
      const missing = () => latestRunId(path.join(empty, 'nowhere'));
      const none = () => latestRunId(empty);

      // ASSERT
      expect(missing).toThrow(/no runs/);
      expect(none).toThrow(/no runs/);
    });
  });

  describe('edge cases', () => {
    it('keeps a run with no spans as an empty traces.json', async () => {
      // ARRANGE
      const store = fileTraceStore(results('2026-12-09T23-37-15Z-a1b2c3d4'));

      // ACT
      await store.store('a1b2c3d4', []);

      // ASSERT
      expect(await store.read('a1b2c3d4')).toEqual([]);
    });
  });
});
