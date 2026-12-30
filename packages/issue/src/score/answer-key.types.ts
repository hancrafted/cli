export interface CommittedFile {
  readonly blob: string;
  readonly path: string;
}

export interface AnswerKey {
  readonly blob: string;
  readonly folders: readonly string[];
  readonly outside?: string;
}
