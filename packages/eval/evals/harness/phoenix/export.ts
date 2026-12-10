import path from 'node:path';
import { fileTraceStore, latestRunId } from '../traces/file-trace-store.ts';
import { parseExportArgs } from './export-args.pure.ts';
import { PHOENIX_URL } from './loopback.pure.ts';
import { replayToPhoenix } from './replay.ts';

const repoRoot = path.resolve(import.meta.dirname, '../../..');

async function main(): Promise<void> {
  const { skill, run } = parseExportArgs(process.argv.slice(2));
  const resultsRoot = path.join(repoRoot, 'evals/skills', skill, 'results');
  const runId = run ?? latestRunId(resultsRoot);
  const spans = await fileTraceStore(resultsRoot).read(runId);
  const sent = await replayToPhoenix({ spans, project: skill });
  console.log(`${sent} spans of run ${runId} sent to Phoenix project "${skill}" (${PHOENIX_URL})`);
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
