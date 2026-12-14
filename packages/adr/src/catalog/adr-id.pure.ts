const PREFIX = '[A-Z][A-Z0-9]*';
const NUMBER = String.raw`\d{3}`;

const ADR_ID_RE = new RegExp(`^(${PREFIX})-${NUMBER}$`);
export const ADR_FILE_STEM_RE = new RegExp(String.raw`^(${PREFIX}-${NUMBER}-[^.]+)(?:\.rules(?:\.test)?\.ts|\.md)$`);

export const prefixOf = (id: string): string | undefined => ADR_ID_RE.exec(id)?.[1];

const ADR_FILE_PREFIX_RE = new RegExp(`^(${PREFIX})-${NUMBER}-`);

export const prefixOfFile = (file: string): string | undefined => ADR_FILE_PREFIX_RE.exec(file)?.[1];
