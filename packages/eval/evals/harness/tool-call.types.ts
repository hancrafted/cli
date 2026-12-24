export interface ToolCall {
  readonly name: string;
  readonly input: unknown;
}

export interface SkillCall {
  readonly name: string;
  readonly is_error?: boolean;
}
