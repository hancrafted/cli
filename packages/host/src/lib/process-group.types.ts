export interface Deadline {
  readonly fired: () => boolean;
  clear(): void;
}
