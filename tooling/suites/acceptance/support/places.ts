export type Domain = 'adr' | 'eval' | 'init' | 'markdown' | 'slots' | 'verify';

export const DOMAINS: readonly Domain[] = ['adr', 'eval', 'init', 'markdown', 'slots', 'verify'];

export const packageName = (name: string): string => `@hancrafted/${name}`;
export const sourceOf = (name: Domain | 'cli' | 'host' | 'kernel', file: string): string =>
  `packages/${name}/src/${file}`;
export const suiteOf = (name: Domain, file: string): string => `packages/${name}/acceptance/${file}`;
export const privateSourceOf = (name: Domain): string => `../../${name}/src/index.ts`;
export const ENTRY_POINT_SEEN_FROM_A_DOMAIN = '../../cli/src/main.ts';

export const PACKAGE_DOCUMENTS = [
  'packages/slots/docs/index.md',
  'packages/slots/GLOSSARY.md',
  'packages/init/README.md',
];
export const PACKAGE_GLOSSARY = 'packages/slots/GLOSSARY.md';
export const newDomain = (name: string, file: string): string => `packages/${name}/${file}`;

export const ASSET_FOLDERS = [
  'packages/adr/packs',
  'packages/eval/assets',
  'packages/host/assets',
  'packages/init/assets',
];
export const GRADER_KIT = 'packages/init/assets/grader-kit';
export const PACK_LIST = 'packages/adr/packs/packs.json';
export const FIRST_OPTIONAL_ADR = 'packages/adr/packs/adrs/HMOD-001-*.md';

export const SKILL = 'skills/drive';
export const FILE_IN_A_SKILL = 'skills/drive/scripts/zebra.ts';
export const OTHER_SKILL_SEEN_FROM_IT = '../../to-review/scripts/prove.ts';
export const PRINCIPLE = 'skills/principles/principle-shift-left';
export const PLAYBOOK = 'skills/playbook/playbook-release';
export const SKILL_LINKS = ['.agents/skills', '.claude/skills'];

export const VISION = 'docs/vision/product.md';
export const PRINCIPLES_PAGE = 'docs/vision/principles.md';
export const ADR = '.archgate/adrs/ARCH-001-one-binary-one-command-contract.md';
