import type { Desired } from '@hancrafted/adr/contract';
import type { PackSource } from '../detect/facts.types.ts';
import { pointerSegment } from '../update/json-pointer.pure.ts';
import type { Action, Integration } from '../plan/plan.types.ts';

const ARCHGATE_VERSION = '~0.62.0';

const ARCHGATE_DEP = `archgate@${ARCHGATE_VERSION}`;

const CONFIG_PATH = '.archgate/config.json';

const writtenFromTheBinary = (desired: Desired): Action[] => [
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

const handedToAdrSync = (desired: Desired): Action[] => [
  ...[...desired.files, ...desired.seeds, ...desired.links].map(({ path }): Action => ({ kind: 'handOff', path })),
  ...Object.keys(desired.domains).map((name): Action => ({
    kind: 'handOff',
    path: CONFIG_PATH,
    pointer: `/domains/${pointerSegment(name)}`,
  })),
];

const PACK_WRITER: Readonly<Record<PackSource, (desired: Desired) => Action[]>> = {
  binary: writtenFromTheBinary,
  repository: handedToAdrSync,
};

export const archgate: Integration = {
  id: 'archgate',
  label: 'archgate — deterministic ADR governance',

  plan(ctx) {
    const baseBranch = `origin/${ctx.facts.defaultBranch}`;
    return [
      { kind: 'installDeps', dev: [ARCHGATE_DEP] },
      ...PACK_WRITER[ctx.facts.packSource](ctx.bundle.packs.desired),
      { kind: 'mergeJson', path: CONFIG_PATH, patch: { baseBranch } },
    ];
  },
};
