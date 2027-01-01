import type { ProjectSettings, Zone } from './project.types.ts';
import type { Checked, ConfigKey, ConfigSection, ShapeChecks } from './section.types.ts';

const KEYS = ['baseBranch', 'documentFiles', 'documentFolders', 'zones'];
const ZONE_KEYS = ['files', 'mayImport', 'mayUseNode', 'pure'];

function checkZone(raw: unknown, key: ConfigKey, shape: ShapeChecks): Checked<Zone> {
  const zone = shape.record(raw, key, ZONE_KEYS);
  const files = shape.list(zone.value.files, [...key, 'files'], shape.text);
  const mayImport = shape.list(zone.value.mayImport, [...key, 'mayImport'], shape.text);
  const { mayUseNode: reachesNode = false, pure: isPure = false } = zone.value;
  const mayUseNode = shape.flag(reachesNode, [...key, 'mayUseNode']);
  const pure = shape.flag(isPure, [...key, 'pure']);
  return {
    value: { files: files.value, mayImport: mayImport.value, mayUseNode: mayUseNode.value, pure: pure.value },
    faults: [zone, files, mayImport, mayUseNode, pure].flatMap(({ faults }) => faults),
  };
}

function checkZones(raw: unknown, key: ConfigKey, shape: ShapeChecks): Checked<ProjectSettings['zones']> {
  const zones = shape.record(raw, key, 'any');
  const checked = Object.entries(zones.value).map(([name, zone]) => ({
    name,
    zone: checkZone(zone, [...key, name], shape),
  }));
  return {
    value: Object.fromEntries(checked.map(({ name, zone }) => [name, zone.value])),
    faults: [...zones.faults, ...checked.flatMap(({ zone }) => zone.faults)],
  };
}

export const PROJECT_SECTION: ConfigSection<'project', ProjectSettings> = {
  name: 'project',
  defaults: { documentFiles: [], documentFolders: [], zones: {} },
  check: (merged, shape) => {
    const project = shape.record(merged, [], KEYS);
    const { baseBranch: branch } = project.value;
    const baseBranch = branch === undefined ? { value: undefined, faults: [] } : shape.text(branch, ['baseBranch']);
    const documentFiles = shape.list(project.value.documentFiles, ['documentFiles'], shape.text);
    const documentFolders = shape.list(project.value.documentFolders, ['documentFolders'], (folder, key) =>
      shape.folder(folder, key),
    );
    const zones = checkZones(project.value.zones, ['zones'], shape);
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
