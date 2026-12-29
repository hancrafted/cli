export interface Vision {
  readonly path: string;
  readonly text: string;
}

const TENET = /^ {0,3}###[ \t]+([A-Z]{2}-\d{2})\b/gm;

export function refuseSharedIds(visions: readonly Vision[]): void {
  const pathOfId = new Map<string, string>();
  for (const { path, text } of visions)
    for (const [, id = ''] of text.matchAll(TENET)) {
      const first = pathOfId.get(id);
      if (first !== undefined) throw new Error(`cannot hold two tenets ${id}: ${first} and ${path}`);
      pathOfId.set(id, path);
    }
}
