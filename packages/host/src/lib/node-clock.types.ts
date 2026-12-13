export interface Timer {
  now(): number;
  wait(milliseconds: number): Promise<void>;
}
