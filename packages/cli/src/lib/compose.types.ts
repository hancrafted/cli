import type { MarkdownReading } from '@hancrafted/markdown';

export interface CallSettings {
  readonly markdown?: MarkdownReading | undefined;
  readonly mayStamp?: boolean;
}
