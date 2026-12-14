import { observe, planPacks, planSync } from '@hancrafted/adr/contract';
import type { AbsolutePath, AssetId, Assets, Fs } from '@hancrafted/kernel';
import type { Bundle } from './plan.types.ts';

const ASSETS = 'packages/init/assets';
const GRADER_KIT_ASSETS = `${ASSETS}/grader-kit/`;
const KIT_SUFFIX = '.asset';
const AGENT_DOCS = ['issue-tracker', 'triage-labels', 'domain', 'grilling-voice'] as const;

const assetOf = (relative: string): AssetId => `${ASSETS}/${relative}` as AssetId;

export function loadBundle(
  { assets, fs }: { assets: Assets; fs: Fs },
  cwd: AbsolutePath,
  chosen: readonly string[],
): Bundle {
  const agentDocs = Object.fromEntries(
    AGENT_DOCS.map((name) => [`docs/agents/${name}.md`, assets.text(assetOf(`agent-docs/${name}.md`))]),
  );
  const graderKit = Object.fromEntries(
    assets
      .list(GRADER_KIT_ASSETS)
      .map((id) => [id.slice(GRADER_KIT_ASSETS.length, -KIT_SUFFIX.length), assets.text(id)]),
  );
  const packs = planPacks(assets, chosen);
  return {
    packs,
    adrSync: planSync(packs.desired, observe(fs, cwd, packs.desired)),
    agentDocs,
    graderKit,
    skillsLock: assets.text(assetOf('skills-lock.json')),
  };
}

export function optionalPacks(assets: Assets): readonly { id: string; label: string }[] {
  return planPacks(assets, []).optional;
}
