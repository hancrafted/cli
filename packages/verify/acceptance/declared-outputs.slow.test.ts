import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { commandLine, isolatedEnvironment } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { projectOnBranch } from './support/stand-in-project.ts';

const ALONE = [
  'if [ -e busy ]; then touch overlap; fi',
  'touch busy',
  'echo done > bundle.js',
  'sleep 3',
  'rm -f busy',
].join('; ');

const BUNDLE = { name: 'bundle', command: 'sh', args: ['-c', ALONE], plans: ['build'], outputs: ['bundle.js'] };

describe('edge cases', () => {
  it('never runs two checks that write the same file at the same time', async () => {
    // ARRANGE
    const project = projectOnBranch({ buildScript: null, extraVerifySteps: [BUNDLE] });
    const env = isolatedEnvironment();
    const [node, line] = commandLine('verify', 'build');
    const run = () =>
      new Promise<number | null>((settle) => {
        spawn(node, line, { cwd: project.folder, env, stdio: 'ignore' }).on('close', settle);
      });

    // ACT
    const statuses = await Promise.all([run(), run()]);

    // ASSERT
    expect(statuses).toEqual([0, 0]);
    expect(existsSync(join(project.folder, 'bundle.js'))).toBe(true);
    expect(existsSync(join(project.folder, 'overlap'))).toBe(false);
  });
});
