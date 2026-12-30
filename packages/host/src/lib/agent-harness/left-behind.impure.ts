import type { AgentAnswer } from '@hancrafted/kernel';

interface Closing {
  close(): Promise<void>;
}

export async function leftBehindAfter(copy: Closing): Promise<Pick<AgentAnswer, 'leftBehind'>> {
  try {
    await copy.close();
    return {};
  } catch (error) {
    return { leftBehind: error instanceof Error ? error.message : String(error) };
  }
}
