export const LIMIT_MINUTES = 10;

export const LIMIT_MILLISECONDS = LIMIT_MINUTES * 60_000;

const SECONDS_FOR_A_WRITE = 60;

export const tooLong = (spentMilliseconds: number): string | undefined =>
  spentMilliseconds > LIMIT_MILLISECONDS ? `longer than ${LIMIT_MINUTES} minutes` : undefined;

export const tooLateToWrite = (spentMilliseconds: number): string | undefined =>
  tooLong(spentMilliseconds) ??
  (spentMilliseconds > LIMIT_MILLISECONDS - SECONDS_FOR_A_WRITE * 1000
    ? `less than ${SECONDS_FOR_A_WRITE} seconds of the ${LIMIT_MINUTES} minutes were left to write`
    : undefined);
