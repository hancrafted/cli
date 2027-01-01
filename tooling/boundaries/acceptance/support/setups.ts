import { editText, withTools } from '../../../acceptance/repository.ts';

const BOUNDARY_FILE = '.fallowrc.json';
const LINT_CONFIG = '.oxlintrc.json';

interface BoundaryFile {
  readonly boundaries: {
    readonly zones: { name: string; patterns: string[] }[];
    readonly rules: { from: string; allow: string[] }[];
  };
}

const withBoundaryFile = (change: (file: BoundaryFile) => void) =>
  withTools((project) =>
    editText(project, BOUNDARY_FILE, (text) => {
      const file = JSON.parse(text) as BoundaryFile;
      change(file);
      return `${JSON.stringify(file, null, 2)}\n`;
    }),
  );

const NAMES_THE_CODE_RULES = /oxlint-plugin\/|"hancrafted\//;

const withoutCodeRules = withTools((project) =>
  editText(project, LINT_CONFIG, (text) =>
    text
      .split('\n')
      .filter((line) => !NAMES_THE_CODE_RULES.test(line))
      .join('\n'),
  ),
);

const setups = {
  'the tools of this repository': withoutCodeRules,
  'a zone of the boundary file names other files': withBoundaryFile(({ boundaries }) => {
    for (const zone of boundaries.zones) if (zone.name === 'slots') zone.patterns = ['packages/slots/lib/**'];
  }),
  'a rule of the boundary file allows more': withBoundaryFile(({ boundaries }) => {
    for (const { from, allow } of boundaries.rules) if (from === 'slots') allow.push('verify');
  }),
};

export const support = { setups };
