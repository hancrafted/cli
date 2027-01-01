import type { AbsolutePath, Io, Ports } from '@hancrafted/kernel';

import { inside } from '../absolute.pure.ts';
import { readRun } from '../promptfoo/results-reader.ts';
import { suiteFolderIn } from '../promptfoo/suite-folder.ts';
import { resultsFolder, type RunFolder } from '../results-folder.ts';
import type { Span } from '../run-rows.types.ts';
import type { ExportArgs } from './export-args.pure.ts';
import { PHOENIX_URL } from './loopback.pure.ts';
import { replayToPhoenix } from './replay.ts';
import { withRunContent } from './run-content.pure.ts';

function spansWithContent(fs: Ports['fs'], stored: RunFolder): Span[] {
  const spans = stored.readTraces();
  const hasRows = fs.kindOf(stored.promptfoo, true) === 'file';
  return hasRows ? withRunContent(spans, readRun(fs, stored.promptfoo).rows) : spans;
}

export async function exportRun(
  surroundings: {
    readonly fs: Ports['fs'];
    readonly io: Io;
    readonly cwd: AbsolutePath;
    readonly suiteFolders: readonly string[];
  },
  args: ExportArgs,
): Promise<void> {
  const { fs, cwd, suiteFolders } = surroundings;
  const repo = inside(cwd, args.repo ?? '.');
  const results = resultsFolder(fs, suiteFolderIn(fs, { repo, suiteFolders }, args.skill));
  const stored = args.run === undefined ? results.latestRun() : results.run(args.run);
  const sent = await replayToPhoenix({ spans: spansWithContent(fs, stored), project: args.skill });
  surroundings.io.out(
    `${sent} spans of run ${stored.runId} sent to Phoenix project "${args.skill}" (${PHOENIX_URL})\n`,
  );
}
