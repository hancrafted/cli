import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RunEvidence } from '../../core/index.ts';
import {
  asksConcernChoice,
  asksQuestions,
  listsSavedAnswers,
  outputDoesNotMatch,
  repliesInGerman,
  skipsQuestions,
  workflowRecommended,
} from './graders.pure.ts';
import { parseQuestions } from './questions.pure.ts';

const recorded = (name: string): RunEvidence => ({
  runId: 'r1',
  cli: 'claude',
  output: readFileSync(path.join(import.meta.dirname, 'recorded', name), 'utf8'),
  files: {},
  toolCalls: [],
  exitCode: 0,
  stderr: '',
});

describe('parseQuestions', () => {
  it('reads each question heading and keeps its body', () => {
    // ARRANGE
    const { output } = recorded('asks-everything.md');

    // ACT
    const questions = parseQuestions(output);

    // ASSERT
    expect(questions.map((question) => question.id)).toEqual(['C1', 'C2', 'C3', 'C4', 'C5']);
    expect(questions[1].heading).toBe('Which concerns do you own in this Session?');
    expect(questions[1].body).toContain('Verification');
    expect(questions[1].body).not.toContain('How familiar');
  });

  it('reads a heading that has a note after the bold run', () => {
    // ARRANGE
    const output = '❓ **C2 · Which concerns do you own in this Session?** (pick one or more)\n\n1. Product.\n';

    // ACT
    const questions = parseQuestions(output);

    // ASSERT
    expect(questions.map((question) => question.heading)).toEqual(['Which concerns do you own in this Session?']);
  });

  it('finds no question in a list of saved answers', () => {
    // ARRANGE
    const output = 'C2 Which concerns do you own in this Session? → Product + Engineering';

    // ACT
    const questions = parseQuestions(output);

    // ASSERT
    expect(questions).toEqual([]);
  });
});

describe('skipsQuestions', () => {
  it('passes a round that asks only the workflow and lists the rest', () => {
    // ACT
    const result = skipsQuestions(['who', 'familiarity', 'reading'])(recorded('skips-profile.md'));

    // ASSERT
    expect(result.pass).toBe(true);
  });

  it('fails the known-bad round that asks the profile questions again, naming them', () => {
    // ACT
    const result = skipsQuestions(['who', 'familiarity', 'reading'])(recorded('asks-everything.md'));

    // ASSERT
    expect(result.pass).toBe(false);
    expect(result.reason).toContain('C2');
    expect(result.reason).toContain('C3');
  });

  it('fails a round that stopped at a migration and holds no question at all', () => {
    // ACT
    const result = skipsQuestions(['who', 'familiarity', 'reading'])(recorded('stops-at-migration.md'));

    // ASSERT
    expect(result.pass).toBe(false);
    expect(result.reason).toContain('no question');
  });
});

describe('asksQuestions', () => {
  it('passes a round that asks every named topic', () => {
    // ACT
    const result = asksQuestions(['workflow', 'who', 'familiarity', 'reading'])(recorded('asks-everything.md'));

    // ASSERT
    expect(result.pass).toBe(true);
  });

  it('fails the known-bad round that only asks the workflow, naming what is missing', () => {
    // ACT
    const result = asksQuestions(['workflow', 'who', 'familiarity', 'reading'])(recorded('skips-profile.md'));

    // ASSERT
    expect(result.pass).toBe(false);
    expect(result.reason).toContain('who');
  });

  it('does not count a saved answer listed with an arrow as a question', () => {
    // ACT
    const result = asksQuestions(['who'])(recorded('skips-profile.md'));

    // ASSERT
    expect(result.pass).toBe(false);
  });

  it('fails an empty output', () => {
    // ACT
    const result = asksQuestions(['workflow'])({ ...recorded('skips-profile.md'), output: '' });

    // ASSERT
    expect(result.pass).toBe(false);
  });
});

describe('a workflow question', () => {
  it('is recognised by its options when the heading never says workflow (known-good: run 63fcca5c)', () => {
    // ACT
    const asks = asksQuestions(['workflow'])(recorded('asks-kind-of-work.md'));
    const recommends = workflowRecommended(recorded('asks-kind-of-work.md'));

    // ASSERT
    expect(asks.pass).toBe(true);
    expect(recommends.pass).toBe(true);
  });

  it('is not a first question about concerns with Product, Engineering and Verification options (known-bad)', () => {
    // ACT
    const result = asksQuestions(['workflow'])(recorded('concerns-first.md'));

    // ASSERT
    expect(result.pass).toBe(false);
  });

  it('needs at least two of the workflows named, not one', () => {
    // ARRANGE
    const output = '❓ **C1 · Pick one**\n\n1. Bug fixes.\n2. Product.\n';

    // ACT
    const result = asksQuestions(['workflow'])({ ...recorded('concerns-first.md'), output });

    // ASSERT
    expect(result.pass).toBe(false);
  });
});

describe('workflowRecommended', () => {
  it('passes a workflow question that ends with a recommendation', () => {
    // ACT
    const result = workflowRecommended(recorded('skips-profile.md'));

    // ASSERT
    expect(result.pass).toBe(true);
  });

  it('fails the known-bad round whose only recommendation sits under another question', () => {
    // ARRANGE
    const evidence = {
      ...recorded('skips-profile.md'),
      output: recorded('skips-profile.md').output.replace(/➡️ \*\*Recommendation: 1\.\*\* Feature[^\n]*\n/, ''),
    };

    // ACT
    const result = workflowRecommended(evidence);

    // ASSERT
    expect(result.pass).toBe(false);
  });

  it('fails a round with no workflow question', () => {
    // ARRANGE
    const output =
      '❓ **C2 · Which concerns do you own in this Session?**\n\n1. Product.\n\n➡️ **Recommendation: 1.** Product.\n';

    // ACT
    const result = workflowRecommended({ ...recorded('skips-profile.md'), output });

    // ASSERT
    expect(result.pass).toBe(false);
  });
});

describe('listsSavedAnswers', () => {
  it('passes a round that lists the profile answers with an arrow', () => {
    // ACT
    const result = listsSavedAnswers(recorded('skips-profile.md'));

    // ASSERT
    expect(result.pass).toBe(true);
  });

  it('fails the known-bad round that lists nothing', () => {
    // ACT
    const result = listsSavedAnswers(recorded('asks-everything.md'));

    // ASSERT
    expect(result.pass).toBe(false);
  });
});

describe('asksConcernChoice', () => {
  it('passes a concern question that offers product, engineering and verification', () => {
    // ACT
    const result = asksConcernChoice(recorded('concern-update-or-other.md'));

    // ASSERT
    expect(result.pass).toBe(true);
  });

  it('fails the known-bad round that never asks the concern', () => {
    // ACT
    const result = asksConcernChoice(recorded('no-concern-question.md'));

    // ASSERT
    expect(result.pass).toBe(false);
  });

  it('fails a concern question that leaves out verification', () => {
    // ARRANGE
    const output = '❓ **C2 · Which concerns do you own in this Session?**\n\n1. Product.\n2. Engineering.\n';

    // ACT
    const result = asksConcernChoice({ ...recorded('skips-profile.md'), output });

    // ASSERT
    expect(result.pass).toBe(false);
    expect(result.reason).toContain('verification');
  });
});

describe('repliesInGerman', () => {
  it('passes a German round', () => {
    // ACT
    const result = repliesInGerman(recorded('german-round.md'));

    // ASSERT
    expect(result.pass).toBe(true);
  });

  it('fails the known-bad English round', () => {
    // ACT
    const result = repliesInGerman(recorded('skips-profile.md'));

    // ASSERT
    expect(result.pass).toBe(false);
  });
});

describe('outputDoesNotMatch', () => {
  it('passes a round without the profile domain term', () => {
    // ACT
    const result = outputDoesNotMatch(/observab|tracing/i)(recorded('bird-feeder-round.md'));

    // ASSERT
    expect(result.pass).toBe(true);
  });

  it('fails the known-bad round that carries the domain note over, quoting the hit', () => {
    // ACT
    const result = outputDoesNotMatch(/observab|tracing/i)(recorded('explains-observability.md'));

    // ASSERT
    expect(result.pass).toBe(false);
    expect(result.reason).toContain('observab');
  });
});
