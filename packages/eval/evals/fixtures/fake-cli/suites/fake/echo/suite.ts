import path from 'node:path';
import { fileMatches, outputContains, outputLacks } from '../../../../../core/graders.pure.ts';
import type { Suite } from '../../../../../core/types.ts';

const suite: Suite = {
  id: 'fake/echo',
  skill: 'refine',
  cases: [
    {
      id: 'profile-applied',
      phase: 'calibration',
      source: 'idea: a tiny tool',
      fixture: path.join(import.meta.dirname, 'home'),
      checks: [
        { id: 'saw-profile', grader: outputContains('fixture=saved-profile') },
        { id: 'wrote-file', grader: fileMatches(/^out\/result\.md$/, /fake cli/) },
        { id: 'no-error', grader: outputLacks('error:') },
      ],
    },
    {
      id: 'claude-only',
      phase: 'calibration',
      source: 'idea: only on claude',
      clis: ['claude'],
      checks: [{ id: 'saw-profile', grader: outputContains('fixture=saved-profile') }],
    },
    {
      id: 'known-bad',
      phase: 'calibration',
      source: 'idea: nothing',
      checks: [
        { id: 'saw-profile', grader: outputContains('fixture=saved-profile') },
        { id: 'informational', grader: outputContains('never'), informational: true },
      ],
    },
  ],
};

export default suite;
