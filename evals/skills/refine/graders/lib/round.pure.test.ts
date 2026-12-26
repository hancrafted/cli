import { describe, expect, it } from 'vitest';

import {
  countSavedAnswers,
  exploreQuestions,
  hasGuessLine,
  hasHypothesisLine,
  hasNumberedRecommendation,
  hasRecommendationLine,
  hasWhyIAskLine,
  hasWhyIAskUnderRecommendation,
  parseQuestions,
  questionsAbout,
  recommendationLine,
  recommendedOptions,
} from './round.pure.ts';

const plain = ['1. Product: users.', '2. Engineering: contracts.', '3. Verification: proof.'];
const marked = ['1. Product: users.', '2. Engineering: contracts. (recommended)', '3. Verification: proof.'];

describe('success cases', () => {
  it('reads an Intent Guess line under a question, with or without the emoji variation selector', () => {
    // ARRANGE
    const lines = [
      '➡️ **Guess:** writers who check drafts.',
      '➡ **Guess:** writers.',
      '  ➡️ **Guess**: writers.',
      '➡️ **Guess: 1.** The writer checks the count.',
    ];

    // ACT
    const results = lines.map(hasGuessLine);

    // ASSERT
    expect(results).toEqual([true, true, true, true]);
  });

  it('reads a HYPOTHESIS line, bold or bare', () => {
    // ARRANGE
    const lines = ['HYPOTHESIS: writers want a sentence count.', '**HYPOTHESIS:** writers.'];

    // ACT
    const results = lines.map(hasHypothesisLine);

    // ASSERT
    expect(results).toEqual([true, true]);
  });

  it('reads a compact numbered question and its inline prompt', () => {
    // ARRANGE
    const output = '- **Q8, intent line 4:** how should we check fewer support questions?';
    const expected = {
      id: 'Q8',
      heading: 'intent line 4',
      body: 'how should we check fewer support questions?',
    };

    // ACT
    const questions = exploreQuestions(output);

    // ASSERT
    expect(questions).toEqual([expected]);
  });
  it('reads the id and heading of a question and keeps the lines under it as its body', () => {
    // ARRANGE
    const output = '❓ **C2 · Which concerns do you own?**\n\n1. Product.\n2. Verification.\n';
    const expected = { id: 'C2', heading: 'Which concerns do you own?' };
    const kept = 'Verification';

    // ACT
    const [question] = parseQuestions(output);
    const body = question?.body ?? '';

    // ASSERT
    expect(question).toMatchObject(expected);
    expect(body).toContain(kept);
  });

  it('ends a question body at a horizontal rule', () => {
    // ARRANGE
    const output = '❓ **C1 · First?**\n\nbody one\n\n---\n\nstray text\n❓ **Q2 · Second?**\n\nbody two\n';
    const expected = ['body one', 'body two'];

    // ACT
    const bodies = parseQuestions(output).map((question) => question.body);

    // ASSERT
    expect(bodies).toEqual(expected);
  });

  it.each([
    ['the question sign before the bold heading', '❓ **C1 · Which workflow fits?**\n\nbody\n'],
    ['the question sign inside the bold heading', '**❓ C1 · Which workflow fits?**\n\nbody\n'],
    ['the question sign after the bold heading', '**C1 · Which workflow fits?** ❓\n\nbody\n'],
    ['indentation before the heading', '   ❓ **C1 · Which workflow fits?**\n\nbody\n'],
    ['a bold heading alone on its line', '**C1 · Which workflow fits?**\n\nbody\n'],
    ['a bold heading alone between spaces', '  **C1 · Which workflow fits?**  \n\nbody\n'],
    ['a bold heading with a concern annotation', '**C1 · Which workflow fits?** (product: workflow)\n\nbody\n'],
    ['a markdown heading with the question sign', '### ❓ C1 · Which workflow fits?\n\nbody\n'],
    ['a markdown heading without the question sign', '### C1 · Which workflow fits?\n\nbody\n'],
  ])('reads a question heading with %s', (_name, output) => {
    // ARRANGE
    const expected = { id: 'C1', heading: 'Which workflow fits?', body: 'body' };

    // ACT
    const questions = parseQuestions(output);

    // ASSERT
    expect(questions).toEqual([expected]);
  });

  it('finds each calibration question by its id, whatever its heading says', () => {
    // ARRANGE
    const output = [
      '❓ **C1 · What kind of work is this?**\n\n1. Bug.\n',
      '❓ **C2 · Who decides what here?**\n\n1. Product.\n',
      '❓ **C3 · How much have you used agents?**\n\n1. A lot.\n',
      '❓ **C4 · How should I phrase answers?**\n\n1. Short.\n',
      '❓ **C5 · When we differ?**\n\n1. Settle it.\n',
      '❓ **C6 · What makes an answer believable?**\n\n1. Sources.\n',
    ].join('\n---\n\n');
    const topics = ['workflow', 'concerns', 'familiarity', 'reading', 'disagreement', 'trust'] as const;
    const expected = [['C1'], ['C2'], ['C3'], ['C4'], ['C5'], ['C6']];

    // ACT
    const ids = topics.map((topic) => questionsAbout(output, topic).map((question) => question.id));

    // ASSERT
    expect(ids).toEqual(expected);
  });

  it('finds the questions of the explore rounds by their Q id', () => {
    // ARRANGE
    const output = '❓ **C1 · Calibration?**\n\n---\n❓ **Q1 · Which form?**\n\n---\n❓ **Q2 · Which name?**\n';
    const expected = ['Q1', 'Q2'];

    // ACT
    const ids = exploreQuestions(output).map((question) => question.id);

    // ASSERT
    expect(ids).toEqual(expected);
  });

  it.each([
    ['an arrow with the variation selector', '➡️ **Recommendation: 1.** why'],
    ['an arrow without the variation selector', '➡ **Recommendation: 2.**'],
    ['a bold line without the arrow', '**Recommendation: 1.** Feature, because nothing exists yet.'],
    ['a bold label with the digit after it', '**Recommendation:** 2. A Bug.'],
    ['a recommended marker on an option', '1. Feature (recommended)'],
    ['a lowercase label', '➡️ **recommendation: 1.** why'],
    ['a bold Recommended label', '**Recommended:** 1'],
    ['a spoken recommendation of an option', 'I recommend option 1.'],
  ])('sees a Recommendation line written as %s', (_name, line) => {
    // ARRANGE
    const expected = true;

    // ACT
    const found = hasRecommendationLine(line);

    // ASSERT
    expect(found).toBe(expected);
  });

  it.each([
    ['a variation selector and the digit inside the bold', '➡️ **Recommendation: 1.** why'],
    ['no variation selector', '➡ **Recommendation: 2.** why'],
    ['the digit right after the bold', '➡️ **Recommendation:** 3. why'],
    ['a pick of several digits', '➡️ **Recommendation: 1, 2.** why'],
    ['no arrow', '**Recommendation: 1.** why'],
    ['a recommended marker on an option', '2. Change Request (recommended)'],
  ])('sees a numbered Recommendation written with %s', (_name, line) => {
    // ARRANGE
    const expected = true;

    // ACT
    const found = hasNumberedRecommendation(line);

    // ASSERT
    expect(found).toBe(expected);
  });

  it.each([
    ['plain', 'Why I ask: it fixes the contract.'],
    ['italic', '*Why I ask:* it fixes the contract.'],
    ['italic around the whole line', '*Why I ask: it fixes the contract.*'],
    ['bold', '**Why I ask:** it fixes the contract.'],
    ['indented', '  Why I ask: it fixes the contract.'],
  ])('sees a Why I ask line written %s', (_name, line) => {
    // ARRANGE
    const output = `1. Feature.\n${line}`;

    // ACT
    const found = hasWhyIAskLine(output);

    // ASSERT
    expect(found).toBe(true);
  });

  it.each([
    [
      'a single number',
      { line: '➡️ **Recommendation: 3.** Verification: the QA lead tests it.', options: plain, expected: [plain[2]] },
    ],
    [
      'several numbers',
      { line: '➡️ **Recommendation: 2, 3.** The note left both open.', options: plain, expected: [plain[1], plain[2]] },
    ],
    ['a number after the bold', { line: '➡ **Recommendation:** 1. Product.', options: plain, expected: [plain[0]] }],
    ['a marker on an option', { line: '', options: marked, expected: [marked[1]] }],
  ])('gives the options a question recommends by %s', (_name, { line, options, expected }) => {
    // ARRANGE
    const [question] = parseQuestions(`❓ **C2 · Which concerns?**\n\n${options.join('\n')}\n\n${line}\n`);

    // ACT
    const picked = question === undefined ? [] : recommendedOptions(question);

    // ASSERT
    expect(picked).toEqual(expected);
  });

  it('sees a Why I ask line that follows the Recommendation line of a question', () => {
    // ARRANGE
    const output =
      '❓ **Q1 · Which form?**\n\n1. JSON.\n2. CSV.\n\n➡️ **Recommendation: 1.** Scripts parse it.\n*Why I ask:* the shape is a contract.\n';

    // ACT
    const found = hasWhyIAskUnderRecommendation(output);

    // ASSERT
    expect(found).toBe(true);
  });

  it('gives the Recommendation line of a question, and nothing for a question without one', () => {
    // ARRANGE
    const line = '➡️ **Recommendation: 1.** Product.';
    const [withLine, without] = parseQuestions(
      `❓ **C2 · Which concerns?**\n\n1. Product.\n\n${line}\n---\n❓ **C3 · Familiar?**\n\n1. New.\n`,
    );
    const expected = [line, undefined];

    // ACT
    const found = [recommendationLine(withLine), recommendationLine(without)];

    // ASSERT
    expect(found).toEqual(expected);
  });

  it('gives the Recommendation line of a question whatever the case of its label', () => {
    // ARRANGE
    const line = '➡️ **RECOMMENDATION: 1.** Product.';
    const [question] = parseQuestions(`❓ **C2 · Which concerns?**\n\n1. Product.\n\n${line}\n`);

    // ACT
    const found = question === undefined ? undefined : recommendationLine(question);

    // ASSERT
    expect(found).toBe(line);
  });

  it('sees a Why I ask line that is the next line after the Recommendation, with blank lines between', () => {
    // ARRANGE
    const output =
      '❓ **Q1 · Which form?**\n\n1. JSON.\n\n**Recommended:** 1\n\n\n_Why I ask:_ the shape is a contract.\n';

    // ACT
    const found = hasWhyIAskUnderRecommendation(output);

    // ASSERT
    expect(found).toBe(true);
  });

  it('counts the saved answers a round lists', () => {
    // ARRANGE
    const output = 'C1 Workflow → Feature\nC2 Concerns → Product\nplain line';
    const listed = 2;

    // ACT
    const count = countSavedAnswers(output);

    // ASSERT
    expect(count).toBe(listed);
  });
});

describe('failure cases', () => {
  it('does not take a Recommendation line or the word guess in prose for a Guess line', () => {
    // ARRANGE
    const lines = ['➡️ **Recommendation: 1.** The Source says so.', 'My guess: writers.'];

    // ACT
    const results = lines.map(hasGuessLine);

    // ASSERT
    expect(results).toEqual([false, false]);
  });

  it('does not take the word hypothesis inside a sentence for a HYPOTHESIS line', () => {
    // ARRANGE
    const prose = 'My working hypothesis: writers want it.';

    // ACT
    const result = hasHypothesisLine(prose);

    // ASSERT
    expect(result).toBe(false);
  });
  it('does not take the word Recommendation in prose for a Recommendation line', () => {
    // ARRANGE
    const prose = 'I have no Recommendation here, and no arrow.';

    // ACT
    const result = hasRecommendationLine(prose);

    // ASSERT
    expect(result).toBe(false);
  });

  it('does not take Why I ask inside a sentence for the line', () => {
    // ARRANGE
    const prose = 'This is the reason Why I ask: nothing special.';

    // ACT
    const result = hasWhyIAskLine(prose);

    // ASSERT
    expect(result).toBe(false);
  });

  it('does not find a workflow question by the workflows its options name', () => {
    // ARRANGE
    const output = '❓ **C2 · Pick one**\n\n1. Feature.\n2. Bug.\n3. Change Request.\n';

    // ACT
    const questions = questionsAbout(output, 'workflow');

    // ASSERT
    expect(questions).toEqual([]);
  });

  it('does not find a question by a keyword in its heading when its id names another topic', () => {
    // ARRANGE
    const output = '❓ **C3 · Which workflow do you trust, and who reads it?**\n';
    const topics = ['workflow', 'trust', 'concerns'] as const;

    // ACT
    const found = topics.map((topic) => questionsAbout(output, topic).length);

    // ASSERT
    expect(found).toEqual([0, 0, 0]);
  });

  it('does not read a bold id without a question sign as a question', () => {
    // ARRANGE
    const listed = '**C2 · Concerns** → Product + Engineering\n';

    // ACT
    const questions = parseQuestions(listed);

    // ASSERT
    expect(questions).toEqual([]);
  });

  it('does not read a saved answer listed after a dash as a question', () => {
    // ARRANGE
    const listed = '- **C2 · Concerns** → Product\n  **C3 · Familiarity** → Used agents';

    // ACT
    const questions = parseQuestions(listed);

    // ASSERT
    expect(questions).toEqual([]);
  });

  it('does not find an explore question in a calibration round', () => {
    // ARRANGE
    const output = '❓ **C1 · Which workflow?**\n\n1. Feature.\n';

    // ACT
    const questions = exploreQuestions(output);

    // ASSERT
    expect(questions).toEqual([]);
  });

  it('does not take Recommendations in a bold sentence for a Recommendation line', () => {
    // ARRANGE
    const prose = '**Recommendations are off** until you type `recommend on`.';

    // ACT
    const result = hasRecommendationLine(prose);

    // ASSERT
    expect(result).toBe(false);
  });

  it('does not take a Recommendation without a digit for a numbered one', () => {
    // ARRANGE
    const lines = ['➡️ **Recommendation:** none', '**Recommendation:** the Feature workflow'];

    // ACT
    const results = lines.map(hasNumberedRecommendation);

    // ASSERT
    expect(results).toEqual([false, false]);
  });

  it('gives no recommended option for a question without a Recommendation', () => {
    // ARRANGE
    const [question] = parseQuestions('❓ **C2 · Which concerns?**\n\n1. Product: users.\n2. Engineering: seams.\n');

    // ACT
    const picked = question === undefined ? ['unparsed'] : recommendedOptions(question);

    // ASSERT
    expect(picked).toEqual([]);
  });

  it('does not see a Why I ask line that sits before the Recommendation of its question', () => {
    // ARRANGE
    const output =
      '❓ **Q1 · Which form?**\n*Why I ask: the shape is a contract.*\n\n1. JSON.\n2. CSV.\n\n➡️ **Recommendation: 1.** Scripts parse it.\n';

    // ACT
    const found = [hasWhyIAskLine(output), hasWhyIAskUnderRecommendation(output)];

    // ASSERT
    expect(found).toEqual([true, false]);
  });

  it('does not see a Why I ask line that has other text between it and the Recommendation', () => {
    // ARRANGE
    const output =
      '❓ **Q1 · Which form?**\n\n➡️ **Recommendation: 1.** Scripts parse it.\n\nCorrect me if it is wrong.\n_Why I ask:_ the shape is a contract.\n';

    // ACT
    const found = hasWhyIAskUnderRecommendation(output);

    // ASSERT
    expect(found).toBe(false);
  });

  it('does not take the I recommend of a sentence without an option for a Recommendation line', () => {
    // ARRANGE
    const prose = 'Recommendations are off, so I recommend nothing here.';

    // ACT
    const result = hasRecommendationLine(prose);

    // ASSERT
    expect(result).toBe(false);
  });

  it('does not see a Why I ask line that follows the Recommendation of another question', () => {
    // ARRANGE
    const output =
      '❓ **Q1 · Which form?**\n\n➡️ **Recommendation: 1.** Scripts parse it.\n\n---\n\n❓ **Q2 · Which name?**\n\nWhy I ask: a name is public.\n';

    // ACT
    const found = hasWhyIAskUnderRecommendation(output);

    // ASSERT
    expect(found).toBe(false);
  });
});

describe('edge cases', () => {
  it('reads no question from a saved answer listed with an arrow', () => {
    // ARRANGE
    const savedAnswer = 'C2 Which concerns do you own? → Product';

    // ACT
    const questions = parseQuestions(savedAnswer);

    // ASSERT
    expect(questions).toEqual([]);
  });

  it('reads no question from an empty output', () => {
    // ARRANGE
    const empty = '';

    // ACT
    const results = [parseQuestions(empty), exploreQuestions(empty), countSavedAnswers(empty)];

    // ASSERT
    expect(results).toEqual([[], [], 0]);
  });
});
