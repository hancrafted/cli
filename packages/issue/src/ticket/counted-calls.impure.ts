import type { Ports, ProcessRequest, ProcessResult } from '@hancrafted/kernel';

const MOST_AT_ONE_TIME = 8;

type Calling = Pick<Ports['proc'], 'run'>;

interface CountedCalls {
  readonly proc: Calling;
  made(): number;
}

export function countedCalls(proc: Calling): CountedCalls {
  const waiting: (() => void)[] = [];
  let made = 0;
  let running = 0;
  const start = async (): Promise<void> => {
    if (running < MOST_AT_ONE_TIME) running += 1;
    else await new Promise<void>((resolve) => void waiting.push(resolve));
  };
  const end = (): void => {
    const next = waiting.shift();
    if (next === undefined) running -= 1;
    else next();
  };
  const run = async (request: ProcessRequest): Promise<ProcessResult> => {
    made += 1;
    await start();
    try {
      return await proc.run(request);
    } finally {
      end();
    }
  };
  return { proc: { run }, made: () => made };
}
