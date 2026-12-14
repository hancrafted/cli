export interface Block {
  path: string;
  body: string;
  comment: 'html' | 'hash';
  name?: string;
}
