export const DEFAULT_CONFIG = 'hancrafted.config.yaml';

export const DEFAULT_ROOT = '.';

export const PROGRAM = 'hancrafted markdown';

export const USAGE = `usage: ${PROGRAM} [[<module>] check [<path> ...]] [--root <dir>] [--config <file>]
       ${PROGRAM} [<module>] {check|audit} --each <dir>
       ${PROGRAM} [<module>]  query  <path> [--config <file>]
       ${PROGRAM} [<module>]  query  --batch <path> [<path> ...] [--config <file>]
       ${PROGRAM} [<module>]  query  --intents <path> [--config <file>]
       ${PROGRAM} [<module>]  query  --batch --intents <path> [<path> ...] [--config <file>]
       ${PROGRAM} [<module>]  audit  [--root <dir>]  [--config <file>]
       ${PROGRAM} [<module>]  assess <path> [--now <iso>] [--root <dir>] [--config <file>]
       ${PROGRAM} index  [--root <dir>]  [--config <file>]
       ${PROGRAM} --help

  check     every governed file with a violation, and the counts. The default command.
            Paths narrow the report, not evaluation. Exits 1 for in-scope violations.
            Existing paths reaching no governed file are listed as ungoverned.
            Also exits 1 for a folder under \`indexes:\` whose index.md is missing,
            stale or cannot be built. Never writes: \`index\` updates the lists.
  query     what the config asks of one path, before anything exists there. Never exits 1.
            --batch returns the batch envelope for one or more paths.
            --intents returns only the Steering content.
  audit     how every rule fared across the corpus, so a rule that governs nothing is visible.
            Never exits 1.
  assess    what one file is worth believing, at one instant. Reads the file and
            answers PROCEED, REVIEW or FIX_FILE. Never exits 1.
  index     write the list of documents into the index.md of every folder that
            \`indexes:\` names in the config. The only command that writes. Exits 1
            when it refuses, and then writes nothing.
  --each    check or audit once per subfolder of <dir> that holds its own config.
  <module>  one Module's top-level config key, to run that Module alone. A command
            always follows it. Without one, every Module implementing the command runs.
  --help    this text, plus the flag defaults and the exit-code contract. Exits 0.
`;

export function usageRefusal(reason: string): string {
  return reason === '' ? USAGE : `${USAGE}\n${PROGRAM}: ${reason}\n`;
}

export const HELP = `${USAGE}
  --root <dir>     the directory whose markdown files form the corpus. Default \`.\`.
                   It needs --config. query takes no --root.
  --config <file>  the config file, resolved from the current directory and never
                   from --root. Default \`${DEFAULT_CONFIG}\`.
  --each <dir>     check or audit only, with no path. Runs the command once for
                   every immediate subfolder of <dir> that holds a ${DEFAULT_CONFIG},
                   with that folder as --root and its file as --config, so a rule
                   set that ships inside a folder governs that folder wherever it
                   is copied. Dot-folders are skipped and nothing is entered below
                   one level. A subfolder without the file is listed in
                   \`ungoverned\` and does not fail, unless it holds an old config
                   file: that run exits 2. A folder whose config governs no file
                   fails (\`governsNothing\`) and prints one stderr line naming
                   the folder and the config. The answer is one JSON document,
                   \`command: "each"\`: \`each\`, \`runs\` (root, config, exit and the
                   response of each folder, as that folder would print it alone)
                   and \`ungoverned\`. A <dir> that does not exist is a usage
                   error. Exits 2 if any run cannot report, else 1 if any folder
                   has a violation, else 0. Cannot be combined with --root or
                   --config.
  --batch          query only; accepts one or more paths. result.results[n]
                   answers the raw paths[n], retaining duplicates and order.
                   A rejected config occupies result directly.
  --intents        query only; may combine with --batch. Keeps each Module's
                   ruleId and Rule intent, and every frontmatter field, allowed
                   value and heading entry that carries an intent, with its
                   field name, value, level, pattern or title, and presence.
                   Drops every other requirement key. The envelope says
                   \`intents: true\`. An invisible path and a rejected config
                   answer as they do without it.
  --now <iso>      the instant assess judges against, as RFC 3339 with an
                   explicit offset: \`2026-12-01T00:00:00Z\`. Defaults to the host
                   clock, and is echoed in the response either way — so a run you
                   did not pin can be replayed exactly by pinning what it echoed.

Assessing one file:
  \`assess\` is the only command that consults a clock, and it never reads one
  of its own accord: the instant arrives through --now and travels back in the
  answer. It reads the file and writes nothing.

    PROCEED    fresh, or beyond what any rule claims
    REVIEW     past its freshness date — carries your own sentence from the config
    FIX_FILE   a rule governs it and the file cannot say when it goes stale

  \`check\` stays clock-free, so a corpus cannot go red overnight on a tree
  nobody touched.

Writing indexes:
  \`${PROGRAM} index\` takes the folders from the config and nothing else:

    markdown:
      indexes:
        descriptionFile: index.md   # optional, this is the default
        folders:
          docs/:                    # trailing slash; \`./\` is the root
          docs/decision-records/:
            entryFields: [type, status]

  Each named folder gets an index.md listing the governed documents directly in
  it and the named folders directly below it, ordered by name. Link text is the
  frontmatter \`title\`, else \`name\`, else the file name. Title, description and
  \`entryFields\` are copied word for word, without the line break that ends a
  YAML block scalar. A folder's own title and description come from its
  descriptionFile file.
  Only the lines between these two markers change, and a missing index.md is
  created with both:

    <!-- indexes:start -->
    <!-- indexes:end -->

  The answer lists the files as \`written\`, \`unchanged\` and \`refused\`. A
  refusal is { path, refusal, field? }, where refusal is a code; stderr says each
  one in a sentence. Any refusal means that no file was written, unless
  \`written\` names it: the file system can still fail between two files.
  A config with no \`indexes:\` section, or one that names a dot folder or
  node_modules, is rejected with exit 2.

Checking indexes:
  With an \`indexes:\` section, \`check\` compares every named folder's index.md with
  what \`index\` would write now, and writes nothing. Text outside the markers
  never counts. The result then also has:

    indexes            one entry per folder with a finding: { folder, state }.
                       missing: there is no index.md. stale: its list differs.
                       refused: it cannot be built, and \`refused\` lists the
                       causes with the codes of \`index\`.
    uncheckedIndexes   the named folders whose index this run did not look at
    summary            checkedIndexes and invalidIndexes. The other three counts
                       stay about files.

  stderr says each finding in a sentence, then the command that updates the
  lists. Paths check the index of a folder when they reach a file that it reads:
  its index.md, a governed document directly in the folder, or the
  descriptionFile file of a named folder directly below it. A check
  scoped to one Module looks at no index, because a list holds the documents
  that any Module governs. --each checks the indexes of each folder's config.

Checking paths:
  \`${PROGRAM} check <path> [<path> ...]\` accepts files and directories, resolved from
  the current directory like --config. --root still names the full corpus.
  Missing paths and paths outside --root are usage errors.
  The report counts only governed files at or under the paths, once per file
  even when paths overlap. result.ungovernedPaths lists raw paths that reach
  no governed file, in input order; these neither count as passes nor affect
  the exit code. The envelope echoes paths as supplied, including on
  CONFIG_REJECTED, which carries no per-path report.
  Module and path scope compose. With no paths, the full report is unchanged.

Reading the output:
  Every command answers as JSON on stdout. This help text is the one exception.
  Every response names the Modules that ran in \`modules\`, so a clean run scoped
  to one Module is never mistaken for a clean full run.

    0  ran, nothing wrong
    1  ran, the corpus is wrong — only check and index ever exit this. A check
       scoped to one Module exits 1 only for that Module's in-scope findings.
       A check also exits 1 for a missing, stale or refused index in scope.
       An index exits 1 when it refused to write.
    2  could not report at all

  Exit 2 has two flavours, told apart by the channel and never by the number: a
  usage error puts the synopsis above on stderr and nothing on stdout, while a
  config it could not trust puts a CONFIG_REJECTED response on stdout and one
  line for each fault on stderr. Read stdout and you can always tell which
  happened. A usage error about a Module — an unknown name, a name with no
  command, a command the named Module does not implement, or a command no
  Module implements — adds one line after the synopsis naming the Modules or
  commands that would have worked.

Authoring a config:
  Nothing generates a config for you, and only \`index\` writes to your tree.
  Write \`${DEFAULT_CONFIG}\` at the repo root, then let
  \`${PROGRAM} query <path>\` judge it: a malformed config comes back with a fault
  code and its location inside the file, and a sound one comes back with the
  rule that governs the path. A path no rule matches is invisible — a correct
  answer, not an error.

References:
  README   https://github.com/hancrafted/markdown-harness#readme
  Issues   https://github.com/hancrafted/markdown-harness/issues
`;
