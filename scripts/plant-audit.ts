const OWN_HELPER = /^\s*(?:function\s+)?(plant|swap|plantswap|edit|retired)\s*\(\s*\)/;
const SOURCES_SHARED_HELPER = /^\. "\$AUDIT_DIR\/lib\/plant\.sh"$/m;
const ENTERS_OWN_FOLDER = /^cd "\$AUDIT_DIR\/\.\." \|\| exit 9$/m;
const MISSING_TARGET_VERDICTS = ['MISSING-TARGET', 'PLANT-MISSING', 'TARGET-MISSING'];

export function plantScriptFaults(text: string): string[] {
  const faults = text
    .split('\n')
    .map((line) => OWN_HELPER.exec(line)?.[1])
    .filter((name): name is string => name !== undefined)
    .map((name) => `defines its own ${name} helper; source .audit/lib/plant.sh instead`);
  if (!SOURCES_SHARED_HELPER.test(text)) faults.push('does not source .audit/lib/plant.sh');
  if (!ENTERS_OWN_FOLDER.test(text)) faults.push('does not cd relative to its own location');
  return faults;
}

export function plantTableFaults(text: string): string[] {
  return text
    .split('\n')
    .map((row, index) => ({ row, line: index + 1 }))
    .filter(({ row }) =>
      row.split('\t').some((cell) => MISSING_TARGET_VERDICTS.some((verdict) => cell.startsWith(verdict))),
    )
    .map(({ line }) => `row ${line} holds a plant whose target is missing`);
}
