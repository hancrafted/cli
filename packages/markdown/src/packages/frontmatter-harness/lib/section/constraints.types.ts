export type FieldAddress = string;

export interface FieldConstraints {
  presence?: 'required' | 'optional' | 'forbidden';

  minLength?: number;
  maxLength?: number;

  format?: Format;

  pattern?: string;

  minItems?: number;
  maxItems?: number;
  itemMaxLength?: number;

  allowed?: AllowedValue[];

  intent?: string;
}

export interface AllowedValue {
  value: string | number | boolean;

  intent?: string;
}

export type Format = 'datetime' | 'uri' | 'actor';
