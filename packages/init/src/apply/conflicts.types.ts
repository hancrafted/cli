export type Existing =
  | { kind: 'missing' }
  | { kind: 'text'; text: string }
  | { kind: 'link'; ours: boolean }
  | { kind: 'other' };

export type ExistingAt = (path: string, linkTarget?: string) => Existing;

export interface ProjectSigns {
  javaScriptFiles: boolean;
}
