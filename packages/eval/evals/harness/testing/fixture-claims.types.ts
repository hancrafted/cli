export type FixtureFiles = ReadonlyMap<string, ReadonlyMap<string, string>>;

export interface CheckRequest {
  readonly fixture: string;
  readonly check: string;
  readonly args: readonly string[];
}

export interface CheckResult {
  readonly code: number | null;
  readonly stdout: string;
  readonly error?: string;
}

export type CheckRunner = (request: CheckRequest) => Promise<CheckResult>;

export interface ClaimTree {
  readonly index: unknown;
  readonly fixtures: FixtureFiles;
}
