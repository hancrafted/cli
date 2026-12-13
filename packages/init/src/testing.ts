import type { AbsolutePath, Ports, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { apply } from './apply/apply.impure.ts';
import { planHarness } from './plan/plan-harness.impure.ts';
import type { Facts } from './detect/facts.types.ts';
import type { Action, Answers } from './plan/plan.types.ts';

export const GREENFIELD: Facts = {
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  commentString: '#',
  existing: [],
};

export const SILENT: ProcessResult = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

type Respond = (request: ProcessRequest) => ProcessResult | undefined;

export function recordingPorts<P extends Pick<Ports, 'proc'>>(
  real: P,
  calls: ProcessRequest[],
  respond: Respond = () => undefined,
): P {
  const run = async (request: ProcessRequest): Promise<ProcessResult> => {
    calls.push(request);
    return respond(request) ?? SILENT;
  };
  return { ...real, proc: { ...real.proc, run } };
}

interface HarnessRun {
  cwd: AbsolutePath;
  facts?: Facts;
  version?: string;
}

export async function runHarness(
  ports: Pick<Ports, 'assets' | 'fs' | 'proc' | 'machine'>,
  answers: Answers,
  { cwd, facts = GREENFIELD, version = '0.2.0' }: HarnessRun,
): Promise<{ actions: Action[]; notices: string[] }> {
  const actions = planHarness(ports, cwd, { answers, facts, version });
  const { notices } = await apply(actions, {
    ports,
    cwd,
    defaultBranch: facts.defaultBranch,
    interrupted: () => false,
    log: () => undefined,
  });
  return { actions, notices };
}
