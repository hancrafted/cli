import type { Pair, ParsedNode, YAMLMap } from 'yaml';

export type ConfigPair = Pair<ParsedNode, ParsedNode | null>;

export type ConfigMap = YAMLMap.Parsed<ParsedNode, ParsedNode | null>;
