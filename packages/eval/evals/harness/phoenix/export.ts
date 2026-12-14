import path from 'node:path';
import { resultsFolder } from '../results-folder.ts';
import { parseExportArgs } from './export-args.pure.ts';
import { PHOENIX_URL } from './loopback.pure.ts';
import { replayToPhoenix } from './replay.ts';

const repoRoot = path.resolve(import.meta.dirname, '../../..');

async function main(): Promise<void> {
  const { skill, run } = parseExportArgs(process.argv.slice(2));
  const results = resultsFolder(path.join(repoRoot, 'evals/skills', skill));
  const stored = run === undefined ? results.latestRun() : results.run(run);
  const sent = await replayToPhoenix({ spans: stored.readTraces(), project: skill });
  console.log(`${sent} spans of run ${stored.runId} sent to Phoenix project "${skill}" (${PHOENIX_URL})`);
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
