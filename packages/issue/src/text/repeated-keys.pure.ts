interface Level {
  readonly names: Set<string | number>;
  step: string | number;
}

interface Sign {
  readonly sign: string;
  readonly textBefore: string;
}

const FIRST_STEPS: ReadonlyMap<string, string | number> = new Map<string, string | number>([
  ['{', ''],
  ['[', 0],
]);

function endOfText(json: string, start: number): number {
  let end = start + 1;
  while (end < json.length && json[end] !== '"') end += json[end] === '\\' ? 2 : 1;
  return end;
}

function* signsIn(json: string): Generator<Sign> {
  let textBefore = '';
  for (let at = 0; at < json.length; at += 1) {
    const sign = json[at] ?? '';
    if (sign === '"') {
      const end = endOfText(json, at);
      textBefore = json.slice(at, end + 1);
      at = end;
    } else if ('{}[],:'.includes(sign)) yield { sign, textBefore };
  }
}

const stepText = ({ step }: Level): string => (typeof step === 'number' ? `[${step}]` : `.${step}`);

const problemAt = (path: string, levels: readonly Level[]): string =>
  `${path}${levels.slice(0, -1).map(stepText).join('')}: the key ${JSON.stringify(levels.at(-1)?.step)} is there twice`;

function stepAfter(step: string | number, { sign, textBefore }: Sign): string | number {
  if (typeof step === 'number') return step + 1;
  return sign === ':' ? (JSON.parse(textBefore) as string) : step;
}

export function repeatedKeyProblems(validJson: string, path: string): readonly string[] {
  const levels: Level[] = [];
  const problems = new Set<string>();
  for (const each of signsIn(validJson)) {
    const level = levels.at(-1);
    const first = FIRST_STEPS.get(each.sign);
    if (first !== undefined) levels.push({ names: new Set(), step: first });
    else if ('}]'.includes(each.sign)) levels.pop();
    else if (level !== undefined) {
      level.step = stepAfter(level.step, each);
      if (each.sign !== ':') continue;
      if (level.names.has(level.step)) problems.add(problemAt(path, levels));
      level.names.add(level.step);
    }
  }
  return [...problems];
}
