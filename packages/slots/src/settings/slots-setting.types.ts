export type SlotsSetting = 'on' | 'off';

export interface SlotsChoice {
  readonly forced: string | undefined;
  readonly configured: SlotsSetting | undefined;
}
