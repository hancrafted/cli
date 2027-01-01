export { createConfig } from './reading/project-config.impure.ts';
export type {
  ConfigPlace,
  ConfigReading,
  ProjectConfigReader,
  ReadAt,
  ResolvedConfig,
  UserConfigFile,
  UserConfigReading,
} from './reading/reading.types.ts';
export { readUserConfig } from './reading/user-config.pure.ts';
export { DEFAULT_EXIT_CODES } from './section/exit-codes.pure.ts';
export type { ExitCodes } from './section/exit-codes.types.ts';
export type { ProjectSettings, Zone } from './section/project.types.ts';
export type {
  Checked,
  ConfigFault,
  ConfigKey,
  ConfigSection,
  NumberRange,
  ShapeChecks,
} from './section/section.types.ts';
