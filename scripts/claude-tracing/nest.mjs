import fs from 'node:fs';
const [log, T, P] = process.argv.slice(2);
const spans = [],
  logs = [];
let runTag = 0,
  protobuf = 0,
  protobufNames = 0,
  protobufInTrace = 0;
for (const line of fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean) : []) {
  const r = JSON.parse(line);
  const body = Buffer.from(r.hex, 'hex').toString('utf8');
  if (!body.startsWith('{')) {
    protobuf++;
    protobufNames += r.names.filter((n) => n !== 'claude_code.tracing').length;
    protobufInTrace += r.hex.split(T).length - 1;
    continue;
  }
  const j = JSON.parse(body);
  for (const rs of [...(j.resourceSpans ?? []), ...(j.resourceLogs ?? [])])
    if (rs.resource?.attributes?.some((a) => a.key === 'eval.run_id' && a.value.stringValue === 'probe')) runTag++;
  for (const rs of j.resourceSpans ?? []) for (const ss of rs.scopeSpans ?? []) spans.push(...ss.spans);
  for (const rl of j.resourceLogs ?? []) for (const sl of rl.scopeLogs ?? []) logs.push(...sl.logRecords);
}
const inTrace = spans.filter((s) => s.traceId === T).length;
const inter = spans.filter((s) => s.name === 'claude_code.interaction');
const under = inter.filter((s) => s.parentSpanId === P).length;
const names = {};
for (const s of spans) names[s.name] = (names[s.name] ?? 0) + 1;
console.log(
  `spans ${spans.length}; in run trace ${inTrace}; interactions ${inter.length}; under run span ${under}; logs ${logs.length} (in run trace ${logs.filter((l) => l.traceId === T).length}); resources tagged ${runTag}; ${JSON.stringify(names)}`,
);
if (protobuf > 0)
  console.log(`protobuf posts ${protobuf}; span names ${protobufNames}; run trace id hits ${protobufInTrace}`);
console.log(
  inter.length === 1 && under === 1 && inTrace === spans.length && spans.length > 0 ? 'NESTED' : 'NOT NESTED',
);
