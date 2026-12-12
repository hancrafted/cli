const SPEAKS_ON = 'REVIEW';

interface Assessment {
  module: string;
  state?: string;
  agentAction?: string;
  instruction?: unknown;
  evidence?: { value?: string };
  rule: { ruleId: string; intent: string };
}

interface AssessAnswer {
  path: string;
  now: string;
  result?: { error?: unknown; state?: string; modules?: Assessment[] };
}

/** The markdown file a PostToolUse payload names, in forward slashes, or undefined for anything else. */
export function hookFile(stdin: string): string | undefined {
  const payload = JSON.parse(stdin) as { tool_input?: { file_path?: unknown } } | null;
  const read = payload?.tool_input?.file_path;
  if (typeof read !== 'string' || read === '') return undefined;
  const file = read.split('\\').join('/');
  return file.toLowerCase().endsWith('.md') ? file : undefined;
}

function reviewNotice(answer: AssessAnswer, assessment: Assessment): string {
  const wentStale = assessment.evidence?.value ?? 'an instant it did not report';
  const lines = [`markdown-harness: ${answer.path} is past its stale_after under Module "${assessment.module}".`];
  if (typeof assessment.instruction === 'string') lines.push('', assessment.instruction);
  lines.push(
    '',
    `stale_after ${wentStale}, assessed at ${answer.now}. Rule "${assessment.rule.ruleId}": ${assessment.rule.intent}`,
  );
  return lines.join('\n');
}

function answeredModules(answer: AssessAnswer): Assessment[] | undefined {
  const { error, state, modules } = answer.result ?? {};
  if (error !== undefined || state === 'ungoverned') return undefined;
  if (!Array.isArray(modules) || modules.some((module) => typeof module.state !== 'string')) return undefined;
  return modules;
}

/** What an agent should be told about one `assess` answer, or undefined when nothing is worth saying. */
export function hookNotice(assessStdout: string): string | undefined {
  const answer = JSON.parse(assessStdout) as AssessAnswer;
  const notices = (answeredModules(answer) ?? [])
    .filter(({ agentAction }) => agentAction === SPEAKS_ON)
    .map((assessment) => reviewNotice(answer, assessment));
  return notices.length === 0 ? undefined : notices.join('\n\n');
}

/** The one line a PostToolUse hook prints to hand context to the agent. */
export function hookOutput(context: string): string {
  return `${JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: context } })}\n`;
}
