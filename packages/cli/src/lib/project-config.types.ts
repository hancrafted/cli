import type { ExitCodes } from '@hancrafted/config';
import type { EvalsConfig } from '@hancrafted/evals';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import type { createMarkdownCommand } from '@hancrafted/markdown';

export type HandedConfig = NonNullable<Parameters<typeof createMarkdownCommand>[0]>;

export interface ConfigCall {
  readonly fs: Fs;
  readonly cwd: AbsolutePath;
  readonly command: string | undefined;
  readonly named: string | undefined;
}

export interface CallConfig {
  readonly exitCodes: ExitCodes;
  readonly evals: EvalsConfig | undefined;
  readonly markdown: HandedConfig | undefined;
  readonly refusal: readonly string[];
}
