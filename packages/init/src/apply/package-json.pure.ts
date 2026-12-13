import type { PackageJsonPatch } from '../plan/plan.types.ts';

export function minimalPackageJson(name: string): string {
  return `${JSON.stringify({ name, version: '0.0.0', private: true }, null, 2)}\n`;
}

export function mergedPackageJson(text: string, patches: readonly PackageJsonPatch[]): string {
  const pkg = JSON.parse(text) as Record<string, unknown>;
  const scripts: Record<string, string> = { ...((pkg.scripts as Record<string, string>) ?? {}) };
  for (const patch of patches) Object.assign(scripts, patch.scripts ?? {});
  pkg.scripts = scripts;
  return `${JSON.stringify(pkg, null, 2)}\n`;
}
