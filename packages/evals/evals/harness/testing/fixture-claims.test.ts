import { describe, expect, it } from 'vitest';

import { claimFailures } from './fixture-claims.pure.ts';
import type { CheckRequest, CheckResult, ClaimTree } from './fixture-claims.types.ts';

const SESSION = '.scratch/refine/2026-12-10-hyphen-words';
const TWIN_SESSION = '.scratch/refine/2026-12-10-sentence-count';
const CLEAN: string[] = [];

const phaseRunner = (phase: string) => {
  const requests: CheckRequest[] = [];
  const run = async (request: CheckRequest): Promise<CheckResult> => {
    requests.push(request);
    return { code: 0, stdout: `Phase: ${phase}\nNext: something\n` };
  };
  return { run, requests };
};

const phaseClaim = (session: string, input: string) => ({
  kind: 'derived',
  check: 'scripts/phase.sh',
  args: [session],
  inputs: [`${session}/${input}`],
  expect: { exit: 0, line: 'Phase: calibration' },
});

const comparison = (heldBy: string) => ({
  kind: 'comparison',
  sides: {
    'intent-bug-source': `${SESSION}/calibration.md`,
    'intent-feature-source': `${TWIN_SESSION}/calibration.md`,
  },
  text: 'C1 Workflow: Bug',
  heldBy,
});

const twinTree = (bugClaims: unknown[], bugText = '- C1 Workflow: Bug'): ClaimTree => ({
  fixtures: new Map([
    [
      'intent-bug-source',
      new Map([
        [`${SESSION}/calibration.md`, bugText],
        ['.github/ci.yml', 'name: ci'],
      ]),
    ],
    ['intent-feature-source', new Map([[`${TWIN_SESSION}/calibration.md`, '- C1 Workflow: Feature']])],
  ]),
  index: {
    'intent-bug-source': { cases: ['INT01'], claims: bugClaims },
    'intent-feature-source': {
      cases: ['INT02'],
      claims: [
        phaseClaim(TWIN_SESSION, 'calibration.md'),
        { kind: 'content', inputs: [`${TWIN_SESSION}/calibration.md`], text: 'Feature' },
      ],
    },
  },
});

const sound = () => [
  phaseClaim(SESSION, 'calibration.md'),
  comparison('intent-bug-source'),
  { kind: 'content', inputs: ['.github/ci.yml'], text: 'name: ci' },
  { kind: 'absence', path: `${SESSION}/intent.md` },
];

describe('success cases', () => {
  it('runs phase.sh in each fixture with its own Session folder', async () => {
    // ARRANGE
    const { run, requests } = phaseRunner('calibration');
    const expected = [
      { fixture: 'intent-bug-source', check: 'scripts/phase.sh', args: [SESSION] },
      { fixture: 'intent-feature-source', check: 'scripts/phase.sh', args: [TWIN_SESSION] },
    ];
    // ACT
    const failures = await claimFailures(twinTree(sound()), run);
    // ASSERT
    expect(failures).toEqual(CLEAN);
    expect(requests).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('fails a swap of the twin text between the two Sessions', async () => {
    // ARRANGE
    const { run } = phaseRunner('calibration');
    const expected = [
      `intent-bug-source: claim 2 (comparison) intent-bug-source/${SESSION}/calibration.md lacks "C1 Workflow: Bug"`,
    ];
    // ACT
    const failures = await claimFailures(twinTree(sound(), '- C1 Workflow: Feature'), run);
    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('fails a comparison whose heldBy names the wrong side', async () => {
    // ARRANGE
    const { run } = phaseRunner('calibration');
    const claims = [...sound().slice(0, 1), comparison('intent-feature-source'), ...sound().slice(2)];
    const expected = [
      `intent-bug-source: claim 2 (comparison) intent-feature-source/${TWIN_SESSION}/calibration.md lacks "C1 Workflow: Bug"`,
      `intent-bug-source: claim 2 (comparison) intent-bug-source/${SESSION}/calibration.md holds "C1 Workflow: Bug"`,
    ];
    // ACT
    const failures = await claimFailures(twinTree(claims), run);
    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('fails a phase the skill script does not report', async () => {
    // ARRANGE
    const { run } = phaseRunner('intent');
    const expected = 'printed no line "Phase: calibration"';
    // ACT
    const failures = await claimFailures(twinTree(sound()), run);
    // ASSERT
    expect(failures.join('\n')).toContain(expected);
  });

  it('fails a content claim whose text the file lacks', async () => {
    // ARRANGE
    const { run } = phaseRunner('calibration');
    const claims = [...sound(), { kind: 'content', inputs: ['.github/ci.yml'], text: 'name: release' }];
    const expected = ['intent-bug-source: claim 5 (content) input .github/ci.yml lacks "name: release"'];
    // ACT
    const failures = await claimFailures(twinTree(claims), run);
    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('fails an absence claim of a present path', async () => {
    // ARRANGE
    const { run } = phaseRunner('calibration');
    const claims = [...sound(), { kind: 'absence', path: '.github' }];
    const expected = ['intent-bug-source: claim 5 (absence) .github exists'];
    // ACT
    const failures = await claimFailures(twinTree(claims), run);
    // ASSERT
    expect(failures).toEqual(expected);
  });

  it.each([
    [{ kind: 'absence', path: './.github/ci.yml' }, 'not canonical'],
    [{ kind: 'absence', path: '.github//ci.yml' }, 'not canonical'],
    [{ kind: 'absence', path: '.github\\ci.yml' }, 'not canonical'],
    [
      { ...phaseClaim(SESSION, 'calibration.md'), inputs: [`${SESSION}/calibration.md`, `${SESSION}/calibration.md`] },
      'expects only the phase marker',
    ],
    [
      { ...phaseClaim(SESSION, 'calibration.md'), expect: { exit: 0, line: 'Phase: explore' } },
      'expects only the phase marker',
    ],
    [
      { kind: 'derived', check: 'scripts/home.sh', args: [SESSION], inputs: ['.github/ci.yml'], expect: { exit: 0 } },
      'names no supported check',
    ],
    [
      {
        kind: 'derived',
        check: 'scripts/coverage.sh',
        args: ['/bin/rm', '.github/ci.yml'],
        inputs: ['.github/ci.yml'],
        expect: { exit: 0 },
      },
      'takes a {skill}/assets Template and a spec',
    ],
    [
      { ...phaseClaim(SESSION, 'calibration.md'), args: [TWIN_SESSION] },
      `names Session ${TWIN_SESSION}, which holds no file`,
    ],
    [
      { ...phaseClaim(SESSION, 'calibration.md'), inputs: ['.github/ci.yml'] },
      'has input .github/ci.yml outside its Session',
    ],
    [{ kind: 'content', inputs: ['.scratch'], text: 'x' }, 'input .scratch is a folder'],
    [{ kind: 'guess' }, 'has no known kind'],
  ])('refuses the claim %j before running anything', async (claim, expected) => {
    // ARRANGE
    const { run, requests } = phaseRunner('calibration');
    const sessionRuns = 2;
    // ACT
    const failures = await claimFailures(twinTree([...sound(), claim]), run);
    // ASSERT
    expect(failures.join('\n')).toContain(expected);
    expect(requests).toHaveLength(sessionRuns);
  });
});

describe('edge cases', () => {
  it('fails a Session folder that no phase.sh claim names', async () => {
    // ARRANGE
    const { run } = phaseRunner('calibration');
    const expected = [`intent-bug-source/${SESSION} has no scripts/phase.sh claim`];
    // ACT
    const failures = await claimFailures(twinTree(sound().slice(1)), run);
    // ASSERT
    expect(failures).toEqual(expected);
  });

  it('fails a fixture without claims and a missing index, and passes an eval without fixtures', async () => {
    // ARRANGE
    const { run } = phaseRunner('calibration');
    const unclaimed = { ...twinTree([]), index: { 'intent-feature-source': twinTree([]).index } };
    const expected = [
      ['intent-bug-source has no claims'],
      ['fixtures.json is not an object keyed by fixture name'],
      [],
    ];
    // ACT
    const failures = await Promise.all([
      claimFailures(
        {
          ...twinTree([]),
          index: { ...(twinTree([]).index as object), 'intent-bug-source': { cases: ['INT01'], claims: [] } },
        },
        run,
      ),
      claimFailures({ ...unclaimed, index: undefined }, run),
      claimFailures({ fixtures: new Map(), index: undefined }, run),
    ]);
    // ASSERT
    expect(failures).toEqual(expected);
  });
});
