import { existsSync, readFileSync } from 'node:fs';

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n/;
const [agentHarness, ...names] = process.argv.slice(2);

function textOf(name: string): string {
  const path = `docs/vision/${name}.md`;
  const text = existsSync(path) ? readFileSync(path, 'utf8').replace(FRONTMATTER, '').trim() : '';
  return text || `${path} is missing or empty, so you started without it. Say so in your answer.`;
}

const additionalContext = names.map(textOf).join('\n\n');
const hookSpecificOutput = { hookEventName: 'SubagentStart', additionalContext };
console.log(JSON.stringify(agentHarness === 'claude' ? { hookSpecificOutput } : { additionalContext }));
