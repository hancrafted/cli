import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { editText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const RELEASE = 'skills/playbook/playbook-release/SKILL.md';

describe('success cases', () => {
  it('accepts the skills of this repository', () => {
    // ARRANGE
    const cwd = repositoryCopy();

    // ACT
    const outcome = runScript('check:skills', { cwd });

    // ASSERT
    expect(outcome.status).toBe(0);
  });
});

describe('failure cases', () => {
  it('refuses a playbook with an irreversible step that a model can start on its own', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    editText(cwd, RELEASE, (text) => text.replace('disable-model-invocation: true', 'disable-model-invocation: false'));

    // ACT
    const outcome = runScript('check:skills', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(RELEASE);
  });
});

describe('edge cases', () => {
  it('names a principle that the agents of one host harness cannot find', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const links = ['.agents/skills/principle-shift-left', '.claude/skills/principle-identify-seams'];
    for (const link of links) rmSync(join(cwd, link));

    // ACT
    const outcome = runScript('check:skills', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    for (const link of links) expect(outcome.stderr).toContain(link);
  });
});
