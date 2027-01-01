export type Route =
  | { readonly kind: 'usage'; readonly asked: boolean }
  | { readonly kind: 'version' }
  | { readonly kind: 'run'; readonly name: string; readonly argv: readonly string[] };
