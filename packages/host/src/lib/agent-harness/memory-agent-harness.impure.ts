import type { AgentReply, AgentTask, AgentTraits } from '@hancrafted/kernel';
import type { MemoryAgentHarness, MemoryAgentSeed } from './memory-agent-harness.types.ts';

const SILENT: AgentReply = { output: '', exitCode: 0, stderr: '', timedOut: false, milliseconds: 0 };

const PLAIN_TRAITS: AgentTraits = {
  efforts: [],
  contextWindows: [],
  skillFolder: '.claude/skills',
  files: {},
  toolCallsObserved: true,
};

export function memoryAgentHarness(seed: MemoryAgentSeed = {}): MemoryAgentHarness {
  const tasks: AgentTask[] = [];
  return {
    traits: () => ({ ...PLAIN_TRAITS, ...seed.traits }),
    async run(task) {
      tasks.push(task);
      return { ...SILENT, toolCalls: [], ...(await seed.run?.(task)) };
    },
    ask: async (question) => ({ ...SILENT, ...seed.ask?.(question) }),
    tasks: () => tasks,
  };
}
