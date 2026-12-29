export interface AgentSettings {
  readonly live: boolean;
  readonly claudeBinary?: string;
  readonly copilotBinary?: string;
  readonly antigravityBinary?: string;
  readonly codexBinary?: string;
  readonly judgeAgent?: string;
}
