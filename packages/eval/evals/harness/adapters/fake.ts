import path from 'node:path';
import { createCliAgent, type AgentOptions, type CliSpec } from '../cli-agent.ts';
import type { Agent } from '../ports.ts';
import { parseClaudeStream } from './claude-stream.pure.ts';

export const FAKE_CLI = path.join(import.meta.dirname, 'fake-cli.sh');

/** A stand-in CLI that speaks Claude's stream-json, so a run needs no subscription and no EVALS_LIVE. */
export const fakeSpec: CliSpec = {
  binaryName: 'bash',
  skillDir: '.claude/skills',
  toolCallsObserved: true,
  args: ({ message, sessionId }) => [
    FAKE_CLI,
    '-p',
    message,
    '--session-id',
    sessionId,
    '--output-format',
    'stream-json',
  ],
  parse: parseClaudeStream,
};

export const fakeAgent = (options: AgentOptions): Agent => createCliAgent(fakeSpec, options);
