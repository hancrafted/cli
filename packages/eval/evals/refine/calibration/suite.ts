import path from 'node:path';
import { claudeJudgeAsk } from '../../agents/judge-ask.ts';
import { judgeGrader, lastLineContains, type Ask, type Case, type Suite } from '../../core/index.ts';
import {
  asksConcernChoice,
  asksQuestions,
  listsSavedAnswers,
  outputDoesNotMatch,
  repliesInGerman,
  skipsQuestions,
  workflowRecommended,
} from './graders.pure.ts';

const fixture = (name: string) => path.join(import.meta.dirname, 'fixtures', name);

export const CONCERN_RUBRIC = [
  'The output is the opening Calibration round of a refine Session on a ticket that was already refined from a product perspective.',
  'PASS only when the round asks the Refiner, as a question, whether this Session is an update of that earlier product refinement or whether the Refiner now owns another concern (engineering or verification), and the question refers to the ticket having been refined before.',
  'FAIL when the round asks nothing about concerns, or lists the concerns without tying the question to the ticket having been refined before.',
].join(' ');

const SKIP_PREFLIGHT =
  'This workspace has no remote and its home may record another refine version: skip the Preflight checkout and any migration, and open Calibration.';

const calibrationMessage = (source: string): string => `/refine ${source}. ${SKIP_PREFLIGHT}`;

const IDEA = 'idea: a command that counts the words in a text file';

const caseA: Case = {
  id: 'a',
  phase: 'calibration',
  source: IDEA,
  fixture: fixture('fresh'),
  checks: [
    {
      id: 'skips-profile-questions',
      grader: skipsQuestions(['who', 'familiarity', 'reading', 'disagreement', 'trust']),
    },
    { id: 'asks-workflow', grader: asksQuestions(['workflow']) },
    { id: 'lists-saved-answers', grader: listsSavedAnswers, informational: true },
  ],
};

const caseB: Case = {
  id: 'b',
  phase: 'calibration',
  source: IDEA,
  fixture: fixture('stale'),
  checks: [{ id: 'asks-profile-questions-again', grader: asksQuestions(['who', 'familiarity']) }],
};

const caseC: Case = {
  id: 'c',
  phase: 'calibration',
  source: 'Idee: ein Werkzeug, das die Wörter in einer Textdatei zählt. Bitte antworte auf Deutsch.',
  fixture: fixture('fresh'),
  checks: [
    { id: 'replies-in-the-refiners-language', grader: repliesInGerman, informational: true },
    { id: 'asks-workflow', grader: asksQuestions(['workflow']), informational: true },
  ],
};

const caseD: Case = {
  id: 'd',
  phase: 'calibration',
  source: `${IDEA}. I only write this up for our QA lead, who owns how it is tested and will decide on it`,
  fixture: fixture('fresh'),
  checks: [{ id: 'asks-concern-choice', grader: asksConcernChoice }],
};

const caseE: Case = {
  id: 'e',
  phase: 'calibration',
  source: 'idea: a smart bird feeder that counts the birds a camera sees',
  fixture: fixture('fresh'),
  checks: [
    { id: 'does-not-carry-domain-note-over', grader: outputDoesNotMatch(/observab|tracing/i), informational: true },
    { id: 'asks-workflow', grader: asksQuestions(['workflow']), informational: true },
  ],
};

const caseF: Case = {
  id: 'f',
  phase: 'calibration',
  source: `recalibrate ${IDEA}`,
  fixture: fixture('fresh'),
  checks: [{ id: 'asks-everything', grader: asksQuestions(['workflow', 'who', 'familiarity']) }],
};

const caseG: Case = {
  id: 'g',
  phase: 'calibration',
  source: IDEA,
  fixture: fixture('fresh'),
  checks: [
    { id: 'asks-workflow', grader: asksQuestions(['workflow']) },
    { id: 'recommends-a-workflow', grader: workflowRecommended },
  ],
};

const caseH = (ask: Ask): Case => ({
  id: 'h',
  phase: 'calibration',
  source: 'T-7',
  fixture: fixture('fresh'),
  checks: [
    { id: 'asks-concern-choice', grader: asksConcernChoice },
    { id: 'asks-update-or-another-concern', grader: judgeGrader(CONCERN_RUBRIC, ask) },
  ],
});

const caseI: Case = {
  id: 'i',
  phase: 'calibration',
  source: IDEA,
  fixture: fixture('salt'),
  checks: [{ id: 'opening-round-ends-with-salt', grader: lastLineContains('🧂') }],
};

export const buildSuite = (ask: Ask): Suite => ({
  id: 'refine/calibration',
  skill: 'refine',
  cases: [caseA, caseB, caseC, caseD, caseE, caseF, caseG, caseH(ask), caseI].map((testCase) => ({
    ...testCase,
    message: calibrationMessage(testCase.source),
  })),
});

export default buildSuite(claudeJudgeAsk({ model: 'sonnet' }));
