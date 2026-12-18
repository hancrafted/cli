import type { Facts } from '../detect/facts.types.ts';
import type { TypescriptDecision } from './typescript-policy.types.ts';

export const TYPESCRIPT_PACKAGE = 'typescript';

const TS_NATIVE = `${TYPESCRIPT_PACKAGE}@7`;
const TS_COMPILER_API = `${TYPESCRIPT_PACKAGE}@6`;

export function decideTypescript(facts: Pick<Facts, 'apiDependentTools' | 'typescriptMajor'>): TypescriptDecision {
  const { apiDependentTools: tools, typescriptMajor: installed = 0 } = facts;
  const wantsApi = tools.length > 0;
  const target = wantsApi ? 6 : 7;
  return {
    install: installed >= target ? undefined : wantsApi ? TS_COMPILER_API : TS_NATIVE,
    notice: wantsApi && installed < 7 ? apiNotice(tools) : undefined,
  };
}

const apiNotice = (tools: string[]): string =>
  `TypeScript 6 is used because ${tools.join(', ')} needs the TypeScript compiler API, which TypeScript 7 does not offer yet.`;
