import type { AbsolutePath, Io, Ports } from '@hancrafted/kernel';
import { inside } from '../absolute.pure.ts';
import { suiteFolderIn } from '../promptfoo/suite-folder.ts';
import { resultsFolder } from '../results-folder.ts';
import type { ExportArgs } from './export-args.pure.ts';
import { PHOENIX_URL } from './loopback.pure.ts';
import { replayToPhoenix } from './replay.ts';

export async function exportRun(
  surroundings: { readonly fs: Ports['fs']; readonly io: Io; readonly cwd: AbsolutePath },
  args: ExportArgs,
): Promise<void> {
  const repo = inside(surroundings.cwd, args.repo ?? '.');
  const results = resultsFolder(surroundings.fs, suiteFolderIn(surroundings.fs, repo, args.skill));
  const stored = args.run === undefined ? results.latestRun() : results.run(args.run);
  const sent = await replayToPhoenix({ spans: stored.readTraces(), project: args.skill });
  surroundings.io.out(
    `${sent} spans of run ${stored.runId} sent to Phoenix project "${args.skill}" (${PHOENIX_URL})\n`,
  );
}
