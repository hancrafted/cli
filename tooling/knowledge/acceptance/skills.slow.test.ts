import { cpSync, rmSync, symlinkSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAYBOOK, PRINCIPLE, SKILL, SKILL_LINKS } from '../../suites/acceptance/support/places.ts';
import { editText, readText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const FOR_ONLY_A_PERSON = 'disable-model-invocation: true';

function copyOf(source: string, name: string, cwd: string): string {
  const target = `${dirname(source)}/${name}`;
  cpSync(join(cwd, source), join(cwd, target), { recursive: true });
  editText(cwd, `${target}/SKILL.md`, (text) => text.replace(`name: ${basename(source)}`, `name: ${name}`));
  for (const links of SKILL_LINKS) symlinkSync(`../../${target}`, join(cwd, links, name));
  return target;
}

describe('success cases', () => {
  it('accepts the skills of this repository, a new playbook among them', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    copyOf(PLAYBOOK, 'playbook-zebra', cwd);

    // ACT
    const outcome = runScript('check:skills', { cwd });

    // ASSERT
    expect(outcome.status).toBe(0);
  });
});

describe('failure cases', () => {
  it('names each playbook that an agent could start or install by mistake', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const [startable, withoutGates, installable, startableInCodex] = ['one', 'two', 'three', 'four'].map((name) =>
      copyOf(PLAYBOOK, `playbook-zebra-${name}`, cwd),
    );
    const playbooks = [startable, withoutGates, installable, startableInCodex];
    editText(cwd, `${startable}/SKILL.md`, (text) =>
      text.replace(FOR_ONLY_A_PERSON, 'disable-model-invocation: false'),
    );
    editText(cwd, `${withoutGates}/SKILL.md`, (text) => text.replace('\n## Human gates\n', '\n## Gates\n'));
    editText(cwd, `${installable}/SKILL.md`, (text) => text.replace('internal: true', 'internal: false'));
    editText(cwd, `${startableInCodex}/agents/openai.yaml`, (text) => text.replace('false', 'true'));

    // ACT
    const outcome = runScript('check:skills', { cwd });
    const unnamed = playbooks.filter((playbook) => !outcome.stderr.includes(`${playbook}/SKILL.md`));

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(unnamed).toEqual([]);
  });

  it('names a skill without a description', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    editText(cwd, `${SKILL}/SKILL.md`, (text) => text.replace(/^description:.*\n/m, ''));

    // ACT
    const outcome = runScript('check:skills', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout + outcome.stderr).toContain('description');
  });
});

describe('edge cases', () => {
  it('names a principle that a host harness cannot find, a link to nothing and an ID that two principles share', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const missing = SKILL_LINKS.map((links) => `${links}/${basename(PRINCIPLE)}`);
    const [id = ''] = /PRIN\d+/.exec(readText(cwd, `${PRINCIPLE}/SKILL.md`)) ?? [];
    copyOf(PRINCIPLE, 'principle-zebra', cwd);
    for (const link of missing) rmSync(join(cwd, link));
    symlinkSync('../../skills/zebra', join(cwd, SKILL_LINKS[0] ?? '', 'zebra'));

    // ACT
    const outcome = runScript('check:skills', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    for (const link of missing) expect(outcome.stderr).toContain(link);
    expect(outcome.stderr).toContain(`${SKILL_LINKS[0]}/zebra`);
    expect(outcome.stderr).toMatch(new RegExp(`\\b${id}\\b`));
  });
});
