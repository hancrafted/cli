import { readFileSync } from 'node:fs';

const [hostHarness, ...parts] = process.argv.slice(2);
const guide = readFileSync('AGENTS.md', 'utf8');

function textOf(part: string): string {
  const [, text = ''] = guide.split(new RegExp(`<!-- ${part}:(?:start|end) -->`));
  return text.trim() || `AGENTS.md has no text in a ${part} block, so you started without it. Say so in your answer.`;
}

const additionalContext = parts.map(textOf).join('\n\n');
const hookSpecificOutput = { hookEventName: 'SubagentStart', additionalContext };
console.log(JSON.stringify(hostHarness === 'claude' ? { hookSpecificOutput } : { additionalContext }));
