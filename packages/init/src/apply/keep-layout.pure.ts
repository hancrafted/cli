import { splitLayout, withLayout } from '../update/text-layout.pure.ts';

export function keepingLayout(existing: string | undefined, edit: (body: string | undefined) => string): string {
  if (existing === undefined) return edit(undefined);
  const { layout, body } = splitLayout(existing);
  return withLayout(edit(body), layout);
}
