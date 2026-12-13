export type Route =
  | { readonly kind: 'usage' }
  | { readonly kind: 'version' }
  | { readonly kind: 'run'; readonly name: string; readonly argv: readonly string[] };
