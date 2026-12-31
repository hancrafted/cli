const MAXIMUM_TIMEOUT_SCALE = 100;

declare const process: { env: Record<string, string | undefined> };

const { env } = process;

function timeoutScaleFrom(value: string | undefined): number {
  const scale = value === undefined || value.trim() === '' ? Number.NaN : Number(value);
  if (!Number.isFinite(scale) || scale < 1) return 1;
  return Math.min(scale, MAXIMUM_TIMEOUT_SCALE);
}

export const timeoutScale = timeoutScaleFrom(env.HANCRAFTED_TIMEOUT_SCALE);
