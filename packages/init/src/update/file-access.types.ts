export interface FileAccess {
  read(path: string): string | undefined;
  write(path: string, text: string): void;
}
