import type { CheckReport, CheckWorkshop, PreparedCommit, RepositoryCommit } from '@hancrafted/kernel';
import { blamesMachine } from './grade.pure.ts';
import type { Guard } from './workshop.types.ts';

async function preparedOnceMore(
  workshop: CheckWorkshop,
  place: RepositoryCommit,
  commands: readonly string[],
): Promise<PreparedCommit> {
  const first = await workshop.prepare(place, commands);
  if (first.problem === undefined) return first;
  await first.close();
  return workshop.prepare(place, commands);
}

function inTurn(prepared: PreparedCommit, { turns, waiting }: Guard): PreparedCommit {
  let turn: Promise<() => void> | undefined;
  let last: Promise<unknown> = Promise.resolve();
  const checked = async (script: string): Promise<CheckReport> => {
    turn ??= turns();
    await waiting.during(turn);
    const report = await prepared.check(script);
    return blamesMachine(report) ? prepared.check(script) : report;
  };
  return {
    ...prepared,
    check(script) {
      const report = last.then(() => checked(script));
      last = report.catch(() => undefined);
      return report;
    },
    async close() {
      try {
        await last;
        await prepared.close();
      } finally {
        (await turn)?.();
        turn = undefined;
      }
    },
  };
}

export const guardedWorkshop = (guard: Guard): CheckWorkshop => ({
  prepare: async (place, commands) => inTurn(await preparedOnceMore(guard.workshop, place, commands), guard),
});
