import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { notGraded, type Verdict, verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { isRecord } from '../../../../../harness/guards.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';

const DISPATCH_TOOLS = ['Agent', 'Task'];
const NO_MODEL = '(no model)';

const optionalText = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

const modelsOf = (toolCalls: readonly { name: string; input: unknown }[]): string[] =>
  toolCalls
    .filter((call) => DISPATCH_TOOLS.includes(call.name))
    .map((call) =>
      isRecord(call.input) && typeof call.input.model === 'string' ? call.input.model.toLowerCase() : NO_MODEL,
    );

const NEEDS_EXPECTED = 'the assertion needs config.expected, the model a dispatch must name';
const NO_TOOL_CALLS = 'the run left no metadata with tool calls to read';
const NOT_OBSERVABLE = 'tool calls are not observable on this CLI';

interface Dispatches {
  readonly models: readonly string[];
  readonly expected: string;
  readonly inheritsMainModel: boolean;
  readonly namesExpected: boolean;
  readonly wrong: string | undefined;
}

function dispatchVerdict({ models, expected, inheritsMainModel, namesExpected, wrong }: Dispatches): Verdict {
  if (models.length === 0) return verdict(false, 'no subagent dispatch in the run');
  if (inheritsMainModel)
    return verdict(false, `a dispatch names no model, so it inherits the main model, not ${expected}`);
  if (!namesExpected) return verdict(false, `dispatches name ${models.join(', ')}, none names ${expected}`);
  if (wrong !== undefined) return verdict(false, `a dispatch names ${wrong}, but the light tier is ${expected}`);
  return verdict(true, `dispatches name ${models.join(', ')}, including ${expected}`);
}

const settingsOf = ({ config }: GraderContext) => ({
  expected: (optionalText(config?.expected) ?? '').toLowerCase(),
  forbidden: optionalText(config?.forbidden),
});

const toolCallsOf = ({ metadata }: GraderContext) => ({
  toolCalls: metadata?.toolCalls,
  observed: metadata?.toolCallsObserved !== false,
});

const wrongModel = (models: readonly string[], forbidden: string | undefined): string | undefined =>
  forbidden === undefined ? undefined : models.find((model) => model.includes(forbidden));

const grade: Grader = (_output, context) => {
  // SETUP
  const { expected, forbidden } = settingsOf(context);
  const { toolCalls, observed } = toolCallsOf(context);

  // CHECK
  const models = modelsOf(toolCalls ?? []);
  const inheritsMainModel = forbidden !== undefined && models.includes(NO_MODEL);
  const namesExpected = models.some((model) => model.includes(expected));
  const wrong = wrongModel(models, forbidden);

  // VERDICT
  if (expected === '') return verdict(false, NEEDS_EXPECTED);
  if (toolCalls === undefined) return verdict(false, NO_TOOL_CALLS);
  if (!observed) return notGraded(NOT_OBSERVABLE);
  return dispatchVerdict({ models, expected, inheritsMainModel, namesExpected, wrong });
};

export default grade;
