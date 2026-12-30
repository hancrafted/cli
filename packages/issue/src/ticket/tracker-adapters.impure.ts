import type { TrackerKind } from '../config/config.types.ts';
import { githubTracker } from './github-tracker.impure.ts';
import type { MakeTracker } from './tracker.types.ts';

export const TRACKER_ADAPTERS: Readonly<Record<TrackerKind, MakeTracker>> = { github: githubTracker };
