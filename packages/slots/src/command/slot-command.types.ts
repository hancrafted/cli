import type { AbsolutePath } from '@hancrafted/kernel';

export interface SlotProfileChoice {
  readonly name: string;
  readonly numbers: string;
}

export type SlotChoices =
  | { readonly kind: 'broken'; readonly reason: string }
  | {
      readonly kind: 'usable';
      readonly values: Readonly<Record<string, unknown>>;
      readonly current: string;
      readonly profiles: readonly SlotProfileChoice[];
    };

export interface SlotCommandSettings {
  readonly status: () => readonly string[];
  readonly file: AbsolutePath;
  readonly choices: () => SlotChoices;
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
