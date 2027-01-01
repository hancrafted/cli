import { matchesAny } from './path-patterns.pure.ts';
import type { PluginSettings } from './plugin.types.ts';

const GENERATED_FILE = /\.generated\./;

export const isGenerated = (path: string): boolean => GENERATED_FILE.test(path);

export const isGoverned = (path: string, { governedFiles, testDataFiles }: PluginSettings): boolean =>
  !matchesAny(path, testDataFiles) && (governedFiles === undefined || matchesAny(path, governedFiles));
