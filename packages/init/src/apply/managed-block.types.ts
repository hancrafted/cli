export interface Block {
  body: string;
  comment: 'html' | 'hash';
  name?: string;
}
