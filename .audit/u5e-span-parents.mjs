import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = process.argv[2];
if (folder === undefined) {
  console.error('usage: node .audit/u5e-span-parents.mjs <results folder>');
  process.exit(2);
}

const { spans } = JSON.parse(readFileSync(join(folder, 'traces.json'), 'utf8'));
const { results } = JSON.parse(readFileSync(join(folder, 'promptfoo.json'), 'utf8'));
const rows = results.results;
const isCli = (span) => span.name.startsWith('claude_code.');
const providerLabel = rows[0].provider.label;
const providerSpans = spans.filter((span) => span.name === providerLabel);
const providerIds = new Set(providerSpans.map((span) => span.spanId));
const rowTraces = new Set(providerSpans.map((span) => span.traceId));

const perRow = providerSpans.map((provider) => {
  const inTrace = spans.filter((span) => span.traceId === provider.traceId && isCli(span));
  const interactions = inTrace.filter((span) => span.name === 'claude_code.interaction');
  const underRun = interactions.filter((span) => span.parentSpanId === provider.spanId);
  return { trace: provider.traceId, cliSpans: inTrace.length, interactions: interactions.length, underRun: underRun.length };
});

const strayCli = spans.filter((span) => isCli(span) && !rowTraces.has(span.traceId));
const interactionsElsewhere = spans.filter(
  (span) => span.name === 'claude_code.interaction' && !providerIds.has(span.parentSpanId),
);

console.log(['trace', 'cli_spans_in_row_trace', 'interactions', 'interactions_under_run_span'].join('\t'));
for (const row of perRow) console.log([row.trace, row.cliSpans, row.interactions, row.underRun].join('\t'));
const nested = perRow.filter((row) => row.interactions === 1 && row.underRun === 1).length;
console.log(`rows ${perRow.length}; nested ${nested}; cli spans outside row traces ${strayCli.length}; interactions not under a run span ${interactionsElsewhere.length}`);

const count = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const tokens = {};
for (const span of spans.filter((candidate) => candidate.name === 'claude_code.llm_request')) {
  const model = String(span.attributes.model ?? span.attributes['gen_ai.request.model']);
  const sum = (tokens[model] ??= { requests: 0, input: 0, output: 0, cacheRead: 0, cacheCreation: 0 });
  sum.requests += 1;
  sum.input += count(span.attributes['gen_ai.usage.input_tokens']);
  sum.output += count(span.attributes['gen_ai.usage.output_tokens']);
  sum.cacheRead += count(span.attributes['gen_ai.usage.cache_read.input_tokens']);
  sum.cacheCreation += count(span.attributes['gen_ai.usage.cache_write.input_tokens']);
}
console.log(['model', 'requests', 'input', 'output', 'cache_read', 'cache_creation'].join('\t'));
for (const [model, sum] of Object.entries(tokens)) {
  console.log([model, sum.requests, sum.input, sum.output, sum.cacheRead, sum.cacheCreation].join('\t'));
}
const latencies = rows.map((row) => row.latencyMs);
console.log(`row latency ms: sum ${latencies.reduce((a, b) => a + b, 0)}; max ${Math.max(...latencies)}; min ${Math.min(...latencies)}`);
