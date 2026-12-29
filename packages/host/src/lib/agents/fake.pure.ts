import type { ArgsContext, CliSpec } from './agent-cli.types.ts';
import { parseClaudeStream } from './claude-stream.pure.ts';

const FAKE_CLI_NAME = 'fake-cli';

const NOTHING_TO_REACH = { state: [], frozen: [], hidden: [], hosts: [], signInHosts: [] };

const argsOf = (script: string, { message, sessionId }: ArgsContext): string[] => [
  '-c',
  script,
  FAKE_CLI_NAME,
  '-p',
  message,
  '--session-id',
  sessionId,
  '--output-format',
  'stream-json',
];

export const fakeSpec = (script: string): CliSpec => ({
  binaryName: 'bash',
  efforts: [],
  contextWindows: [],
  skillDir: '.claude/skills',
  toolCallsObserved: true,
  traceEnvironment: (_receiver, traceContent) => ({ FAKE_CLI_TRACE_CONTENT: traceContent ? '1' : '0' }),
  args: (context) => argsOf(script, context),
  parse: parseClaudeStream,
  isolated: { access: NOTHING_TO_REACH, environment: {}, args: (context) => argsOf(script, context) },
});
