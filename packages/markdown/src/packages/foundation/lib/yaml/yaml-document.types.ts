export type EmptyDocumentPolicy = 'fault' | 'empty-mapping';

export type YamlDocumentResult = { kind: 'mapping'; document: Record<string, unknown> } | { kind: 'fault' };
