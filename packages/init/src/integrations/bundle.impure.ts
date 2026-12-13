import { planPacks } from '@hancrafted/adr/contract';
import type { AssetId, Assets } from '@hancrafted/kernel';
import type { Bundle } from '../plan/plan.types.ts';

const ASSETS = 'packages/init/assets';
const AGENT_DOCS = ['issue-tracker', 'triage-labels', 'domain', 'grilling-voice'] as const;

const assetOf = (relative: string): AssetId => `${ASSETS}/${relative}` as AssetId;

export function loadBundle(assets: Assets, packs: readonly string[]): Bundle {
  const agentDocs = Object.fromEntries(
    AGENT_DOCS.map((name) => [`docs/agents/${name}.md`, assets.text(assetOf(`agent-docs/${name}.md`))]),
  );
  return {
    packs: planPacks(assets, packs),
    agentDocs,
    skillsLock: assets.text(assetOf('skills-lock.json')),
  };
}

export function optionalPacks(assets: Assets): readonly { id: string; label: string }[] {
  return planPacks(assets, []).optional;
}
