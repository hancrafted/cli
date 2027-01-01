export const PROMPTFOO_BUILT_AGAINST = '0.128.0';

export const PROMPTFOO_INSTALL = `npm install --save-dev promptfoo@${PROMPTFOO_BUILT_AGAINST}`;

const VERSION = /\b\d+\.\d+\.\d+(?:-[\w.]+)?\b/;

export const versionOf = (output: string): string | undefined => VERSION.exec(output)?.[0];

export const missingPromptfoo = (repo: string): string =>
  `promptfoo is not installed for ${repo}; run \`${PROMPTFOO_INSTALL}\` (${PROMPTFOO_BUILT_AGAINST} is the version hancrafted evals is built against)\n`;

export function versionWarning(installed: string | undefined): string | undefined {
  if (installed === PROMPTFOO_BUILT_AGAINST) return undefined;
  const found = installed === undefined ? 'an unreadable version of promptfoo is' : `promptfoo ${installed} is`;
  return `warning: ${found} installed, but hancrafted evals is built against ${PROMPTFOO_BUILT_AGAINST}; results may differ. Run \`${PROMPTFOO_INSTALL}\` to match.\n`;
}
