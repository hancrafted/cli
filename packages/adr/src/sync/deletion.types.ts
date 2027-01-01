export interface Deletion {
  readonly reason: string;
  readonly isEdited: boolean;
}

export type DeletionOf = (path: string) => Deletion;
