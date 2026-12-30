import { basename } from 'node:path';

const SNAPSHOT_FOLDER = '/verify-worktrees/';

export function checkoutNameOf(folder: string): string {
  return folder.includes(SNAPSHOT_FOLDER) ? 'hook snapshot' : basename(folder);
}
