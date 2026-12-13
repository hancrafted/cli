const MAXIMUM_TIMEOUT_SCALE = 100;

export function timeoutScaleFrom(value: string | undefined): number {
  const scale = value === undefined || value.trim() === '' ? Number.NaN : Number(value);
  if (!Number.isFinite(scale) || scale < 1) return 1;
  return Math.min(scale, MAXIMUM_TIMEOUT_SCALE);
}

declare module 'vitest' {
  interface ProvidedContext {
    timeoutScale: number;
  }
}
