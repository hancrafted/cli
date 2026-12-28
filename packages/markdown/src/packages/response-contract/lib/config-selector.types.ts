// spec: packages/markdown/docs/decision-records/0007-selector-is-two-literal-axes.md#a-selector-is-two-literal-axes--folders-and-file-names--and-carries-no-glob
export interface Selector {
  folders?: readonly FolderPath[];

  fileNames?: readonly FileName[];
}

export type FolderPath = string;

export type FileName = string;
