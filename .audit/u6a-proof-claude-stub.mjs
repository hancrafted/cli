#!/usr/bin/env node
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '..');
const suite = path.join(repo, 'evals/skills/refine');
const args = process.argv.slice(2);
const prompt = args[args.indexOf('-p') + 1] ?? '';

if (args.includes('--output-format') && args[args.indexOf('--output-format') + 1] === 'text') {
  console.log(JSON.stringify({ pass: true, score: 1, reason: 'the scripted judge passes every output' }));
  process.exit(0);
}

const cases = readdirSync(path.join(suite, 'cases'))
  .filter((name) => name.endsWith('.json'))
  .flatMap((name) =>
    JSON.parse(readFileSync(path.join(suite, 'cases', name), 'utf8')).map((testCase) => ({
      id: testCase.metadata.id,
      source: testCase.vars.source,
      proof: path.join(suite, 'cases', name.replace(/\.json$/, ''), 'proof'),
    })),
  );
const wanted = readFileSync(path.join(import.meta.dirname, 'case-id'), 'utf8').trim();
const chosen = cases.find((testCase) => testCase.id === wanted);
if (chosen === undefined) {
  console.error(`no case ${wanted}: ${prompt}`);
  process.exit(3);
}
const entry = JSON.parse(readFileSync(path.join(chosen.proof, 'proof.json'), 'utf8'))[chosen.id];
const file = path.join(chosen.proof, entry.good);
const round = file.endsWith('.json') ? JSON.parse(readFileSync(file, 'utf8')) : { output: readFileSync(file, 'utf8') };
for (const [name, content] of Object.entries(round.metadata?.files ?? {})) {
  mkdirSync(path.dirname(name), { recursive: true });
  writeFileSync(name, content);
}
const calls = (round.metadata?.toolCalls ?? []).map((call, index) => ({
  type: 'assistant',
  message: { content: [{ type: 'tool_use', id: `t${index}`, name: call.name, input: call.input }] },
}));
for (const call of calls) console.log(JSON.stringify(call));
console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: round.output }));
