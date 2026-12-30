export type ShapeCheck = (value: unknown, path: string) => readonly string[];

export interface Keys {
  readonly required: Readonly<Record<string, ShapeCheck>>;
  readonly optional?: Readonly<Record<string, ShapeCheck>>;
  readonly othersAllowed?: boolean;
}
