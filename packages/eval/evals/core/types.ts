export const CLIS = ['claude', 'copilot'] as const;
export type Cli = (typeof CLIS)[number];

export interface ToolCall {
  readonly name: string;
  readonly input: unknown;
}

export interface RunEvidence {
  readonly runId: string;
  readonly cli: Cli;
  readonly output: string;
  readonly files: Readonly<Record<string, string>>;
  readonly toolCalls: readonly ToolCall[];
  readonly exitCode: number;
  readonly stderr: string;
}

export interface GradeResult {
  readonly pass: boolean;
  readonly reason: string;
}

export type Grader = (evidence: RunEvidence) => GradeResult | Promise<GradeResult>;

export interface Check {
  readonly id: string;
  readonly grader: Grader;
  readonly informational?: boolean;
}

export interface Case {
  readonly id: string;
  readonly phase: string;
  readonly source: string;
  readonly message?: string;
  readonly fixture?: string;
  readonly checks: readonly Check[];
}

export interface Suite {
  readonly id: string;
  readonly skill: string;
  readonly cases: readonly Case[];
}

export interface AgentRequest {
  readonly skill: string;
  readonly testCase: Case;
  readonly ref: string;
  readonly runId: string;
}

export interface Agent {
  readonly cli: Cli;
  run(request: AgentRequest): Promise<RunEvidence>;
}

export interface Selection {
  readonly suites: readonly string[];
  readonly cases: readonly string[];
  readonly clis: readonly Cli[];
}

export const isCli = (value: unknown): value is Cli => CLIS.some((cli) => cli === value);

export const messageOf = (skill: string, testCase: Case): string => testCase.message ?? `/${skill} ${testCase.source}`;
