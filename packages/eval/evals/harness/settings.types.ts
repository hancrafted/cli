export interface AgentSettings {
  readonly live: boolean;
  readonly claudeBinary?: string;
  readonly copilotBinary?: string;
  readonly judgeAgent?: string;
}
