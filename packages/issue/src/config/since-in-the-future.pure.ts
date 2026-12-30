import type { TriageConfig } from './config.types.ts';

export const sinceInTheFuture = ({ parts }: TriageConfig, now: string): readonly string[] =>
  Object.entries(parts).flatMap(([part, { since }]) =>
    since === undefined || Date.parse(since) <= Date.parse(now)
      ? []
      : [`parts.${part}.since: ${since} is in the future, because it is now ${now} in UTC`],
  );
