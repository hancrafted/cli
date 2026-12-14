import type { Desired } from '@hancrafted/adr/contract';
import type { Action, Integration } from '../plan/plan.types.ts';

const ARCHGATE_VERSION = '~0.62.0';

const ARCHGATE_DEP = `archgate@${ARCHGATE_VERSION}`;

const CONFIG_PATH = '.archgate/config.json';

const desiredActions = (desired: Desired): Action[] => [
  ...desired.files.map((file): Action => ({
    kind: 'writeFile',
    path: file.path,
    contents: file.text,
    overwrite: true,
  })),
  ...desired.seeds.map((file): Action => ({
    kind: 'writeFile',
    path: file.path,
    contents: file.text,
    overwrite: false,
  })),
  { kind: 'mergeJson', path: CONFIG_PATH, patch: { domains: desired.domains } },
  ...desired.links.map((link): Action => ({ kind: 'symlink', path: link.path, target: link.target })),
];

export const archgate: Integration = {
  id: 'archgate',
  label: 'archgate — deterministic ADR governance',

  plan(ctx) {
    const baseBranch = `origin/${ctx.facts.defaultBranch}`;
    return [
      { kind: 'installDeps', dev: [ARCHGATE_DEP] },
      ...desiredActions(ctx.bundle.packs.desired),
      { kind: 'mergeJson', path: CONFIG_PATH, patch: { baseBranch } },
    ];
  },
};
