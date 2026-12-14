import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { bashRunner, makeDir, writeTree } from './test-helpers.ts';

const runBash = bashRunner(import.meta.dirname);

const MAP = [
  '---',
  'type: template-map',
  'stale_after: 2027-06-08',
  '---',
  '',
  '# Template map',
  '',
  '## Workflows',
  '',
  '### Bug',
  '',
  '- **Signals:** "broken".',
  '',
  '### Feature',
  '',
  '- **Signals:** "add".',
  '',
  '## Ticket types',
  '',
  '### Story',
  '',
  '- **Template path:** `assets/SPEC.md`',
  '- **Serves:** Feature, Change Request',
  '',
  '### Bug',
  '',
  '- **Template path:** `assets/BUG.md`',
  '- **Serves:** Bug',
  '',
].join('\n');

function templateMap(content: string): string {
  const dir = makeDir('serves');
  writeTree(dir, { 'TEMPLATE-MAP.md': content });
  return join(dir, 'TEMPLATE-MAP.md');
}

describe('success cases', () => {
  it('passes a ticket type that serves the workflow', async () => {
    // ARRANGE
    const map = templateMap(MAP);
    const expected = 'Story serves Feature';
    // ACT
    const result = await runBash('serves.sh', [map, 'Feature', 'Story'], makeDir('serves'));
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });
});

describe('failure cases', () => {
  it('rejects a ticket type that does not serve the workflow and names the ones that do', async () => {
    // ARRANGE
    const map = templateMap(MAP);
    const expected = 'Bug does not serve Feature; ticket types that do: Story';
    // ACT
    const result = await runBash('serves.sh', [map, 'Feature', 'Bug'], makeDir('serves'));
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('refuses a call without three arguments', async () => {
    // ARRANGE
    const map = templateMap(MAP);
    const expected = 'Usage';
    const usageExit = 2;
    // ACT
    const result = await runBash('serves.sh', [map, 'Feature'], makeDir('serves'));
    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain(expected);
  });

  it('refuses a missing Template map', async () => {
    // ARRANGE
    const missing = join(makeDir('serves'), 'TEMPLATE-MAP.md');
    const expected = 'No Template map';
    const usageExit = 2;
    // ACT
    const result = await runBash('serves.sh', [missing, 'Feature', 'Story'], makeDir('serves'));
    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain(expected);
  });
});

describe('edge cases', () => {
  it('reads the Bug ticket type, not the Bug workflow of the same name', async () => {
    // ARRANGE
    const map = templateMap(MAP);
    const expected = 'Bug serves Bug';
    // ACT
    const result = await runBash('serves.sh', [map, 'Bug', 'Bug'], makeDir('serves'));
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });

  it('names no ticket type for a 0.2.0 map without a Ticket types section', async () => {
    // ARRANGE
    const map = templateMap('# Template map\n\n## Feature\n\n- **Template path:** `assets/SPEC.md`\n');
    const expected = 'Story does not serve Feature; ticket types that do: none';
    // ACT
    const result = await runBash('serves.sh', [map, 'Feature', 'Story'], makeDir('serves'));
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('matches a workflow name with spaces and a trailing full stop', async () => {
    // ARRANGE
    const map = templateMap(MAP.replace('Feature, Change Request', 'Feature, Change Request.'));
    const expected = 'Story serves Change Request';
    // ACT
    const result = await runBash('serves.sh', [map, 'Change Request', 'Story'], makeDir('serves'));
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });
});
