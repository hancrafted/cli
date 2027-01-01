/// <reference path="../rules.d.ts" />

// decision: ARCH-016 §1
const SKILL_FILES = [
  'skills/**/SKILL.md',
  'packages/*/skills/**/SKILL.md',
  'packages/evals/evals/harness/testing/skills/**/SKILL.md',
];
const MAX_LINES = 500;
const MAX_TOKENS = 5000;
const CHARACTERS_PER_TOKEN = 4;

const FENCED_BLOCK_RE = /^[ \t]*(```|~~~)[\s\S]*?^[ \t]*\1.*$/gm;
const LINK_RE = /\]\(([^)\s#]+)[^)]*\)/g;
const HIDDEN_FILE_RE = /\/\.[^/]+$/;
const FRONTMATTER_RE = /^---\n([\s\S]*?)\n---\n/;
const STATEFUL_RE = /^ +state: *(['"]?)stateful\1 *(?:#.*)?$/m;
const PROTOCOL_RE = /^Context protocol.*\n\n((?:.*\S.*\n|\n(?=\d+\. |[ \t]+\S))+)/m;

interface Skill {
  file: string;
  folder: string;
  source: string;
}

async function skillsOf(ctx: RuleContext): Promise<Skill[]> {
  const files = (await Promise.all(SKILL_FILES.map((glob) => ctx.glob(glob)))).flat().sort();
  return Promise.all(
    files.map(async (file) => ({
      file,
      folder: file.slice(0, -'/SKILL.md'.length),
      source: await ctx.readFile(file),
    })),
  );
}

const lineCount = (source: string): number => source.replace(/\n$/, '').split('\n').length;

const tokenCount = (source: string): number => Math.ceil(source.length / CHARACTERS_PER_TOKEN);

function linkedFiles({ folder, source }: Skill): Set<string> {
  const links = source.replace(FENCED_BLOCK_RE, '').matchAll(LINK_RE);
  return new Set([...links].map(([, target]) => `${folder}/${target.replace(/^\.\//, '')}`));
}

const isStateful = ({ source }: Skill): boolean => STATEFUL_RE.test(FRONTMATTER_RE.exec(source)?.[1] ?? '');

export default {
  rules: {
    'skill-size-budget': {
      description: `A SKILL.md has at most ${MAX_LINES} lines and ${MAX_TOKENS} tokens, counted as characters divided by ${CHARACTERS_PER_TOKEN}.`,
      severity: 'error',
      async check(ctx) {
        for (const { file, source } of await skillsOf(ctx)) {
          const [lines, tokens] = [lineCount(source), tokenCount(source)];
          if (lines <= MAX_LINES && tokens <= MAX_TOKENS) continue;
          ctx.report.violation({
            message: `'${file}' has ${lines} lines and about ${tokens} tokens; the limits are ${MAX_LINES} and ${MAX_TOKENS}. Move detail into references/ (ARCH-016 [skill-size-budget]).`,
            file,
          });
        }
      },
    },
    'skill-links-references': {
      description: 'A SKILL.md links each file in its references folder.',
      severity: 'error',
      async check(ctx) {
        for (const skill of await skillsOf(ctx)) {
          const linked = linkedFiles(skill);
          for (const file of (await ctx.glob(`${skill.folder}/references/**/*`)).sort()) {
            if (linked.has(file) || HIDDEN_FILE_RE.test(file)) continue;
            ctx.report.violation({
              message: `'${skill.file}' does not link '${file}'. Link it there or delete it (ARCH-016 [skill-links-references]).`,
              file,
            });
          }
        }
      },
    },
    'skill-context-protocol': {
      description: 'Every skill with metadata.state stateful carries the same context protocol.',
      severity: 'error',
      async check(ctx) {
        const stateful = (await skillsOf(ctx)).filter(isStateful);
        const protocols = stateful.map(({ source }) => PROTOCOL_RE.exec(source)?.[1]);
        const shared = protocols.find((protocol) => protocol !== undefined);
        for (const [index, { file }] of stateful.entries()) {
          if (protocols[index] !== undefined && protocols[index] === shared) continue;
          const problem =
            protocols[index] === undefined
              ? 'has no context protocol'
              : `differs from '${stateful[protocols.indexOf(shared)].file}'`;
          ctx.report.violation({
            message: `'${file}' ${problem}. All stateful skills carry the same list (ARCH-016 [skill-context-protocol]).`,
            file,
          });
        }
      },
    },
  },
} satisfies RuleSet;
