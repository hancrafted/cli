import { describe, expect, it } from 'vitest';

import { CONFIG } from '../config/project-setup.testing.ts';
import { canonical } from './canonical.pure.ts';
import { relPath } from './locator.pure.ts';
import type { Locator } from './part.types.ts';
import { current, cwd, startEachTestFromCurrent } from './testing/case-repository.impure.ts';
import { commitAll, commitIfChanged, read, write } from './testing/project-files.impure.ts';
import { digestOf, rewriteManifest } from './testing/recorded-parts.impure.ts';
import { NEXT, runUpdate, VERSION } from './testing/update-run.impure.ts';

const FILE = `file:${CONFIG}`;

const SHIPPED: Locator = {
  kind: 'file',
  path: relPath(CONFIG),
  nested: [{ kind: 'yaml', path: relPath(CONFIG), pointer: '/hancraftedVersion' }],
};

type Change = (text: string) => string;

const WITHOUT_EVALS: Change = (text) => text.replace('    - evals\n', '');

function edit(change: Change): string {
  const before = read(cwd, CONFIG);
  const after = change(before);
  if (after === before) throw new Error('the edit changes nothing');
  write(cwd, CONFIG, after);
  commitAll(cwd, 'an edit of the config');
  return after;
}

const writtenByAnOlderRelease = (change: Change): string => {
  const text = edit(change);
  rewriteManifest(cwd, (parts) => {
    parts[FILE] = { policy: 'seed', digest: digestOf(canonical(SHIPPED, text)) };
  });
  commitAll(cwd, 'the record of an older release');
  return text;
};

const updateAndCommit = async (argv: string[] = [], version?: string) => {
  const outcome = await runUpdate(cwd, argv, version === undefined ? {} : { version });
  commitIfChanged(cwd, 'update');
  return outcome;
};

startEachTestFromCurrent();

describe('success cases', () => {
  it('offers a changed template for a config that nobody edited, and writes it only under --force', async () => {
    // ARRANGE
    const older = writtenByAnOlderRelease((text) => `# Only an older release wrote this.\n${text}`);
    // ACT
    const plain = await updateAndCommit();
    const afterPlain = read(cwd, CONFIG);
    await updateAndCommit(['--force']);
    // ASSERT
    expect(plain.out).toContain(`offer ${FILE}`);
    expect(afterPlain).toBe(older);
    expect(read(cwd, CONFIG)).toBe(read(current, CONFIG));
  });
});

describe('failure cases', () => {
  it.each<[string, Change]>([
    ['a comment above an integration', (text) => text.replace('    - oxlint\n', '    # agreed\n    - oxlint\n')],
    ['a comment behind an integration', (text) => text.replace('    - oxlint\n', '    - oxlint # agreed\n')],
    ['a comment above a lint rule', (text) => text.replace('    - max-depth\n', '    # deep\n    - max-depth\n')],
    ['a dropped lint rule', (text) => text.replace('    - max-params\n', '')],
    ['a hook switched off', (text) => text.replace('pre-push: push', 'pre-push: false')],
    ['a hook left out', (text) => text.replace('    pre-push: push\n', '')],
    ['a comment behind a plan', (text) => text.replace('pre-push: push', 'pre-push: push # slow')],
    ['a comment behind the version', (text) => text.replace(/^(hancraftedVersion: .*)$/m, '$1 # ours')],
    ['another base branch', (text) => text.replace('baseBranch: main', 'baseBranch: develop')],
    ['nothing but the dropped integration', (text) => text],
  ])('keeps the config with %s although the template changed and --force is given', async (_name, change) => {
    // ARRANGE
    const edited = edit((text) => change(WITHOUT_EVALS(text)));
    // ACT
    const outcomes = [await updateAndCommit(['--force']), await updateAndCommit([`--force=${CONFIG}`])];
    // ASSERT
    expect(outcomes.map(({ code }) => code)).toEqual(['succeeded', 'succeeded']);
    expect(read(cwd, CONFIG)).toBe(edited);
  });
});

describe('edge cases', () => {
  it('counts neither the version nor a choice that update itself wrote as an edit by the user', async () => {
    // ARRANGE
    writtenByAnOlderRelease((text) =>
      text.replace(/ {2}lintRules:\n(?: {4}- .*\n)+/, '').replace('# A change', '# Any change'),
    );
    rewriteManifest(cwd, (parts) => delete parts[`yaml:${CONFIG}#/init/lintRules`]);
    commitAll(cwd, 'an older release without lintRules');
    // ACT
    const first = await updateAndCommit([], NEXT);
    const second = await updateAndCommit([], NEXT);
    await updateAndCommit(['--force'], NEXT);
    // ASSERT
    expect(first.out).toContain(`create yaml:${CONFIG}#/init/lintRules`);
    expect(second.out).toContain(`offer ${FILE}`);
    expect(read(cwd, CONFIG)).toBe(read(current, CONFIG).replace(VERSION, NEXT));
  });
});
