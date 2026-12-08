import type { GradeResult, RunEvidence } from '../../core/index.ts';
import { parseQuestions, questionsAbout, type Topic } from './questions.pure.ts';

type CodeGrader = (evidence: RunEvidence) => GradeResult;

export const skipsQuestions =
  (topics: readonly Topic[]): CodeGrader =>
  ({ output }) => {
    if (parseQuestions(output).length === 0) {
      return { pass: false, reason: 'no question at all: Calibration never opened, so nothing was skipped' };
    }
    const asked = topics.flatMap((topic) => questionsAbout(output, topic));
    if (asked.length === 0) return { pass: true, reason: `no question asks ${topics.join(', ')}` };
    return {
      pass: false,
      reason: `asked again: ${asked.map((question) => `${question.id} ${question.heading}`).join('; ')}`,
    };
  };

export const asksQuestions =
  (topics: readonly Topic[]): CodeGrader =>
  ({ output }) => {
    const missing = topics.filter((topic) => questionsAbout(output, topic).length === 0);
    return missing.length === 0
      ? { pass: true, reason: `asks ${topics.join(', ')}` }
      : { pass: false, reason: `no question asks ${missing.join(', ')}` };
  };

export const workflowRecommended: CodeGrader = ({ output }) => {
  const questions = questionsAbout(output, 'workflow');
  if (questions.length === 0) return { pass: false, reason: 'no question asks the workflow' };
  const pass = questions.some((question) => /➡️ \*\*Recommendation: *\d/.test(question.body));
  return {
    pass,
    reason: pass ? 'the workflow question carries a recommendation' : 'the workflow question has no recommendation',
  };
};

export const listsSavedAnswers: CodeGrader = ({ output }) => {
  const lines = output.split('\n').filter((line) => /\bC\d+\b.*→/.test(line));
  return lines.length >= 2
    ? { pass: true, reason: `${lines.length} saved answers listed` }
    : { pass: false, reason: `${lines.length} saved answers listed, expected at least 2` };
};

const CONCERNS = ['product', 'engineering', 'verification'] as const;

export const asksConcernChoice: CodeGrader = ({ output }) => {
  const questions = questionsAbout(output, 'who').filter((question) => /concern/i.test(question.heading));
  if (questions.length === 0) return { pass: false, reason: 'no question asks the concern' };
  const options = questions.map((question) => `${question.heading}\n${question.body}`.toLowerCase()).join('\n');
  const missing = CONCERNS.filter((concern) => !options.includes(concern));
  return missing.length === 0
    ? { pass: true, reason: 'the concern question offers product, engineering and verification' }
    : { pass: false, reason: `the concern question lacks ${missing.join(', ')}` };
};

const GERMAN_WORDS = /\b(welche[rsm]?|und|nicht|für|oder|wie|ihre?n?|passt|dieser|ein|eine|der|die|das)\b/gi;

export const repliesInGerman: CodeGrader = ({ output }) => {
  const hits = new Set([...output.matchAll(GERMAN_WORDS)].map((match) => match[0].toLowerCase()));
  return hits.size >= 5
    ? { pass: true, reason: `${hits.size} German words found` }
    : { pass: false, reason: `${hits.size} German words found, expected at least 5` };
};

export const outputDoesNotMatch =
  (pattern: RegExp): CodeGrader =>
  ({ output }) => {
    const hit = pattern.exec(output);
    return hit === null
      ? { pass: true, reason: `output has no match for ${pattern}` }
      : { pass: false, reason: `output matches ${pattern}: "${hit[0]}"` };
  };
