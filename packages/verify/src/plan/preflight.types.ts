export interface CheckoutFacts {
  inRepository: boolean;
  nodeModules: 'directory' | 'symlink' | 'missing';
  hooksNotInstalled: boolean;
  missingHooks: string[];
  coreBare: boolean;
  coreSymlinksDisabled: boolean;
  claudeRulesNotLinks: string[];
}

export interface Violation {
  id: string;
  problem: string;
  fix: string;
}
