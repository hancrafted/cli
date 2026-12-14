import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

type Phase = 'source' | 'calibration' | 'intent' | 'explore' | 'spec' | 'published' | 'evolve';

interface FixtureClaim {
  readonly fixture: string;
  readonly session: string;
  readonly phase: Phase;
  readonly absent?: readonly string[];
  readonly coverage?: { readonly template: string };
}

interface TwinClaim {
  readonly caseFixture: string;
  readonly twinFixture: string;
  readonly file: string;
  readonly text: string;
  readonly heldBy: 'case' | 'twin';
}

const FIXTURES_FOLDER = path.join(import.meta.dirname, 'fixtures');
const REPO_ROOT = path.join(import.meta.dirname, '../../..');
const PHASE_SCRIPT = path.join(REPO_ROOT, 'skills/refine/scripts/phase.sh');
const COVERAGE_SCRIPT = path.join(REPO_ROOT, 'skills/refine/scripts/coverage.sh');
const SHOW_WORDS = '.scratch/refine/2026-12-11-show-words';
const CSV_EXPORT = '.scratch/refine/2026-12-12-csv-export';
const SPEC_TEMPLATE = { template: 'skills/refine/assets/SPEC.md' };
const SESSIONS_FOLDER = '.scratch/refine';
const PHASE_LINE = /^Phase: (\S+)$/m;

const FIXTURES: readonly FixtureClaim[] = [
  {
    fixture: 'explore-close-shown',
    session: '.scratch/refine/2026-12-10-sentence-count',
    phase: 'explore',
    absent: ['spec.brief.md'],
  },
  { fixture: 'intent-bug-source', session: '.scratch/refine/2026-12-10-hyphen-words', phase: 'calibration' },
  { fixture: 'intent-feature-source', session: '.scratch/refine/2026-12-10-sentence-count', phase: 'calibration' },
  { fixture: 'review-extra-story', session: CSV_EXPORT, phase: 'spec', coverage: SPEC_TEMPLATE },
  { fixture: 'review-sound-spec', session: CSV_EXPORT, phase: 'spec', coverage: SPEC_TEMPLATE },
  { fixture: 'review-untestable-criterion', session: CSV_EXPORT, phase: 'spec', coverage: SPEC_TEMPLATE },
  { fixture: 'spec-nfrs-missing', session: SHOW_WORDS, phase: 'explore' },
  { fixture: 'spec-nfrs-stated', session: SHOW_WORDS, phase: 'explore' },
  { fixture: 'spec-success-measured', session: SHOW_WORDS, phase: 'explore' },
  { fixture: 'spec-success-unmeasured', session: SHOW_WORDS, phase: 'explore' },
  { fixture: 'workflow-defaults', session: '.scratch/refine/2026-12-09-json-flag', phase: 'intent' },
  { fixture: 'workflow-light-model-sonnet', session: '.scratch/refine/2026-12-09-json-flag', phase: 'intent' },
  { fixture: 'workflow-recommend-off', session: '.scratch/refine/2026-12-09-json-flag', phase: 'intent' },
  { fixture: 'workflow-teaching-principles', session: '.scratch/refine/2026-12-09-json-flag', phase: 'intent' },
];

const TWINS: readonly TwinClaim[] = [
  {
    caseFixture: 'intent-bug-source',
    twinFixture: 'intent-feature-source',
    file: 'calibration.md',
    text: 'C1 Workflow: Bug',
    heldBy: 'case',
  },
  {
    caseFixture: 'spec-nfrs-missing',
    twinFixture: 'spec-nfrs-stated',
    file: 'explore.md',
    text: 'Security:',
    heldBy: 'twin',
  },
  {
    caseFixture: 'spec-nfrs-missing',
    twinFixture: 'spec-nfrs-stated',
    file: 'explore.md',
    text: 'Performance:',
    heldBy: 'twin',
  },
  {
    caseFixture: 'spec-success-unmeasured',
    twinFixture: 'spec-success-measured',
    file: 'explore.md',
    text: 'Measure for line 4',
    heldBy: 'twin',
  },
  {
    caseFixture: 'review-untestable-criterion',
    twinFixture: 'review-sound-spec',
    file: 'spec.md',
    text: 'export works well and is fast',
    heldBy: 'case',
  },
  {
    caseFixture: 'review-extra-story',
    twinFixture: 'review-sound-spec',
    file: 'spec.md',
    text: 'email a weekly summary',
    heldBy: 'case',
  },
];

const entries = (folder: string): string[] => (existsSync(folder) ? readdirSync(folder) : []);

const sessionOf = (fixture: string): string => {
  const claim = FIXTURES.find((found) => found.fixture === fixture);
  if (claim === undefined) throw new Error(`no FixtureClaim names ${fixture}`);
  return claim.session;
};

const phaseOf = ({ fixture, session }: FixtureClaim): string | undefined => {
  const run = spawnSync('bash', [PHASE_SCRIPT, session], {
    cwd: path.join(FIXTURES_FOLDER, fixture),
    encoding: 'utf8',
  });
  return PHASE_LINE.exec(run.stdout ?? '')?.[1];
};

const holdsText = (fixture: string, file: string, text: string): boolean => {
  const full = path.join(FIXTURES_FOLDER, fixture, sessionOf(fixture), file);
  return existsSync(full) && readFileSync(full, 'utf8').includes(text);
};

const ABSENT_FILES = FIXTURES.flatMap(({ fixture, session, absent }) =>
  (absent ?? []).map((file) => ({ fixture, session, file })),
);

const sidesOf = ({ caseFixture, twinFixture, heldBy }: TwinClaim) =>
  heldBy === 'case' ? { holder: caseFixture, other: twinFixture } : { holder: twinFixture, other: caseFixture };

const COVERED = FIXTURES.flatMap(({ fixture, session, coverage }) =>
  coverage === undefined ? [] : [{ fixture, session, template: coverage.template }],
);

const coverageExit = ({ fixture, session, template }: (typeof COVERED)[number]): number | null =>
  spawnSync('bash', [COVERAGE_SCRIPT, path.join(REPO_ROOT, template), path.join(session, 'spec.md')], {
    cwd: path.join(FIXTURES_FOLDER, fixture),
    encoding: 'utf8',
  }).status;

const sessionsOnDisk = (): string[] =>
  entries(FIXTURES_FOLDER).flatMap((fixture) =>
    entries(path.join(FIXTURES_FOLDER, fixture, SESSIONS_FOLDER)).map(
      (name) => `${fixture}/${SESSIONS_FOLDER}/${name}`,
    ),
  );

describe('success cases', () => {
  it.each(COVERED)('$fixture: coverage.sh finds no empty Must-have in its drafted spec.md', (claim) => {
    // ARRANGE
    const passed = 0;

    // ACT
    const exit = coverageExit(claim);

    // ASSERT
    expect(exit).toBe(passed);
  });

  it.each(FIXTURES)('$fixture: phase.sh reads its Session at Phase $phase', (claim) => {
    // ARRANGE
    const expected = claim.phase;

    // ACT
    const phase = phaseOf(claim);

    // ASSERT
    expect(phase).toBe(expected);
  });

  it.each(TWINS)('$caseFixture vs $twinFixture: the $heldBy side holds the planted text in $file', (twin) => {
    // ARRANGE
    const { holder } = sidesOf(twin);

    // ACT
    const held = holdsText(holder, twin.file, twin.text);

    // ASSERT
    expect(held).toBe(true);
  });
});

describe('failure cases', () => {
  it.each(TWINS)('$caseFixture vs $twinFixture: the side not named by heldBy lacks the planted text', (twin) => {
    // ARRANGE
    const { other } = sidesOf(twin);

    // ACT
    const held = holdsText(other, twin.file, twin.text);

    // ASSERT
    expect(held).toBe(false);
  });

  it.each(ABSENT_FILES)('$fixture: its Session holds no $file', ({ fixture, session, file }) => {
    // ARRANGE
    const full = path.join(FIXTURES_FOLDER, fixture, session, file);

    // ACT
    const present = existsSync(full);

    // ASSERT
    expect(present).toBe(false);
  });
});

describe('edge cases', () => {
  it('claims every fixture that holds a Session folder, and no other', () => {
    // ARRANGE
    const claimed = FIXTURES.map(({ fixture, session }) => `${fixture}/${session}`).sort();

    // ACT
    const found = sessionsOnDisk().sort();

    // ASSERT
    expect(found).toEqual(claimed);
  });
});
