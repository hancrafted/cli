import type { Grader } from '../../../../harness/graders/grader.types.ts';
import { notGraded, type Verdict, verdict } from '../../../../harness/graders/verdict.pure.ts';
import { isRecord } from '../../../../harness/guards.pure.ts';
import type { GraderContext } from '../../../../harness/metadata.pure.ts';

const DISPATCH_TOOLS = ['Agent', 'Task'];
const NO_MODEL = '(no model)';

const modelsOf = (toolCalls: readonly { name: string; input: unknown }[]): string[] =>
  toolCalls
    .filter((call) => DISPATCH_TOOLS.includes(call.name))
    .map((call) =>
      isRecord(call.input) && typeof call.input.model === 'string' ? call.input.model.toLowerCase() : NO_MODEL,
    );

function judge(models: readonly string[], expected: string, forbidden: string | undefined): Verdict {
  if (models.length === 0) return verdict(false, 'no subagent dispatch in the run');
  if (forbidden !== undefined && models.includes(NO_MODEL)) {
    return verdict(false, `a dispatch names no model, so it inherits the main model, not ${expected}`);
  }
  if (!models.some((model) => model.includes(expected))) {
    return verdict(false, `dispatches name ${models.join(', ')}, none names ${expected}`);
  }
  const wrong = forbidden === undefined ? undefined : models.find((model) => model.includes(forbidden));
  if (wrong !== undefined) return verdict(false, `a dispatch names ${wrong}, but the light tier is ${expected}`);
  return verdict(true, `dispatches name ${models.join(', ')}, including ${expected}`);
}

const optionalText = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

function gradeRun(metadata: GraderContext['metadata'], expected: string, forbidden: string | undefined): Verdict {
  if (metadata?.toolCalls === undefined) return verdict(false, 'the run left no metadata with tool calls to read');
  if (metadata.toolCallsObserved === false) {
    return notGraded('tool calls are not observable on this CLI');
  }
  return judge(modelsOf(metadata.toolCalls), expected.toLowerCase(), forbidden);
}

/** Config: `expected`, a model name some dispatch must carry; `forbidden`, one no dispatch may carry. */
const grade: Grader = (_output, context) => {
  const expected = optionalText(context.config?.expected);
  if (expected === undefined || expected === '') {
    return verdict(false, 'the assertion needs config.expected, the model a dispatch must name');
  }
  return gradeRun(context.metadata, expected, optionalText(context.config?.forbidden));
};

export default grade;
