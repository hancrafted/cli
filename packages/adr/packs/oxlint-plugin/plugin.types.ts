export interface SourceLocation {
  readonly start: { readonly line: number };
}

export interface SyntaxNode {
  readonly type: string;
  readonly loc: SourceLocation;
  readonly range: readonly [number, number];
  readonly [key: string]: unknown;
}

export interface ProgramNode extends SyntaxNode {
  readonly body: readonly SyntaxNode[];
}

export interface PluginSettings {
  readonly governedFiles?: readonly string[];
  readonly testDataFiles: readonly string[];
  readonly publicApiFiles: readonly string[];
  readonly packageFolders: readonly string[];
}

export interface SourceFile {
  readonly root: string;
  readonly path: string;
  readonly text: string;
  readonly settings: PluginSettings;
}

export interface Finding {
  readonly line: number;
  readonly message: string;
}

export interface BannedText {
  readonly pattern: RegExp;
  readonly what: string;
}

export interface CodeRule {
  readonly covers: (file: SourceFile) => boolean;
  readonly check: (file: SourceFile, program: ProgramNode) => readonly Finding[];
}

export interface LintContext {
  readonly filename: string;
  readonly cwd: string;
  readonly settings: Readonly<Record<string, unknown>>;
  readonly sourceCode: { readonly text: string };
  report(report: { readonly loc: { readonly line: number; readonly column: number }; readonly message: string }): void;
}

export interface OxlintRule {
  create(context: LintContext): { Program?(program: ProgramNode): void };
}
