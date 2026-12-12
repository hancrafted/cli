type ListSkills = (installPath: string) => string[];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parseManifest(manifest: string): unknown {
  try {
    return JSON.parse(manifest);
  } catch {
    return null;
  }
}

function installPathsOf(installs: unknown): string[] {
  if (!Array.isArray(installs)) return [];
  return installs.flatMap((install) =>
    isRecord(install) && typeof install.installPath === 'string' ? [install.installPath] : [],
  );
}

export function pluginSkillNames(manifest: string | null, listSkills: ListSkills): string[] {
  const parsed = manifest === null ? null : parseManifest(manifest);
  if (!isRecord(parsed) || !isRecord(parsed.plugins)) return [];
  const names = new Set<string>();
  for (const [key, installs] of Object.entries(parsed.plugins)) {
    const [plugin] = key.split('@');
    for (const installPath of installPathsOf(installs))
      for (const skill of listSkills(installPath)) names.add(`${plugin}:${skill}`);
  }
  return [...names].sort();
}
