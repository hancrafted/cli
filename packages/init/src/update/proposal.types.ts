import type { ConfigEdit, EditedConfig } from '../config/config-choices.types.ts';
import type { Label } from '../plan/plan.types.ts';
import type { Effect } from './effects.types.ts';
import type { LabelsStatus } from './labels.types.ts';
import type { Manifest } from './manifest.types.ts';
import type { Recorded } from './manifest.types.ts';
import type { Digest, Part, PartKey } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';
import type { Setup, ShippedPlan } from './setup.types.ts';
import type { FolderConflict } from './skill-install.types.ts';

export interface Proposal {
  readonly entries: Entry[];
  readonly effects: readonly Effect[];
  readonly folders: readonly FolderConflict[];
  readonly labels: readonly Label[];
  readonly labelsWanted: Digest | undefined;
  readonly labelsStatus: LabelsStatus;
  readonly manifest: Manifest;
  readonly manifestChanged: boolean;
  readonly notes: readonly string[];
  readonly textOf: (path: string) => string | undefined;
  readonly config: EditedConfig | undefined;
}

export interface JudgedSetup {
  readonly setup: Setup;
  readonly edits: readonly ConfigEdit[];
  readonly judged: (shipped: ShippedPlan) => Judged;
}

export interface Judged {
  readonly parts: Part[];
  readonly bases: Readonly<Record<PartKey, Recorded>>;
}
