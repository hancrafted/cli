const RUN_REFERENCE = /^(?:\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-)?([0-9a-f]{8})$/;

export const runIdFrom = (reference: string): string | undefined => RUN_REFERENCE.exec(reference)?.[1];

export const runIdOf = (name: string): string => name.slice(name.lastIndexOf('-') + 1);

export const folderName = (date: Date, runId: string): string =>
  `${date.toISOString().slice(0, 19).replaceAll(':', '-')}Z-${runId}`;
