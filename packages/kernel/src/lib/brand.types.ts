export type AbsolutePath = string & { readonly __brand: 'AbsolutePath' };

export type AssetId = string & { readonly __brand: 'AssetId' };

export type EpochMilliseconds = number & { readonly __brand: 'EpochMilliseconds' };

export type ExitCode = 0 | 1 | 2 | 3 | 130 | 143;
