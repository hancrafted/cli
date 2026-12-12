export interface Selector {
  folders?: readonly FolderPath[];

  fileNames?: readonly FileName[];
}

export type FolderPath = string;

export type FileName = string;
