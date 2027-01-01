import { describe, expect, it } from 'vitest';

import {
  commitAll,
  committedRepository,
  init,
  PACKAGE_JSON,
  read,
  startEachTestInEmptyFolder,
  update,
  write,
} from '../command/testing/existing-project.impure.ts';

const OWN_LINT = '{ "rules": { "no-console": "error" } }\n';
const NOTE = 'note: nothing checks hancrafted/no-comments, hancrafted/pointer-targets';
const KEPT = ['--integrations=archgate,oxlint', '--keep=.oxlintrc.json'];

const CODE_RULE_NOTE = /^note: (?:nothing checks|no rule reads)/;
const BLOCK = /^\{\n[\s\S]*?^\}$/m;

const notesIn = (out: string): string[] => out.split(/^(?=note: )/m).filter((part) => CODE_RULE_NOTE.test(part));

startEachTestInEmptyFolder();

describe('success cases', () => {
  it('says nothing when init and update write the config of oxlint', async () => {
    // ARRANGE
    committedRepository({ 'package.json': PACKAGE_JSON });
    // ACT
    const first = await init(['--yes', '--integrations=archgate,oxlint']);
    commitAll();
    const second = await update(['--check']);
    // ASSERT
    expect(read('.oxlintrc.json')).toContain('hancrafted/no-comments');
    expect(notesIn(first.out + second.out)).toEqual([]);
  });

  it('gives advice that switches the rules on in the config that init kept', async () => {
    // ARRANGE
    committedRepository({ 'package.json': PACKAGE_JSON, '.oxlintrc.json': OWN_LINT });
    const first = await init(KEPT);
    write('.oxlintrc.json', BLOCK.exec(notesIn(first.out)[0] ?? '')?.[0] ?? '');
    commitAll();
    // ACT
    const second = await update(['--check']);
    // ASSERT
    expect(JSON.parse(read('.oxlintrc.json'))).toHaveProperty('jsPlugins');
    expect(notesIn(second.out)).toEqual([]);
  });
});

describe('failure cases', () => {
  it('names the keys that no rule reads, and leaves them out after the project deleted them', async () => {
    // ARRANGE
    committedRepository({ 'package.json': PACKAGE_JSON });
    await init(['--yes', '--integrations=archgate,oxlint']);
    const { jsdocGlobs: _unread, ...kept } = JSON.parse(read('harness.config.json')) as Record<string, unknown>;
    write('harness.config.json', JSON.stringify({ ...kept, jsdocGlobs: ['src/api/**'] }));
    commitAll();
    // ACT
    const before = await update([]);
    write('harness.config.json', JSON.stringify(kept));
    commitAll();
    const after = await update([]);
    // ASSERT
    expect(notesIn(before.out)).toEqual([expect.stringContaining('no rule reads jsdocGlobs of harness.config.json')]);
    expect(notesIn(after.out)).toEqual([]);
    expect(JSON.parse(read('harness.config.json'))).toEqual(kept);
  });

  it.each([[KEPT], [['--check', ...KEPT]]])(
    'names the code rules that a kept config leaves off, with %j',
    async (argv) => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.oxlintrc.json': OWN_LINT });
      // ACT
      const { code, out } = await init(argv);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(notesIn(out)).toEqual([expect.stringContaining(NOTE)]);
    },
  );

  it('names them in an update of a project that chose archgate without oxlint', async () => {
    // ARRANGE
    committedRepository({ 'package.json': PACKAGE_JSON });
    await init(['--yes', '--integrations=archgate']);
    commitAll();
    // ACT
    const { out } = await update([]);
    // ASSERT
    expect(notesIn(out)).toEqual([expect.stringContaining('there is no config of oxlint')]);
  });
});

describe('edge cases', () => {
  it('says nothing in a project without archgate', async () => {
    // ARRANGE
    committedRepository({ 'package.json': PACKAGE_JSON, '.oxlintrc.json': OWN_LINT });
    // ACT
    const { out } = await init(['--integrations=oxlint', '--keep=.oxlintrc.json']);
    // ASSERT
    expect(notesIn(out)).toEqual([]);
  });

  it('leaves the choice of archgate without oxlint alone while init runs', async () => {
    // ARRANGE
    committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': '{}\n' });
    // ACT
    const { code, out } = await init(['--integrations=archgate,knip', '--keep=knip.json']);
    // ASSERT
    expect(code).toBe('succeeded');
    expect(notesIn(out)).toEqual([]);
  });

  it('says nothing in a check of the update that writes the config of oxlint', async () => {
    // ARRANGE
    committedRepository({ 'package.json': PACKAGE_JSON });
    await init(['--yes', '--integrations=archgate']);
    const config = JSON.parse(read('harness.config.json')) as { integrations: string[] };
    write('harness.config.json', JSON.stringify({ ...config, integrations: ['archgate', 'oxlint'] }));
    commitAll();
    // ACT
    const { out } = await update(['--check']);
    // ASSERT
    expect(out).toContain('create file:.oxlintrc.json');
    expect(notesIn(out)).toEqual([]);
  });

  it('leaves the config alone that an update refuses to replace', async () => {
    // ARRANGE
    committedRepository({ 'package.json': PACKAGE_JSON });
    await init(['--yes', '--integrations=archgate,oxlint']);
    write('.oxlintrc.json', OWN_LINT);
    commitAll();
    // ACT
    const { code, out } = await update([]);
    // ASSERT
    expect(code).toBe('answeredNo');
    expect(out).toContain('conflict edited file:.oxlintrc.json');
    expect(notesIn(out)).toEqual([]);
  });
});
