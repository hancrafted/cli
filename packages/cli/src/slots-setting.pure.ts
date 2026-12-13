export type SlotsSetting = 'on' | 'off';

type Variables = Readonly<Record<string, string | undefined>>;

const isSetting = (value: unknown): value is SlotsSetting => value === 'on' || value === 'off';

export function slotsSettingOf(config: unknown): SlotsSetting | undefined {
  if (typeof config !== 'object' || config === null || Array.isArray(config)) return undefined;
  const { slots } = config as Record<string, unknown>;
  if (typeof slots === 'boolean') return slots ? 'on' : 'off';
  return isSetting(slots) ? slots : undefined;
}

export function slotsEnabled(variables: Variables, configured: SlotsSetting | undefined, platform: string): boolean {
  if (platform === 'win32') return false;
  const forced = variables.HANCRAFTED_SLOTS;
  if (isSetting(forced)) return forced === 'on';
  if (variables.CI) return false;
  return configured === 'on';
}

export function slotCapacity(variables: Variables, cores: number): number {
  const requested = Number(variables.HANCRAFTED_CPU_SLOTS);
  return Number.isInteger(requested) && requested > 0 ? requested : Math.max(cores - 1, 1);
}
