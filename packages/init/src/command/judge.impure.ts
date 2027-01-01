import { join } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { placeholderBases } from '../plan/placeholder-bases.pure.ts';
import type { Action, Answers } from '../plan/plan.types.ts';
import { withoutSeedHosted } from '../plan/seed-hosts.pure.ts';
import { digester } from '../update/digest.pure.ts';
import { pathOf } from '../update/locator.pure.ts';
import type { Part } from '../update/part.types.ts';
import type { Proposal } from '../update/proposal.types.ts';
import { propose } from '../update/propose.impure.ts';
import { folderLines } from '../update/report.pure.ts';
import { conflictLines } from './conflict-lines.pure.ts';
import type { Judgement } from './judge.types.ts';
import type { Session } from './session.types.ts';

const at = (cwd: AbsolutePath, path: string): AbsolutePath => join(cwd, path) as AbsolutePath;

function obstructedPaths(parts: readonly Part[], fs: Fs, cwd: AbsolutePath): string[] {
  const paths = new Set(parts.map(({ locator }) => pathOf(locator)));
  return [...paths].filter((path) => {
    const kind = fs.kindOf(at(cwd, path), false);
    return kind === 'directory' || kind === 'other';
  });
}

function occupiedByCommands(actions: readonly Action[], fs: Fs, cwd: AbsolutePath): string[] {
  return actions.flatMap((action) =>
    action.kind !== 'runCommand'
      ? []
      : (action.writes ?? [])
          .filter((path) => fs.kindOf(at(cwd, path), false) !== undefined)
          .map((path) => `${path} exists and \`${action.command}\` would rewrite it`),
  );
}

const isDanglingSeed = ({ locator, policy }: Part, fs: Fs, cwd: AbsolutePath): boolean => {
  const path = at(cwd, pathOf(locator));
  return policy === 'seed' && fs.kindOf(path, false) === 'symlink' && fs.kindOf(path, true) === undefined;
};

const WRITES: ReadonlySet<string> = new Set(['create', 'replace', 'delete']);

function linkedPaths(proposal: Proposal, fs: Fs, cwd: AbsolutePath): string[] {
  const written = proposal.entries.filter(
    ({ part, decision }) => part.locator.kind !== 'link' && WRITES.has(decision.do),
  );
  const paths = new Set(written.map(({ part }) => pathOf(part.locator)));
  return [...paths].filter((path) => fs.kindOf(at(cwd, path), false) === 'symlink');
}

interface Obstacles {
  obstructed: string[];
  commandWrites: string[];
}

function conflictsOf(proposal: Proposal, found: Obstacles, project: { fs: Fs; cwd: AbsolutePath; keep: boolean }) {
  const { fs, cwd, keep } = project;
  return [
    ...found.obstructed.flatMap((path) => [`conflict obstructed ${path}`, `    ${path} exists and is not a file`]),
    ...(keep ? [] : found.commandWrites.map((line) => `conflict command ${line}`)),
    ...conflictLines(proposal.entries, proposal.textOf),
    ...proposal.folders.flatMap(folderLines),
    ...linkedPaths(proposal, fs, cwd).flatMap((path) => [
      `conflict linked ${path}`,
      `    ${path} is a symbolic link, and init does not write through a link; replace the link with the file it points to`,
    ]),
  ];
}

export async function judge(
  session: Session,
  { answers, keep }: { answers: Answers; keep: readonly string[] },
): Promise<Judgement> {
  const { ports, cwd } = session;
  const found: Obstacles = { obstructed: [], commandWrites: [] };
  const proposal = await propose({ kind: 'update', check: true, adopt: true, force: { kind: 'off' }, keep }, session, {
    setup: { answers, lines: [], rewrite: [] },
    judged: ({ parts, actions }) => {
      found.obstructed = obstructedPaths(parts, ports.fs, cwd);
      found.commandWrites = occupiedByCommands(actions, ports.fs, cwd);
      return {
        parts: withoutSeedHosted(parts, actions, (path) => ports.fs.kindOf(at(cwd, path), false) !== undefined).filter(
          (part) => !found.obstructed.includes(pathOf(part.locator)) && !isDanglingSeed(part, ports.fs, cwd),
        ),
        bases: placeholderBases(actions, digester(ports.hash)),
      };
    },
  });
  return { proposal, conflicts: conflictsOf(proposal, found, { fs: ports.fs, cwd, keep: keep.length > 0 }) };
}
