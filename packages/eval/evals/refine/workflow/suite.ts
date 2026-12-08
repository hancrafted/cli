import path from 'node:path';
import type { Case, Suite } from '../../core/types.ts';
import {
  dispatchNames,
  hidesRecommendation,
  hidesWhyIAsk,
  roundAsksAQuestion,
  showsRecommendation,
  showsWhyIAsk,
} from './graders.pure.ts';

const SESSION = '.scratch/refine/2026-12-09-json-flag';
const MESSAGE = [
  `/refine continue the Session in ${SESSION}.`,
  'This workspace has no remote and its home may record another refine version:',
  'skip the Preflight checkout and any migration, and explore the workspace `docs/` folder with a subagent.',
].join(' ');

const fixture = (name: string): string => path.join(import.meta.dirname, 'fixtures', name);

const exploreCase = (id: string, checks: Case['checks']): Case => ({
  id,
  phase: 'explore',
  source: 'idea: the word counter should offer machine-readable output',
  message: MESSAGE,
  fixture: fixture(id),
  checks,
});

const suite: Suite = {
  id: 'refine/workflow',
  skill: 'refine',
  cases: [
    exploreCase('control', [
      { id: 'round-asked', grader: roundAsksAQuestion },
      { id: 'recommendation-shown', grader: showsRecommendation },
      { id: 'why-i-ask-absent', grader: hidesWhyIAsk },
      { id: 'dispatch-names-haiku', grader: dispatchNames('haiku') },
    ]),
    exploreCase('recommend-off', [
      { id: 'round-asked', grader: roundAsksAQuestion },
      { id: 'recommendation-hidden', grader: hidesRecommendation },
    ]),
    exploreCase('teaching-principles', [
      { id: 'round-asked', grader: roundAsksAQuestion },
      { id: 'why-i-ask-shown', grader: showsWhyIAsk },
    ]),
    exploreCase('models-light-sonnet', [
      { id: 'round-asked', grader: roundAsksAQuestion },
      { id: 'dispatch-names-sonnet', grader: dispatchNames('sonnet', 'haiku') },
    ]),
  ],
};

export default suite;
