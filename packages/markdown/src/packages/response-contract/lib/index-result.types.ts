export interface PathRefusal {
  path: string;
  cause: string;
}

export interface IndexResult {
  written: readonly string[];
  unchanged: readonly string[];
  refused: readonly PathRefusal[];
}
