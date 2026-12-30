export interface QuestionBody {
  readonly type: 'choice' | 'noul';
  readonly instructions: string;
  readonly criteria?: Readonly<Record<string, string>>;
}

export interface JevQuestion {
  readonly name: string;
  readonly value?: string;
  readonly body: QuestionBody;
}

export type Questions = ReadonlyMap<string, JevQuestion>;
