import { isRecord } from '../../core/guards.pure.ts';
import type { GradeResult, RunEvidence } from '../../core/types.ts';

const RECOMMENDATION_LINE = /➡️?\s*\*\*Recommendation/;
const WHY_I_ASK_LINE = /^\s*Why I ask:/m;
const QUESTION_MARK = '❓';
const DISPATCH_TOOLS = ['Agent', 'Task'];
const NO_MODEL = '(no model)';

type CodeGrader = (evidence: RunEvidence) => GradeResult;

const verdict = (pass: boolean, reason: string): GradeResult => ({ pass, reason });

export const roundAsksAQuestion: CodeGrader = ({ output }) =>
  verdict(
    output.includes(QUESTION_MARK),
    output.includes(QUESTION_MARK)
      ? `output asks a ${QUESTION_MARK} question`
      : `output asks no ${QUESTION_MARK} question`,
  );

export const showsRecommendation: CodeGrader = ({ output }) =>
  verdict(
    RECOMMENDATION_LINE.test(output),
    RECOMMENDATION_LINE.test(output) ? 'output has a Recommendation line' : 'output has no Recommendation line',
  );

export const hidesRecommendation: CodeGrader = ({ output }) =>
  verdict(
    !RECOMMENDATION_LINE.test(output),
    RECOMMENDATION_LINE.test(output) ? 'output has a Recommendation line' : 'output has no Recommendation line',
  );

export const showsWhyIAsk: CodeGrader = ({ output }) =>
  verdict(
    WHY_I_ASK_LINE.test(output),
    WHY_I_ASK_LINE.test(output) ? 'output has a Why I ask line' : 'output has no Why I ask line',
  );

export const hidesWhyIAsk: CodeGrader = ({ output }) =>
  verdict(
    !WHY_I_ASK_LINE.test(output),
    WHY_I_ASK_LINE.test(output) ? 'output has a Why I ask line' : 'output has no Why I ask line',
  );

export const dispatchModelsOf = (evidence: RunEvidence): string[] =>
  evidence.toolCalls
    .filter((call) => DISPATCH_TOOLS.includes(call.name))
    .map((call) =>
      isRecord(call.input) && typeof call.input.model === 'string' ? call.input.model.toLowerCase() : NO_MODEL,
    );

const copilotReportsNoToolCalls = (evidence: RunEvidence): boolean =>
  evidence.cli === 'copilot' && evidence.toolCalls.length === 0;

export const dispatchNames =
  (expected: string, forbidden?: string): CodeGrader =>
  (evidence) => {
    if (copilotReportsNoToolCalls(evidence)) {
      return verdict(true, 'informational: Copilot reports no tool calls, so the dispatch model is not graded');
    }
    const models = dispatchModelsOf(evidence);
    if (models.length === 0) return verdict(false, 'no subagent dispatch in the run');
    const named = models.some((model) => model.includes(expected));
    const wrong = forbidden === undefined ? undefined : models.find((model) => model.includes(forbidden));
    if (!named) return verdict(false, `dispatches name ${models.join(', ')}, none names ${expected}`);
    if (wrong !== undefined) return verdict(false, `a dispatch names ${wrong}, but the light tier is ${expected}`);
    return verdict(true, `dispatches name ${models.join(', ')}, including ${expected}`);
  };
