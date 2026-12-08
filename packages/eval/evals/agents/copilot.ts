import path from 'node:path';
import type { Agent } from '../core/types.ts';
import { createCliAgent, type AgentOptions, type CliSpec } from './cli-agent.ts';
import { copilotTraceArgs } from './tracing.ts';

const SCOPED_TOOLS = ['shell(bash)', 'shell(git:*)', 'shell(ls:*)', 'shell(cat:*)', 'shell(mkdir:*)', 'shell(date:*)'];
const WRITABLE_FOLDERS = ['.scratch', 'docs'];

export const copilotSpec: CliSpec = {
  cli: 'copilot',
  binaryName: 'copilot',
  skillDir: '.github/skills',
  args: ({ message, runId, root, model }) => [
    '-p',
    message,
    '--silent',
    '--no-ask-user',
    '--trust-folder',
    '--session-id',
    runId,
    ...SCOPED_TOOLS.map((tool) => `--allow-tool=${tool}`),
    ...WRITABLE_FOLDERS.map((folder) => `--allow-tool=write(${path.join(root, folder)})`),
    ...(model === undefined ? [] : ['--model', model]),
  ],
  parse: (stdout) => ({ output: stdout.trim(), toolCalls: [] }),
  traceArgs: copilotTraceArgs,
};

export const copilotAgent = (options: AgentOptions): Agent => createCliAgent(copilotSpec, options);
