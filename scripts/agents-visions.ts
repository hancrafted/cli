export interface Vision {
  readonly path: string;
  readonly text: string;
}

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n/;
const HEADING = /^#{1,5} /;
const TENET_ID = /^### ([A-Z]{2}-\d{2})\b/;

const bodyOf = ({ text }: Vision): string[] => text.replace(FRONTMATTER, '').trim().split(/\r?\n/);

const nestHeading = (line: string): string => (HEADING.test(line) ? `#${line}` : line);

function refuseSharedIds(visions: readonly Vision[]): void {
  const pathOfId = new Map<string, string>();
  for (const vision of visions) {
    for (const line of bodyOf(vision)) {
      const id = TENET_ID.exec(line)?.[1];
      if (id === undefined) continue;
      const first = pathOfId.get(id);
      if (first !== undefined) throw new Error(`cannot hold two tenets ${id}: ${first} and ${vision.path}`);
      pathOfId.set(id, vision.path);
    }
  }
}

export function visionLines(visions: readonly Vision[]): string[] {
  refuseSharedIds(visions);
  return visions.flatMap((vision, position) => [...(position === 0 ? [] : ['']), ...bodyOf(vision).map(nestHeading)]);
}
