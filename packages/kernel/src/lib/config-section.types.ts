export type ConfigKey = readonly (string | number)[];

export interface ConfigFault {
  readonly code: string;
  readonly key: ConfigKey;
  readonly foundAt?: ConfigKey;
  readonly wayOut: string;
}

export interface Checked<Value> {
  readonly value: Value;
  readonly faults: readonly ConfigFault[];
}

export interface NumberRange {
  readonly least: number;
  readonly most?: number;
  readonly whole?: boolean;
}

type Check<Value> = (value: unknown, key: ConfigKey) => Checked<Value>;

export interface ShapeChecks {
  readonly record: (
    value: unknown,
    key: ConfigKey,
    known: readonly string[] | 'any',
  ) => Checked<Readonly<Record<string, unknown>>>;
  readonly text: Check<string>;
  readonly flag: Check<boolean>;
  readonly number: (value: unknown, key: ConfigKey, range: NumberRange) => Checked<number>;
  readonly choice: <Option extends string>(
    value: unknown,
    key: ConfigKey,
    options: readonly [Option, ...Option[]],
  ) => Checked<Option>;
  readonly list: <Item>(value: unknown, key: ConfigKey, item: Check<Item>) => Checked<readonly Item[]>;
  readonly folder: (value: unknown, key: ConfigKey, foundAt?: ConfigKey) => Checked<string>;
}

export interface ConfigSection<Name extends string, Value> {
  readonly name: Name;
  readonly defaults: unknown;
  readonly check: (merged: unknown, shape: ShapeChecks) => Checked<Value>;
  readonly mayBeEmpty?: (key: ConfigKey) => boolean;
}

export type EditedKey = readonly [string, ...string[]];

export type EditedValue = string | false | readonly string[];

export type EditConfig = (text: string, key: EditedKey, value: EditedValue) => string;
