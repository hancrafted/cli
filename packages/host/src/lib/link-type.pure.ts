export const linkTypeOf = (targetIsDirectory: boolean): 'file' | 'junction' =>
  targetIsDirectory ? 'junction' : 'file';
