import { describe, expect, it } from 'vitest';
import { parseCli } from './cli-args.pure.ts';

describe('parseCli', () => {
  describe('success cases', () => {
    it('defaults to every CLI, the working tree HEAD and three runs', () => {
      // ACT
      const options = parseCli([]);

      // ASSERT
      expect(options).toMatchObject({
        command: 'run',
        clis: ['claude', 'copilot'],
        refs: ['HEAD'],
        runs: 3,
        trace: true,
        dryRun: false,
      });
    });

    it('reads repeated filters and refs', () => {
      // ACT
      const options = parseCli([
        '--suite',
        'calibration',
        '--case',
        'a',
        '--case',
        'b',
        '--cli',
        'claude',
        '--ref',
        'a639531^1',
        '--ref',
        'a639531',
      ]);

      // ASSERT
      expect(options).toMatchObject({
        suites: ['calibration'],
        cases: ['a', 'b'],
        clis: ['claude'],
        refs: ['a639531^1', 'a639531'],
      });
    });

    it('reads the view command', () => {
      // ACT
      const options = parseCli(['view']);

      // ASSERT
      expect(options.command).toBe('view');
    });

    it('turns tracing off and plans only for --no-trace and --dry-run', () => {
      // ACT
      const options = parseCli(['--no-trace', '--dry-run']);

      // ASSERT
      expect(options).toMatchObject({ trace: false, dryRun: true });
    });
  });

  describe('failure cases', () => {
    it('rejects a CLI it has no adapter for, listing the ones it has', () => {
      // ACT
      const attempt = () => parseCli(['--cli', 'agy']);

      // ASSERT
      expect(attempt).toThrow(/agy.*claude, copilot/);
    });

    it('rejects a run count that is not a positive whole number', () => {
      // ACT
      const attempt = () => parseCli(['--runs', '0']);

      // ASSERT
      expect(attempt).toThrow(/--runs/);
    });

    it('rejects an unknown command', () => {
      // ACT
      const attempt = () => parseCli(['launch']);

      // ASSERT
      expect(attempt).toThrow(/launch/);
    });
  });

  describe('edge cases', () => {
    it('accepts one run for a quick iteration', () => {
      // ACT
      const options = parseCli(['--runs', '1']);

      // ASSERT
      expect(options.runs).toBe(1);
    });
  });
});

describe('parseCli concurrency', () => {
  describe('edge cases', () => {
    it('runs one run at a time unless asked', () => {
      // ACT
      const options = parseCli([]);

      // ASSERT
      expect(options.concurrency).toBe(1);
    });

    it('reads --concurrency', () => {
      // ACT
      const options = parseCli(['--concurrency', '2']);

      // ASSERT
      expect(options.concurrency).toBe(2);
    });

    it('rejects a concurrency that is not a positive whole number', () => {
      // ACT
      const attempt = () => parseCli(['--concurrency', '0']);

      // ASSERT
      expect(attempt).toThrow(/--concurrency/);
    });
  });
});
