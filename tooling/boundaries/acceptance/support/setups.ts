import { addTools, editText, withTools } from '../../../acceptance/repository.ts';

const BOUNDARY_FILE = '.fallowrc.json';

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

const setups = {
  'the tools of this repository': addTools,
  'a zone of the boundary file names other files': withBoundaryFile(({ boundaries }) => {
    for (const zone of boundaries.zones) if (zone.name === 'slots') zone.patterns = ['packages/slots/lib/**'];
  }),
  'a rule of the boundary file allows more': withBoundaryFile(({ boundaries }) => {
    for (const { from, allow } of boundaries.rules) if (from === 'slots') allow.push('verify');
  }),
};

export const support = { setups };
