export interface Vision {
  readonly path: string;
  readonly text: string;
}

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n/;
const HEADING = /^ {0,3}(#{1,5})[ \t]+(.*)$/;
const NESTED_TENET = /^#### ([A-Z]{2}-\d{2})\b/;
const UNCOPYABLE = [
  { pattern: /<!--/, what: 'an HTML comment, which can end the generated block' },
  { pattern: /^\s*(```|~~~)/m, what: 'a code fence, whose "#" lines would become headings' },
  { pattern: /\]\((?!https?:)/, what: 'a relative link, which leads nowhere from the root' },
];

function linesOf({ path, text }: Vision): string[] {
  const body = text.replace(FRONTMATTER, '').trim();
  const refused = UNCOPYABLE.find(({ pattern }) => pattern.test(body));
  if (refused !== undefined) throw new Error(`cannot copy ${path}: it holds ${refused.what}`);
  return body.split(/\r?\n/).map((line) => line.replace(HEADING, '#$1 $2'));
}

function refuseSharedId(pathOfId: Map<string, string>, path: string, line: string): void {
  const id = NESTED_TENET.exec(line)?.[1];
  if (id === undefined) return;
  const first = pathOfId.get(id);
  if (first !== undefined) throw new Error(`cannot hold two tenets ${id}: ${first} and ${path}`);
  pathOfId.set(id, path);
}

export function visionLines(visions: readonly Vision[]): string[] {
  const pathOfId = new Map<string, string>();
  return visions.flatMap((vision, position) => {
    const lines = linesOf(vision);
    for (const line of lines) refuseSharedId(pathOfId, vision.path, line);
    return position === 0 ? lines : ['', ...lines];
  });
}
