import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { checkOut, folderName, installDependencies, PARITY_PINS, run } from './parity-checkouts.ts';
import { type Baseline, BASELINE_FILE, render, RENDER_UMASK, type Rendered } from './parity-init.ts';

function baselineText(rendered: Rendered): string {
  const { repository, commit } = PARITY_PINS.typescriptAiHarness;
  const tree = [...rendered.tree].toSorted(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  const baseline: Baseline = { source: { repository, commit }, report: rendered.report, tree };
  return `${JSON.stringify(baseline, null, 2)}\n`;
}

function main(): void {
  process.umask(RENDER_UMASK);
  const scratch = mkdtempSync(join(tmpdir(), 'parity-init-baseline-'));
  try {
    const pin = PARITY_PINS.typescriptAiHarness;
    const checkout = join(scratch, folderName(pin));
    console.log(`parity-init-baseline: ${checkOut(pin, checkout)}`);
    console.log(`parity-init-baseline: ${installDependencies(checkout)}`);
    const cli = [join(checkout, 'bin', 'typescript-ai-harness.mjs'), 'render'];
    const [first, second] = ['first', 'second'].map((name) =>
      baselineText(render(process.execPath, cli, mkdtempSync(join(scratch, `${name}-`)))),
    );
    if (first !== second) throw new Error(`two renders of ${pin.repository} at ${pin.commit} differ`);
    const file = resolve(BASELINE_FILE);
    writeFileSync(file, first);
    run('npx', ['oxfmt', file], process.cwd());
    console.log(`parity-init-baseline: wrote ${BASELINE_FILE} from ${pin.repository} at ${pin.commit}`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

main();
