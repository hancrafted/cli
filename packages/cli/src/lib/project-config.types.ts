import type { ExitCodes } from '@hancrafted/config';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import type { MarkdownReading } from '@hancrafted/markdown';

export interface ConfigCall {
  readonly fs: Fs;
  readonly cwd: AbsolutePath;
  readonly command: string | undefined;
  readonly named: string | undefined;
}

export interface CallConfig {
  readonly exitCodes: ExitCodes;
  readonly markdown: MarkdownReading | undefined;
  readonly refusal: readonly string[];
}
