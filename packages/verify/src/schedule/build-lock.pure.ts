import type { EpochMilliseconds } from '@hancrafted/kernel';

import { isRecord, parseJson } from '../lib/json.pure.ts';
import type { Step } from '../plan/plan.types.ts';
import { ownerGone } from '../snapshot/snapshot.pure.ts';
import type { Announcement, BuildLockHolder, BuildLockVerdict, HolderNow, Observed } from './build-lock.types.ts';

const GENERATION_NAME = /^\d+$/;
const STAGING_PREFIX = 'staging.';
const STAGING_LITTER_MILLISECONDS = 60_000;
const FOLDER_NAME_LENGTH = 32;
const REANNOUNCE_MILLISECONDS = 300_000;

export const HOLDER_FILE = 'holder.json';
export const RELEASED_FILE = 'released';

export const writesOutputs = (phase: readonly Step[]): boolean => phase.some((step) => (step.outputs?.length ?? 0) > 0);

export const outputSteps = (phase: readonly Step[]): string[] =>
  phase.filter((step) => (step.outputs?.length ?? 0) > 0).map((step) => step.name);

export const lockFolderName = (rootDigest: string): string => rootDigest.slice(0, FOLDER_NAME_LENGTH);

export const stagingName = (token: string): string => `${STAGING_PREFIX}${token}`;

export function topGeneration(names: readonly string[]): number | undefined {
  const numbers = names.filter((name) => GENERATION_NAME.test(name)).map(Number);
  return numbers.length === 0 ? undefined : Math.max(...numbers);
}

export function buildLockLitter(
  entry: { readonly name: string; readonly modifiedAt: EpochMilliseconds | undefined },
  holding: number,
  now: EpochMilliseconds,
): boolean {
  if (GENERATION_NAME.test(entry.name)) return Number(entry.name) < holding;
  const old = entry.modifiedAt !== undefined && now - entry.modifiedAt > STAGING_LITTER_MILLISECONDS;
  return entry.name.startsWith(STAGING_PREFIX) && old;
}

export const encodeHolder = (holder: BuildLockHolder): string => `${JSON.stringify(holder)}\n`;

const isText = (value: unknown): value is string => typeof value === 'string';

const isPid = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0;

const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);

export function parseHolder(text: string): BuildLockHolder | undefined {
  const parsed = parseJson(text);
  if (!isRecord(parsed)) return undefined;
  const { pid, startUtc, label, steps } = parsed;
  if (!isPid(pid) || !isText(label) || !isTextList(steps)) return undefined;
  return { pid, startUtc: isText(startUtc) ? startUtc : undefined, label, steps };
}

export function buildLockVerdict(
  holder: BuildLockHolder | undefined,
  now: HolderNow,
  ownPid: number,
): BuildLockVerdict {
  if (holder === undefined || holder.pid === ownPid) return 'free';
  return ownerGone({ pid: holder.pid, start: undefined, startUtc: holder.startUtc }, now) ? 'take-over' : 'wait';
}

export const laterGenerationExists = (names: readonly string[], holding: number): boolean =>
  (topGeneration(names) ?? holding) > holding;

function announcementDue(previous: Announcement | undefined, observed: Observed, now: EpochMilliseconds): boolean {
  if (previous === undefined || observed.verdict === 'take-over' || previous.top !== observed.top) return true;
  return observed.verdict === 'wait' && now - previous.at >= REANNOUNCE_MILLISECONDS;
}

export function nextAnnouncement(
  previous: Announcement | undefined,
  observed: Observed,
  now: EpochMilliseconds,
): { readonly due: boolean; readonly announcement: Announcement } {
  const due = announcementDue(previous, observed, now);
  return { due, announcement: { top: observed.top, at: due || previous === undefined ? now : previous.at } };
}

export function systemErrorCode(error: unknown): string | undefined {
  if (!isRecord(error)) return undefined;
  return isText(error.code) ? error.code : undefined;
}

const describeHolder = (holder: BuildLockHolder): string =>
  `pid ${holder.pid} (${[holder.label, ...holder.steps].join(' ')})`;

export const waitLine = (label: string, holder: BuildLockHolder, root: string): string =>
  `○ ${label}: waiting for ${describeHolder(holder)} to finish writing build outputs in ${root}`;

export const takeoverLine = (label: string, holder: BuildLockHolder, root: string): string =>
  `⚠ ${label}: ${describeHolder(holder)} held the build lock of ${root} and is gone; taking it over`;

export const unavailableLine = (label: string, code: string): string =>
  `⚠ ${label}: build lock unavailable (${code}); running without it`;

export const unreleasedLine = (label: string, code: string): string =>
  `⚠ ${label}: could not release the build lock (${code})`;

export const uncleanLine = (label: string, code: string): string =>
  `⚠ ${label}: could not clear old build lock folders (${code})`;
