export type AbsolutePath = string & { readonly __brand: 'AbsolutePath' };

/** ok | failed gate | usage | environment */
export type ExitCode = 0 | 1 | 2 | 3;
