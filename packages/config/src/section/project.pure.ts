import type { Checked, ConfigKey, ConfigSection } from '@hancrafted/kernel';

import type { ProjectSettings, Zone } from './project.types.ts';
import { invalid, SHAPE_CHECKS as shape } from './shape-checks.pure.ts';

const KEYS = ['baseBranch', 'documentFiles', 'documentFolders', 'zones'];
const ZONE_KEYS = ['files', 'mayImport', 'mayUseNode', 'pure'];

const isBlank = (value: unknown): boolean => typeof value === 'string' && value.trim() === '';

const checkPath = (value: unknown, key: ConfigKey): Checked<string> =>
  isBlank(value) ? invalid('', key, 'must be a path or a pattern, such as docs/**/*.md') : shape.text(value, key);

function checkBranch(value: unknown): Checked<string | undefined> {
  if (value === undefined) return { value, faults: [] };
  const key = ['baseBranch'];
  return isBlank(value) ? invalid('', key, 'must be the name of a branch, such as main') : shape.text(value, key);
}

const zoneCheck =
  (names: readonly string[]) =>
  (value: unknown, key: ConfigKey): Checked<string> =>
    typeof value !== 'string' || names.includes(value)
      ? shape.text(value, key)
      : invalid('', key, `"${value}" is no zone; known here: ${names.join(', ')}`);

function checkZone(raw: unknown, key: ConfigKey, names: readonly string[]): Checked<Zone> {
  const zone = shape.record(raw, key, ZONE_KEYS);
  const files = shape.list(zone.value.files, [...key, 'files'], checkPath);
  const mayImport = shape.list(zone.value.mayImport, [...key, 'mayImport'], zoneCheck(names));
  const { mayUseNode: reachesNode = false, pure: isPure = false } = zone.value;
  const mayUseNode = shape.flag(reachesNode, [...key, 'mayUseNode']);
  const pure = shape.flag(isPure, [...key, 'pure']);
  return {
    value: { files: files.value, mayImport: mayImport.value, mayUseNode: mayUseNode.value, pure: pure.value },
    faults: [zone, files, mayImport, mayUseNode, pure].flatMap(({ faults }) => faults),
  };
}

function checkZones(raw: unknown): Checked<ProjectSettings['zones']> {
  const zones = shape.record(raw, ['zones'], 'any');
  const names = Object.keys(zones.value);
  const checked = Object.entries(zones.value).map(([name, zone]) => ({
    name,
    zone: checkZone(zone, ['zones', name], names),
  }));
  return {
    value: Object.fromEntries(checked.map(({ name, zone }) => [name, zone.value])),
    faults: [...zones.faults, ...checked.flatMap(({ zone }) => zone.faults)],
  };
}

export const PROJECT_SECTION: ConfigSection<'project', ProjectSettings> = {
  name: 'project',
  defaults: { documentFiles: [], documentFolders: [], zones: {} },
  check: (merged) => {
    const project = shape.record(merged, [], KEYS);
    const baseBranch = checkBranch(project.value.baseBranch);
    const documentFiles = shape.list(project.value.documentFiles, ['documentFiles'], checkPath);
    const documentFolders = shape.list(project.value.documentFolders, ['documentFolders'], (folder, key) =>
      shape.folder(folder, key),
    );
    const zones = checkZones(project.value.zones);
    return {
      value: {
        baseBranch: baseBranch.value,
        documentFiles: documentFiles.value,
        documentFolders: documentFolders.value,
        zones: zones.value,
      },
      faults: [project, baseBranch, documentFiles, documentFolders, zones].flatMap(({ faults }) => faults),
    };
  },
};
