import { KEBAB_NAME, placesInPackages } from './package-folders.pure.ts';
import type { CodeRule } from './plugin.types.ts';

const SOURCE_FOLDER = /(?:^|\/)src\//;

// decision: HMOD-001 §1
export const sourceLayout: CodeRule = {
  covers: ({ path }) => SOURCE_FOLDER.test(path),
  check({ path, settings: { packageFolders } }) {
    if (placesInPackages(path, packageFolders).some(({ names }) => names.every((name) => KEBAB_NAME.test(name)))) {
      return [];
    }
    const message = `'${path}' sits outside a Package — move it into a kebab-case folder that the setting packageFolders names (${packageFolders.join(', ')}) (HMOD-001 [hmod-source-layout]).`;
    return [{ line: 1, message }];
  },
};
