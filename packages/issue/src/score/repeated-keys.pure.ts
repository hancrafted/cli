import { isMap, isScalar, isSeq, parseDocument, type YAMLMap } from 'yaml';

const nameOf = (key: unknown): string => String(isScalar(key) ? key.value : key);

function problemsOfMap({ items }: YAMLMap, path: string): readonly string[] {
  const names = items.map(({ key }) => nameOf(key));
  const twice = new Set(names.filter((name, index) => names.indexOf(name) !== index));
  return [
    ...[...twice].map((name) => `${path}: the key ${JSON.stringify(name)} is there twice`),
    ...items.flatMap(({ value }, index) => problemsOfNode(value, `${path}.${names[index]}`)),
  ];
}

function problemsOfNode(node: unknown, path: string): readonly string[] {
  if (isMap(node)) return problemsOfMap(node, path);
  return isSeq(node) ? node.items.flatMap((item, index) => problemsOfNode(item, `${path}[${index}]`)) : [];
}

export function repeatedKeyProblems(json: string, path: string): readonly string[] {
  const { contents, errors } = parseDocument(json, { uniqueKeys: false });
  if (errors.length > 0) return [`${path}: cannot be searched for keys that are there twice: ${errors[0]?.message}`];
  return problemsOfNode(contents, path);
}
