import { writeFiles } from '../../../acceptance/hancrafted.ts';
import { addTools, editText, withHooksOf, withTools } from '../../../acceptance/repository.ts';

const VISION = 'docs/vision/product.md';
const GUIDE = 'AGENTS.md';

const claudeCode = (agentType: string) => withHooksOf('.claude/settings.json', 'SubagentStart', agentType);
const copilot = (agentType: string) => withHooksOf('.github/hooks/subagent-context.json', 'subagentStart', agentType);

const withVisionOf = (characters: number) =>
  withTools((project) => editText(project, VISION, (text) => text.padEnd(characters, 'z')));

const withGuideOf = (bytes: number) =>
  withTools((project) => editText(project, GUIDE, (text) => text + 'z'.repeat(bytes - Buffer.byteLength(text))));

const setups = {
  'the tools of this repository': addTools,
  'GitHub Copilot gives no subagent the product vision': withTools((project) =>
    editText(project, '.github/hooks/subagent-context.json', (text) => text.replace(' product ', ' ')),
  ),
  'a new principle has a description of 10000 characters': withTools((project) =>
    writeFiles(project, {
      'skills/principles/principle-zebra/SKILL.md': `---\nname: principle-zebra\ndescription: ${'z'.repeat(10_000)}\n---\n`,
    }),
  ),
  'the product vision has 10000 characters': withVisionOf(10_000),
  'the product vision has 10001 characters': withVisionOf(10_001),
  'the guide has 23999 bytes': withGuideOf(23_999),
  'the guide has 24000 bytes': withGuideOf(24_000),
  'hooks.sh starts what Claude Code starts for a subagent Explore': claudeCode('Explore'),
  'hooks.sh starts what Claude Code starts for a subagent Plan': claudeCode('Plan'),
  'hooks.sh starts what Claude Code starts for a subagent general-purpose': claudeCode('general-purpose'),
  'hooks.sh starts what GitHub Copilot starts for a subagent explore': copilot('explore'),
  'hooks.sh starts what GitHub Copilot starts for a subagent general-purpose': copilot('general-purpose'),
};

export const support = { setups };
