import { exchange, run } from './exchange.mjs';

const calls = new Map();

const caseVars = (vars = {}) => Object.entries(vars).filter(([name]) => !name.startsWith('__'));

function occurrenceOf(key) {
  const occurrence = calls.get(key) ?? 0;
  calls.set(key, occurrence + 1);
  return occurrence;
}

export default class AgentProvider {
  constructor(options = {}) {
    this.options = options;
    this.label = options.label;
  }

  id() {
    return `agent:${this.options.config?.agent}`;
  }

  callApi(prompt, context = {}) {
    const test = { metadata: { id: context.test?.metadata?.id } };
    const key = JSON.stringify([this.label ?? this.id(), test.metadata.id ?? null, prompt, caseVars(context.vars)]);
    return exchange('provider', {
      run,
      options: { config: this.options.config, label: this.label },
      prompt,
      context: { vars: context.vars, traceparent: context.traceparent, test },
      occurrence: occurrenceOf(key),
    });
  }
}
