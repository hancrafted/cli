export interface SkillCollection {
  readonly kind: 'collection';
  readonly folder: string;
  readonly except: readonly string[];
}

export type SkillInstall = { readonly kind: 'single'; readonly skill: string } | SkillCollection;
