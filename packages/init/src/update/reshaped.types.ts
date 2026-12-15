export interface Reshaped {
  readonly path: string;
  readonly pointer: string;
  readonly value: string;
  readonly wanted: 'object' | 'list' | 'json';
}
