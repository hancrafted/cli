import { describe, expect, it } from 'vitest';

import { migratedProject, migratedUser } from './one-config/translate.ts';

const SECTIONS = ['project', 'adr', 'slots'];

describe('success cases', () => {
  it('moves the keys of the sections and keeps the rest of the old file as it was', () => {
    // ARRANGE
    const old = '{\n  "slots": "on",\n  "hooks": [],\n  "adrPacks": ["hmod"]\n}\n';
    // ACT
    const actual = migratedProject(old, { present: 'exitCodes: {}\n', sections: SECTIONS });
    // ASSERT
    expect(actual).toEqual({
      config: 'exitCodes: {}\nadr:\n  packs: [hmod]\nslots:\n  enabled: true\n',
      rest: '{\n  "hooks": []\n}\n',
    });
  });

  it('gives the choices of init their section, and the version and the hooks their own place', () => {
    // ARRANGE
    const old = {
      sourceGlobs: ['src/**/*.ts'],
      baseBranch: 'main',
      integrations: ['markdown-harness', 'eval', 'eval-manual', 'husky'],
      oxlintRules: ['complexity'],
      huskyHooks: ['pre-commit'],
      hancraftedVersion: '0.3.3',
    };
    // ACT
    const actual = migratedProject(JSON.stringify(old), { present: '', sections: ['project', 'init'] });
    // ASSERT
    expect(actual).toEqual({
      config: `hancraftedVersion: 0.3.3
project:
  baseBranch: main
init:
  integrations: [markdown, evals, evals-manual, husky]
  lintRules: [complexity]
verify:
  gitHooks:
    pre-commit: commit
`,
      rest: undefined,
    });
  });

  it('moves what verify reads, and joins the entries of one step where the last of them stood', () => {
    // ARRANGE
    const step = { command: 'sh', args: ['a.sh'] };
    const old = {
      docsGlobs: ['docs/**'],
      packageGlob: ['src'],
      hooks: ['pre-push'],
      buildScript: 'build',
      extraVerifySteps: [
        { name: 'twice', ...step, plans: ['all'], phase: 3 },
        { name: 'last', command: 'true' },
        { name: 'twice', command: 'env', args: ['X=1', 'sh', 'a.sh'], plans: ['push'], phase: 1 },
      ],
    };
    // ACT
    const actual = migratedProject(JSON.stringify(old), { present: '', sections: ['project', 'verify'] });
    // ASSERT
    expect(actual).toEqual({
      config: `project:
  documentFiles: [docs/**]
verify:
  gitHooks:
    pre-push: push
  build:
    script: build
  steps:
    last:
      command: 'true'
      lane: code
      runsIn:
        - { plan: all, phase: 3 }
        - { plan: push, phase: 6 }
    twice:
      command: env
      args: [sh, a.sh]
      lane: code
      runsIn:
        - { plan: all, phase: 3 }
        - { plan: push, phase: 1, args: [X=1, sh, a.sh] }
`,
      rest: undefined,
    });
  });

  it('gives the profile of a user and its fields their new names', () => {
    // ARRANGE
    const old = '{"slotProfile":"mine","slotProfiles":{"mine":{"cpuPercent":50,"pushReserve":2}}}';
    // ACT
    const actual = migratedUser(old, '');
    // ASSERT
    expect(actual.config).toBe(
      'slots:\n  profile: mine\n  profiles:\n    mine:\n      cpuPercent: 50\n      pushReserveSlots: 2\n',
    );
  });
});

describe('failure cases', () => {
  it('refuses to add a section that the new config has', () => {
    // ARRANGE
    const target = { present: 'adr: { packs: [] }\n', sections: SECTIONS };
    // ACT
    const actual = () => migratedProject('{ "adrPacks": ["hmod"] }', target);
    // ASSERT
    expect(actual).toThrow('the new config has adr already');
  });
});

describe('edge cases', () => {
  it('leaves a file without such a key alone, and replaces a file that has no other', () => {
    // ARRANGE
    const target = { present: '', sections: SECTIONS };
    // ACT
    const actual = ['{ "hooks": [] }', '{ "adrPacks": [] }', '{}', '{ broken'].map((old) =>
      migratedProject(old, target),
    );
    // ASSERT
    expect(actual).toEqual([
      undefined,
      { config: 'adr:\n  packs: []\n', rest: undefined },
      { config: '', rest: undefined },
      { config: '{ broken', rest: undefined },
    ]);
  });
});
