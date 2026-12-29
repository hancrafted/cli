import { assetId } from '../absolute.pure.ts';
import { createCliAgent, type AgentOptions, type AgentPorts, type CliSpec } from '../cli-agent.ts';
import type { Agent } from '../ports.ts';
import { parseClaudeStream } from './claude-stream.pure.ts';

const FAKE_CLI_ASSET = assetId('packages/eval/assets/fake-cli.sh');

const FAKE_CLI_NAME = 'fake-cli';

export const fakeSpec = (script: string): CliSpec => ({
  binaryName: 'bash',
  efforts: [],
  contextWindows: [],
  binary: () => undefined,
  skillDir: '.claude/skills',
  toolCallsObserved: true,
  traceEnvironment: (_receiver, traceContent) => ({ FAKE_CLI_TRACE_CONTENT: traceContent ? '1' : '0' }),
  args: ({ message, sessionId }) => [
    '-c',
    script,
    FAKE_CLI_NAME,
    '-p',
    message,
    '--session-id',
    sessionId,
    '--output-format',
    'stream-json',
  ],
  parse: parseClaudeStream,
});

export const fakeAgent = (ports: AgentPorts, options: AgentOptions): Agent =>
  createCliAgent(fakeSpec(ports.assets.text(FAKE_CLI_ASSET)), ports, options);
