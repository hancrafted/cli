import { observe, planPacks, planSync } from '@hancrafted/adr/contract';
import type { AbsolutePath, AssetId, Assets, Fs } from '@hancrafted/kernel';
import type { PackSource } from '../detect/facts.types.ts';
import type { AdrSyncRecords, Bundle } from './plan.types.ts';

const ASSETS = 'packages/init/assets';
const GRADER_KIT_ASSETS = `${ASSETS}/grader-kit/`;
const KIT_SUFFIX = '.asset';
const AGENT_DOCS = ['issue-tracker', 'triage-labels', 'domain', 'grilling-voice'] as const;

const assetOf = (relative: string): AssetId => `${ASSETS}/${relative}` as AssetId;

interface RecordsRequest {
  assets: Assets;
  fs: Fs;
  cwd: AbsolutePath;
  chosenPacks: readonly string[];
}

function everyRecordAdrSyncMayTouch({ assets, fs, cwd, chosenPacks }: RecordsRequest): AdrSyncRecords {
  const ids = [...optionalPacks(assets).map(({ id }) => id), ...chosenPacks];
  const every = planPacks(assets, ids, { unreleased: true }).desired;
  const removed = planSync(every, observe(fs, cwd, every)).changes.flatMap((change) =>
    change.kind === 'delete' || change.kind === 'unlink' ? [change.path] : [],
  );
  return {
    paths: [
      ...new Set([
        ...[...every.files, ...every.seeds, ...every.links].map(({ path }) => path),
        ...every.unscopedLinks,
        ...removed,
      ]),
    ],
    domains: [...Object.keys(every.domains), ...every.droppedDomains],
  };
}

const ADR_SYNC_RECORDS: Readonly<Record<PackSource, (request: RecordsRequest) => AdrSyncRecords>> = {
  binary: () => ({ paths: [], domains: [] }),
  repository: everyRecordAdrSyncMayTouch,
};

export function loadBundle(
  { assets, fs }: { assets: Assets; fs: Fs },
  cwd: AbsolutePath,
  { chosenPacks, packSource }: { chosenPacks: readonly string[]; packSource: PackSource },
): Bundle {
  const agentDocs = Object.fromEntries(
    AGENT_DOCS.map((name) => [`docs/agents/${name}.md`, assets.text(assetOf(`agent-docs/${name}.md`))]),
  );
  const graderKit = Object.fromEntries(
    assets
      .list(GRADER_KIT_ASSETS)
      .map((id) => [id.slice(GRADER_KIT_ASSETS.length, -KIT_SUFFIX.length), assets.text(id)]),
  );
  return {
    packs: planPacks(assets, chosenPacks, { unreleased: packSource === 'repository' }),
    adrSyncRecords: ADR_SYNC_RECORDS[packSource]({ assets, fs, cwd, chosenPacks }),
    agentDocs,
    graderKit,
    skillsLock: assets.text(assetOf('skills-lock.json')),
  };
}

export function optionalPacks(assets: Assets): readonly { id: string; label: string }[] {
  return planPacks(assets, []).optional;
}
