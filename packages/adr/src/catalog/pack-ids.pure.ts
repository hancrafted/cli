export const PACK_IDS = ['core', 'hmod'] as const;

export type PackId = (typeof PACK_IDS)[number];

export const isPackId = (value: string): value is PackId => PACK_IDS.some((id) => id === value);
