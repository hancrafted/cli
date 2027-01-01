import type { Pack } from '../catalog/catalog.types.ts';

export const LINT_CONFIG = '.oxlintrc.json';

export function describeMissingLintRules(packs: readonly Pack[], lintConfig: string | undefined): string[] {
  if (lintConfig === undefined) return [];
  return packs.flatMap(({ id, lintRules }) => {
    const missing = lintRules.map((rule) => `hancrafted/${rule}`).filter((rule) => !lintConfig.includes(`"${rule}"`));
    return missing.length === 0
      ? []
      : [
          `note: ${LINT_CONFIG} does not name ${missing.join(', ')} of the pack ${id}, so nothing checks it. Run 'hancrafted update', or add it yourself.`,
        ];
  });
}
