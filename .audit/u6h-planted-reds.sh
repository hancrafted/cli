#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6h-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

SRC=packages/init/src
RUN="npx vitest run"
EXISTING="$RUN $SRC/command/init-existing.test.ts"
SAFETY="$RUN $SRC/command/init-safety.test.ts"
COMMAND="$RUN $SRC/command/init-command.test.ts"
ARGS="$RUN $SRC/command/args.test.ts"
GUARD="$RUN $SRC/detect/guard.test.ts"
FILES="$RUN $SRC/apply/existing-files.test.ts"
LINES="$RUN $SRC/apply/line-endings.test.ts"
RULES="$RUN $SRC/update/oxlint-rules.test.ts"

J1="U6h init judges the project through update's decision table and refuses what it would replace"
J2="U6h init keeps what the project names with --keep and records it like update"
J3="U6h init --check previews with no prompt, no clean tree and no write"
J4="U6h an existing toolchain does not stop init, a recorded manifest does"
J5="U6h init refuses a path it cannot write through: a folder, a link or a file a command rewrites"
C1="U6h carry-over: project files keep their line endings, BOM and indent"
C2="U6h carry-over: a path that exists, a dangling link included, is never replaced by a seed"
C3="U6h carry-over: the line-ending pass touches only skill folders the run installed"
C4="U6h carry-over: an oxlintrc that tells nothing infers every rule"

plantswap "$J1" "the judge reads the shipped parts of no integration as conflicts: command writes ignored" "$EXISTING" "$SRC/command/judge.impure.ts" "...(keep ? [] : found.commandWrites.map((line) => \`conflict command \${line}\`))," ""
plantswap "$J1" "conflicts leave out skill folders and lock entries: the entries list is dropped" "$EXISTING" "$SRC/command/judge.impure.ts" "...conflictLines(proposal.entries, proposal.textOf)," ""
plantswap "$J1" "a reshaped list is named once per item" "$EXISTING" "$SRC/command/conflict-lines.pure.ts" "if (reshaped.has(key) && shown.has(reason)) return [];" ""
plantswap "$J1" "the npm placeholders are no known base" "$SAFETY" "$SRC/command/judge.impure.ts" "bases: placeholderBases(actions, digester(ports.hash))," "bases: {},"
plantswap "$J1" "a base is applied to a part that is absent" "$COMMAND" "$SRC/update/propose.impure.ts" "return current !== undefined && 'digest' in base" "return 'digest' in base"
plantswap "$J1" "an existing seed host is always taken as absent, so its parts are judged" "$SAFETY" "$SRC/command/judge.impure.ts" "(path) => ports.fs.kindOf(at(cwd, path), false) !== undefined" "(path) => false"
plantswap "$J1" "the host of a seed that does not exist yet is taken as present, so its parts are never recorded" "$EXISTING" "$SRC/command/judge.impure.ts" "(path) => ports.fs.kindOf(at(cwd, path), false) !== undefined" "(path) => true"
plantswap "$J1" "the conflict refusal loses its keep hint" "$GUARD" "$SRC/detect/guard.pure.ts" "run \`init --keep=<path>[,<path>...]\`" "run \`init --nothing\`"

plantswap "$J2" "a kept run writes through the greenfield writer and replaces the kept file" "$EXISTING" "$SRC/command/init-command.impure.ts" "(kept ? writeKept(chosen, planned, session) : applyPlan(chosen, planned, session))" "applyPlan(chosen, planned, session)"
plantswap "$J2" "a keep path that no tool part owns is reported as update" "$EXISTING" "$SRC/update/propose.impure.ts" "\`\${command}: --keep names" "\`update: --keep names"
plantswap "$J2" "the parser drops --keep" "$ARGS" "$SRC/command/args.pure.ts" "valueOf(argv, '--keep').map(pathsOf)" "[]"
plantswap "$J2" "a keep outside the tree is accepted" "$ARGS" "$SRC/command/args.pure.ts" "paths.some((list) => list === undefined) ? 'invalid'" "false ? 'invalid'"

plantswap "$J3" "--check needs a terminal" "$EXISTING" "$SRC/command/init-command.impure.ts" "yes || check || integrations !== undefined" "yes || integrations !== undefined"
plantswap "$J3" "--check writes like a plain run" "$EXISTING" "$SRC/command/init-command.impure.ts" "if (!args.dryRun && !args.check) return writeOut" "if (!args.dryRun) return writeOut"
plantswap "$J3" "--check refuses a dirty tree" "$EXISTING" "$SRC/command/init-command.impure.ts" "if (!args.check) assertSafeTree(tree);" "assertSafeTree(tree);"
plantswap "$J3" "an unknown integration id is accepted" "$ARGS" "$SRC/command/args.pure.ts" "ids.every((id) => KNOWN_IDS.includes(id))" "true"
plantswap "$J3" "--check beside --dry-run is accepted" "$ARGS" "$SRC/command/args.pure.ts" "if (check && argv.includes('--dry-run')) return USAGE_ARGS;" ""

plantswap "$J4" "an existing toolchain stops init again" "$GUARD" "$SRC/detect/guard.pure.ts" "      \`Package manager \"\${facts.packageManager}\" is not supported yet (npm only). Nothing was changed.\`,
    );
  }" "      \`Package manager \"\${facts.packageManager}\" is not supported yet (npm only). Nothing was changed.\`,
    );
  }
  if (facts.existing.length) throw new HarnessStop('existing toolchain');"
plantswap "$J4" "a recorded manifest no longer stops init" "$EXISTING" "$SRC/command/init-command.impure.ts" "ports.fs.kindOf(\`\${cwd}/\${MANIFEST_PATH}\` as AbsolutePath, false) !== undefined" "false"
plantswap "$J4" "the toolchain note is not printed" "$EXISTING" "$SRC/command/init-command.impure.ts" "[...toolchainNotes(facts), " "["

plantswap "$J5" "a folder where the harness writes a file is not refused" "$EXISTING" "$SRC/command/judge.impure.ts" "return kind === 'directory' || kind === 'other';" "return false;"
plantswap "$J5" "a link is no longer refused" "$EXISTING" "$SRC/command/judge.impure.ts" "fs.kindOf(at(cwd, path), false) === 'symlink'" "false"
plantswap "$J5" "a dangling link at a seed path is judged as an absent seed" "$EXISTING" "$SRC/command/judge.impure.ts" "&& !isDanglingSeed(part, ports.fs, cwd)" ""

plantswap "$C1" "a managed block is written with the line ending of the plan" "$FILES" "$SRC/apply/keep-layout.pure.ts" "return withLayout(edit(body), layout);" "return edit(body);"
plantswap "$C1" "package.json is printed with a fixed indent" "$FILES" "$SRC/apply/package-json.pure.ts" "return jsonPrinter(body, document)({ ...document, scripts });" "return JSON.stringify({ ...document, scripts }, null, 2) + '\\n';"
plantswap "$C1" "a merged JSON file is printed with a fixed indent" "$FILES" "$SRC/plan/json-merge.pure.ts" "return jsonPrinter(body, base)(without(mergeObjects(base, patch), removed));" "return JSON.stringify(without(mergeObjects(base, patch), removed), null, 2) + '\\n';"
plantswap "$C1" "appended lines ignore the file's line ending" "$FILES" "$SRC/apply/apply-files.impure.ts" "keepingLayout(existing === '' ? undefined : existing, (body = '') => appendedText(body, action.lines) ?? body)" "appendedText(existing, action.lines) ?? existing"

plantswap "$C2" "a path that is a dangling link counts as missing" "$FILES" "$SRC/apply/file-access.impure.ts" "fs.kindOf(path, false) !== undefined" "fs.kindOf(path, true) !== undefined"

plantswap "$C3" "the line-ending pass folds every locked skill folder" "$FILES" "$SRC/apply/line-endings.impure.ts" ".filter((folder) => !preexisting.has(folder))" ""
plantswap "$C3" "the folders present are read after the commands ran" "$FILES" "$SRC/apply/apply-commands.impure.ts" "preexisting: new Map(present).get(action.dir)," "preexisting: undefined,"

plantswap "$C4" "a root of null infers no rule" "$RULES" "$SRC/update/oxlint-rules.pure.ts" "if (!isObject(config)) return ALL_CLEAN_CODE_RULES;" "if (!isObject(config)) return [];"
plantswap "$C4" "a rules value that is not an object infers no rule" "$RULES" "$SRC/update/oxlint-rules.pure.ts" "if (!isObject(rules)) return ALL_CLEAN_CODE_RULES;" "if (!isObject(rules)) return [];"

F1="U6h fix: with husky, init refuses a core.hooksPath other than .husky/_"
F2="U6h fix: plain init installs only the dev dependencies the judge adds, and records the whole plan"
F3="U6h fix: a run with --keep lists each plan command it skipped, and each pinned dev dependency it left out"
F5="U6h fix: init output says init, a base applies only to a part that holds it, and no keep is offered for a link"

plantswap "$F1" "the hooksPath conflict is never raised" "$EXISTING" "$SRC/command/hooks-path.pure.ts" "hooksPath?.scope !== 'local' || huskyOwns(hooksPath, root)) return [];" "true) return [];"
plantswap "$F1" "init drops the hooksPath conflict" "$EXISTING" "$SRC/command/init-command.impure.ts" "    ...hooksPathConflicts(answers, facts.hooksPath, root),
" ""
plantswap "$F1" "detect never reads core.hooksPath" "$EXISTING" "$SRC/detect/detect.impure.ts" "    hooksPath: await hooksPathOf(ports, cwd),
" ""
plantswap "$F1" "a run without husky still refuses core.hooksPath" "$EXISTING" "$SRC/command/hooks-path.pure.ts" "if (!has({ answers }, 'husky') || hooksPath?.scope !== 'local'" "if (hooksPath?.scope !== 'local'"
plantswap "$F1" "husky's own .husky/_ is refused" "$EXISTING" "$SRC/command/hooks-path.pure.ts" "'local' || huskyOwns(hooksPath, root))" "'local')"

plantswap "$F2" "plain init installs every planned dev dependency" "$EXISTING" "$SRC/command/init-command.impure.ts" "const actions = judgedInstalls(plan, proposal.entries);" "const actions = plan;"
plantswap "$F2" "the manifest records only what was installed" "$EXISTING" "$SRC/command/init-command.impure.ts" "writeManifest(plan, session," "writeManifest(actions, session,"
plantswap "$F2" "an installDeps action keeps the specs the judge left" "$EXISTING" "$SRC/command/judged-installs.pure.ts" "const dev = action.dev.filter((spec) => added.has(specName(spec)));" "const dev = action.dev;"

plantswap "$F3" "a kept run prints no skipped list" "$EXISTING" "$SRC/command/init-command.impure.ts" "  await writeAll(planned.proposal, session, 'init');
  showSkipped(planned, session);" "  await writeAll(planned.proposal, session, 'init');"
plantswap "$F3" "a kept preview prints no skipped list" "$EXISTING" "$SRC/command/init-command.impure.ts" "  show(session, planned.proposal, { check: true, command: 'init' });
  showSkipped(planned, session);" "  show(session, planned.proposal, { check: true, command: 'init' });"
plantswap "$F3" "a shell word is printed unquoted" "$EXISTING" "$SRC/command/skipped-commands.pure.ts" "(PLAIN_WORD.test(word) ? word :" "(true ? word :"
plantswap "$F3" "a pinned dev dependency left out is not listed" "$EXISTING" "$SRC/command/skipped-commands.pure.ts" "return [...commands, ...(specs.length > 0 ? [\`npm install --save-dev \${specs.join(' ')}\`] : [])];" "return commands;"

plantswap "$F5" "init reports a reshaped value in update's words" "$EXISTING" "$SRC/command/conflict-lines.pure.ts" "report(entries, textOf, 'init')" "report(entries, textOf)"
plantswap "$F5" "init prints the adopt base line" "$EXISTING" "$SRC/update/setup.impure.ts" "command === 'init'" "false"
plantswap "$F5" "a placeholder base applies to a part that holds another value" "$EXISTING" "$SRC/update/propose.impure.ts" " && digest(current) === base.digest" ""
plantswap "$F5" "the link conflict gives no way out" "$EXISTING" "$SRC/command/judge.impure.ts" "; replace the link with the file it points to" ""
plantswap "$F5" "the refusal offers --keep for a link" "$EXISTING" "$SRC/detect/guard.pure.ts" "--keep takes no symbolic link, folder or git setting. " ""

DETECT="$RUN $SRC/detect/detect.test.ts"
HOSTILE_HOOKS='hooks=$(mktemp -d) && printf "#!/bin/sh\nexit 1\n" > "$hooks/pre-commit" && chmod +x "$hooks/pre-commit" && global=$(mktemp) && printf "[core]\n\thooksPath = %s\n" "$hooks" > "$global" && GIT_CONFIG_GLOBAL="$global"'
HOSTILE_GIT='global=$(mktemp) && printf "[core]\n\thooksPath = /somewhere/.githooks\n\tcommentChar = ;\n" > "$global" && GIT_CONFIG_GLOBAL="$global"'

G1="U6h fix 2: only a repo-local core.hooksPath conflicts with husky; a global or system one prints a note and leaves the exit code"
G2="U6h fix 2: the init and update tests run git with no global or system config, so the machine cannot change their result"
G3="U6h fix 2: husky 8's .husky value is a conflict that says to upgrade husky to 9 first"
G4="U6h fix 2: ./.husky/_, .husky/_/ and the repository's absolute .husky/_ count as husky's own folder"
G5="U6h fix 2: with skills, a repo-local core.commentChar or core.commentString starting with # is a conflict; a global one is not"

plantswap "$G1" "detect reads the effective hooksPath as the repository's own" "$EXISTING" "$SRC/detect/detect.impure.ts" "['config', '--local', '--get', 'core.hooksPath']" "['config', '--get', 'core.hooksPath']"
plantswap "$G1" "detect reads no inherited hooksPath" "$DETECT" "$SRC/detect/detect.impure.ts" "return inherited === undefined ? undefined : { scope: 'inherited', value: inherited };" "return undefined;"
plantswap "$G1" "init prints no note for a global hooksPath" "$EXISTING" "$SRC/command/init-command.impure.ts" ", ...hooksPathNotes(answers, facts.hooksPath, cwd)]" "]"
plantswap "$G1" "the way out unsets core.hooksPath in every config" "$EXISTING" "$SRC/command/hooks-path.pure.ts" "git config --local --unset core.hooksPath" "git config --unset core.hooksPath"

plantswap "$G2" "the tests' own git calls read the machine's config" "$HOSTILE_HOOKS $SAFETY" "$SRC/testing.ts" "return { ...Object.fromEntries(kept), ...pinnedGitConfig(NO_GLOBAL_GIT_CONFIG) };" "return Object.fromEntries(kept);"
plantswap "$G2" "the commands under test read the machine's config" "$HOSTILE_GIT $EXISTING" "$SRC/testing.ts" "const pins = pinnedGitConfig(globalConfig);" "const pins = {};"

plantswap "$G3" "husky 8's .husky gets the message for any other folder" "$EXISTING" "$SRC/command/hooks-path.pure.ts" "if (inRepository(value, root) === HUSKY_8_HOOKS_PATH) {" "if (false) {"

plantswap "$G4" "an absolute path is not read against the repository root" "$EXISTING" "$SRC/command/hooks-path.pure.ts" "isAbsolute(value) ? relative(root, value) : value" "value"
plantswap "$G4" "a ./ prefix is not normalised" "$EXISTING" "$SRC/command/hooks-path.pure.ts" "return normalize(" "return ("
plantswap "$G4" "a trailing slash is kept" "$EXISTING" "$SRC/command/hooks-path.pure.ts" ".replace(TRAILING_SEPARATORS, '')" ""

plantswap "$G5" "init drops the comment char conflict" "$EXISTING" "$SRC/command/init-command.impure.ts" "    ...commentCharConflicts(answers, facts.localCommentSettings),
" ""
plantswap "$G5" "no comment setting is refused" "$EXISTING" "$SRC/command/comment-char.pure.ts" ".filter(({ value }) => value.startsWith('#'))" ".filter(() => false)"
plantswap "$G5" "a run without skills refuses a # comment char" "$EXISTING" "$SRC/command/comment-char.pure.ts" "  if (!has({ answers }, 'skills')) return [];
" ""
plantswap "$G5" "detect reads the global comment settings as the repository's" "$DETECT" "$SRC/detect/detect.impure.ts" "['config', '--local', '--get', key]" "['config', '--get', key]"
plantswap "$G5" "detect reads only core.commentChar" "$EXISTING" "$SRC/detect/detect.impure.ts" "const COMMENT_KEYS = ['core.commentChar', 'core.commentString'];" "const COMMENT_KEYS = ['core.commentChar'];"
