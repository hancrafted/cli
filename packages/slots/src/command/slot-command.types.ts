import type { EditConfig } from '@hancrafted/kernel';

import type { UserSettings } from '../settings/slot-profile.types.ts';

export interface SlotProfileChoice {
  readonly name: string;
  readonly numbers: string;
}

export interface SlotCommandSettings {
  readonly status: () => readonly string[];
  readonly userSettings: () => UserSettings;
  readonly editConfig: EditConfig;
  readonly override: string | undefined;
  readonly ask: (profiles: readonly SlotProfileChoice[], current: string) => Promise<string | undefined>;
}

export type SlotPreview = '--check' | '--dry-run';

export type SlotArgs = { readonly kind: 'status' } | { readonly kind: 'help' } | { readonly kind: 'usage' } | SlotInit;

export interface SlotInit {
  readonly kind: 'init';
  readonly profile: string | undefined;
  readonly preview: SlotPreview | undefined;
}
