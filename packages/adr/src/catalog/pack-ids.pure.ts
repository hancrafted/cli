export const PACK_IDS = ['core', 'hmod', 'evl', 'hdoc'] as const;

export const isPackId = (value: string): value is (typeof PACK_IDS)[number] => PACK_IDS.some((id) => id === value);
