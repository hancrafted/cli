export type IndexRefusalCode =
  | 'INDEXES__FOLDER_MISSING'
  | 'INDEXES__FOLDER_UNREADABLE'
  | 'INDEXES__NOT_A_FOLDER'
  | 'INDEXES__NOT_A_FILE'
  | 'INDEXES__CASE_MISMATCH'
  | 'INDEXES__SYMLINK'
  | 'INDEXES__NOT_UTF8'
  | 'INDEXES__FRONTMATTER_UNCLOSED'
  | 'INDEXES__FRONTMATTER_UNREADABLE'
  | 'INDEXES__MARKERS_MISSING'
  | 'INDEXES__MARKERS_BROKEN'
  | 'INDEXES__TEXT_LINE_BREAK'
  | 'INDEXES__TEXT_BRACKET'
  | 'INDEXES__TEXT_MARKER'
  | 'INDEXES__TEXT_UNUSABLE'
  | 'INDEXES__LINK_BROKEN'
  | 'INDEXES__CHANGED'
  | 'INDEXES__WRITE_FAILED';

export interface IndexRefusal {
  path: string;
  refusal: IndexRefusalCode;
  field?: string;
}

export type IndexFinding =
  | { folder: string; state: 'missing' | 'stale' }
  | { folder: string; state: 'refused'; refused: readonly IndexRefusal[] };

export interface IndexResult {
  written: readonly string[];
  unchanged: readonly string[];
  refused: readonly IndexRefusal[];
}
