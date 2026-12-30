const shellWord = (text: string): string => `'${text.replaceAll("'", String.raw`'\''`)}'`;

export const missingLabelProblem = (label: string, repository: string): string =>
  `the repository has no label ${label}: run gh label create ${shellWord(label)} --repo ${repository}`;
