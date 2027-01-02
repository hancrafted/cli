export interface AuditResult {
  modules: readonly ModuleAuditResult[];
}

export interface ModuleAudit {
  rules: readonly RuleAudit[];
}

export interface ModuleAuditResult extends ModuleAudit {
  module: string;
}

export interface RuleAudit {
  rule: RuleRef;
  won: number;
  shadowed: number;
  shadowedBy: readonly string[];
  excluded: number;
}

export interface RuleRef {
  ruleId: string;
  selector: SelectorRef;
  intent: string;
}

export interface SelectorRef {
  folders?: readonly string[];
  fileNames?: readonly string[];
  documentTypes?: readonly string[];
}
