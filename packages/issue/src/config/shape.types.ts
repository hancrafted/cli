export type Check = (value: unknown, path: string) => readonly string[];

export interface Keys {
  readonly required: Readonly<Record<string, Check>>;
  readonly optional?: Readonly<Record<string, Check>>;
  readonly othersAllowed?: boolean;
}
