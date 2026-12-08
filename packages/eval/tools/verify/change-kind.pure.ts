export interface ChangeKind {
  docsOnly: boolean;
}

const MARKDOWN = /\.md$/;

export function changeKind(changedPaths: readonly string[]): ChangeKind {
  return { docsOnly: changedPaths.length > 0 && changedPaths.every((file) => MARKDOWN.test(file)) };
}
