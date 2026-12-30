import type { Lease } from '@hancrafted/kernel';
import { isRecord } from '../guards.pure.ts';

export interface RunContext {
  readonly repo: string;
  readonly skillFolder: string;
  readonly ref: string;
  readonly runId: string;
  readonly receiverPort: number;
  readonly regradeFrom?: string;
  readonly traceContent?: boolean;
  readonly judgeAgent?: string;
  readonly self: readonly string[];
}

export interface CallContext {
  readonly vars?: Record<string, unknown>;
  readonly traceparent?: string;
  readonly test?: { readonly metadata?: { readonly id?: string } };
}

export interface ProviderOptions {
  readonly config?: unknown;
  readonly label?: string;
}

export interface ProviderCall {
  readonly run: RunContext;
  readonly options: ProviderOptions;
  readonly prompt: string;
  readonly context: CallContext;
  readonly occurrence: number;
}

export interface LeasedCall<Call> {
  readonly call: Call;
  readonly leaseEnvironment: Lease['environment'];
}

export interface JudgeCall {
  readonly options: ProviderOptions;
  readonly prompt: string;
}

export interface PromptfooMeasures {
  readonly tokenUsage?: {
    readonly prompt: number;
    readonly completion: number;
    readonly total: number;
    readonly numRequests: number;
    readonly completionDetails?: { readonly cacheReadInputTokens: number };
  };
  readonly cost?: number;
}

export type ProviderResult =
  | (PromptfooMeasures & { readonly output: string; readonly metadata?: object; readonly error?: string })
  | { readonly error: string };

const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const isOptionalText = (value: unknown): boolean => value === undefined || typeof value === 'string';

const hasTextFields = (value: Record<string, unknown>): boolean =>
  ['repo', 'skillFolder', 'ref', 'runId'].every((name) => typeof value[name] === 'string');

const hasOptionalTextFields = (value: Record<string, unknown>): boolean =>
  ['regradeFrom', 'judgeAgent'].every((name) => isOptionalText(value[name]));

function isRunContext(value: unknown): value is RunContext {
  return (
    isRecord(value) &&
    hasTextFields(value) &&
    Number.isInteger(value.receiverPort) &&
    hasOptionalTextFields(value) &&
    (value.traceContent === undefined || typeof value.traceContent === 'boolean') &&
    isTextList(value.self)
  );
}

const isOptions = (value: unknown): value is ProviderOptions => isRecord(value) && isOptionalText(value.label);

function parseJson(text: string, what: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${what} is not JSON: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
}

function callContextOf(value: Record<string, unknown>): CallContext {
  const metadata = isRecord(value.test) && isRecord(value.test.metadata) ? value.test.metadata : {};
  return {
    ...(isRecord(value.vars) ? { vars: value.vars } : {}),
    ...(typeof value.traceparent === 'string' ? { traceparent: value.traceparent } : {}),
    test: { metadata: typeof metadata.id === 'string' ? { id: metadata.id } : {} },
  };
}

export function parseProviderCall(text: string): ProviderCall {
  const value = parseJson(text, 'the provider call');
  if (
    !isRecord(value) ||
    !isRunContext(value.run) ||
    !isOptions(value.options) ||
    typeof value.prompt !== 'string' ||
    !isRecord(value.context) ||
    typeof value.occurrence !== 'number'
  ) {
    throw new Error('the provider call needs run, options, prompt, context and occurrence');
  }
  return {
    run: value.run,
    options: value.options,
    prompt: value.prompt,
    context: callContextOf(value.context),
    occurrence: value.occurrence,
  };
}

export function parseJudgeCall(text: string): JudgeCall {
  const value = parseJson(text, 'the judge call');
  if (!isRecord(value) || !isOptions(value.options) || typeof value.prompt !== 'string') {
    throw new Error('the judge call needs options and prompt');
  }
  return { options: value.options, prompt: value.prompt };
}
