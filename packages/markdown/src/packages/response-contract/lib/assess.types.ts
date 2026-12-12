export type AgentAction = 'REVIEW' | 'PROCEED' | 'FIX_FILE';

export type PromptSource = 'rule' | 'module-wide';

export type AssessState = 'stale' | 'fresh' | 'unassessable' | 'unreadable' | 'ungoverned' | 'absent';

export interface WinningRule {
  ruleId: string;
  intent: string;
}

export interface AssessEvidence {
  field: string;
  value: string;
}

export type ModuleAssess = StaleFile | FreshFile | UnassessableFile | UnreadableFile | AbsentFile;

export type ModuleAssessment = ModuleAssess & { module: string };

export type AssessResult = AssessedFile | UngovernedFile;

export interface AssessedFile {
  modules: readonly ModuleAssessment[];
}

export interface StaleFile {
  agentAction: 'REVIEW';
  instruction?: string;
  state: 'stale';
  source?: PromptSource;
  evidence: AssessEvidence;
  rule: WinningRule;
}

export interface FreshFile {
  agentAction: 'PROCEED';
  instruction?: never;
  state: 'fresh';
  source?: never;
  evidence: AssessEvidence;
  rule: WinningRule;
}

export interface UnassessableFile {
  agentAction: 'FIX_FILE';
  instruction?: never;
  state: 'unassessable';
  source?: never;
  evidence?: never;
  rule: WinningRule;
}

export interface UnreadableFile {
  agentAction: 'FIX_FILE';
  instruction?: never;
  state: 'unreadable';
  source?: never;
  evidence?: never;
  rule: WinningRule;
}

export interface UngovernedFile {
  agentAction: 'PROCEED';
  instruction?: never;
  state: 'ungoverned';
  source?: never;
  evidence?: never;
  rule?: never;
  modules?: never;
}

export interface AbsentFile {
  agentAction: 'PROCEED';
  instruction?: never;
  state: 'absent';
  source?: never;
  evidence?: never;
  rule: WinningRule;
}
