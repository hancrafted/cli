import type { Command } from '@hancrafted/kernel';

import { parseArgs, USAGE } from './command/args.pure.ts';
import { runSkippable, runVerify } from './command/verify-command.impure.ts';
import { runMutation } from './mutation/mutation.impure.ts';
import type { VerifyCommandSettings, VerifyPorts } from './schedule/schedule.types.ts';

export type { ProjectSettings, ReadAt, ReadSettings, SettingsAnswer } from './facts/project-settings.types.ts';
export { VERIFY_SECTION } from './plan/verify-section.pure.ts';
export type { VerifyCommandSettings, VerifyPorts } from './schedule/schedule.types.ts';

export function createVerifyCommand(ports: VerifyPorts, settings: VerifyCommandSettings): Command {
  const { readSettings, stepSizes, mayStamp = true, status = () => [] } = settings;
  return {
    name: 'verify',
    summary: 'Run the repository gate plans under CPU leases',
    run: async (argv, io, { root: cwd }) => {
      const args = parseArgs(argv);
      if (args.kind === 'usage') {
        io.err(`${USAGE}\n`);
        return 'invalidCall';
      }
      if (args.kind === 'help') {
        io.out(`${USAGE}\n`);
        return 'succeeded';
      }
      if (args.kind === 'status') {
        io.out(`${status().join('\n')}\n`);
        return 'succeeded';
      }
      const session = { ports, cwd, io, readSettings, stepSizes, mayStamp };
      if (args.kind === 'mutation') return runMutation(args.gate, { ...session, pool: ports.slots });
      if (args.kind === 'skippable') return runSkippable(args.name, session);
      return runVerify(args, session);
    },
  };
}
