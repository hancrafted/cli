#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u5i-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

HARNESS=packages/eval/evals/harness
FAST="npx vitest run --project eval $HARNESS"
SLOW="npx vitest run --config vitest.slow.config.ts $HARNESS/promptfoo/run.slow.test.ts -t 'trace.content'"
CLAUDE=$HARNESS/adapters/claude.ts
COPILOT=$HARNESS/adapters/copilot.ts
AGENT=$HARNESS/cli-agent.ts
ARGS=$HARNESS/promptfoo/cli-args.pure.ts
PROVIDER=$HARNESS/promptfoo/provider-call.ts
SHIM=$HARNESS/promptfoo/shim-protocol.pure.ts
RUN=$HARNESS/promptfoo/run.ts
REPORT=$HARNESS/report.pure.ts
HELPTEXT=$HARNESS/promptfoo/command-args.pure.ts

RULE1="1 content stays out of traces unless the run asks"
RULE2="2 the flag reaches the agent child"
RULE3="3 the run says content is on"

plantswap "$RULE1" "Claude content is on by default" "$FAST/adapters/agent-environment.test.ts" "$CLAUDE" "const content = traceContent ? '1' : '0';" "const content = '1';"
plantswap "$RULE1" "Claude tool content is on by default" "$FAST/adapters/agent-environment.test.ts" "$CLAUDE" "OTEL_LOG_TOOL_CONTENT: content," "OTEL_LOG_TOOL_CONTENT: '1',"
plantswap "$RULE1" "Copilot span content is on by default" "$FAST/adapters/agent-environment.test.ts" "$COPILOT" "traceContent ? 'SPAN_ONLY' : 'NO_CONTENT'" "'SPAN_ONLY'"
plantswap "$RULE1" "the agent option defaults to content on" "$FAST/adapters/agent-environment.test.ts" "$AGENT" "options.traceContent === true" "options.traceContent !== false"
plantswap "$RULE1" "the shim defaults an absent flag to content on" "$FAST/promptfoo/provider-call.test.ts" "$PROVIDER" "traceContent: call.run.traceContent === true," "traceContent: call.run.traceContent !== false,"
plantswap "$RULE1" "the parser turns the flag on by default" "$FAST/promptfoo/cli-args.pure.test.ts" "$ARGS" "const traceContent = rest.includes('--trace-content');" "const traceContent = !rest.includes('--no-trace-content');"
plantswap "$RULE2" "the flag is ignored by Claude" "$FAST/adapters/agent-environment.test.ts" "$CLAUDE" "const content = traceContent ? '1' : '0';" "const content = '0';"
plantswap "$RULE2" "the flag is ignored by Copilot" "$FAST/adapters/agent-environment.test.ts" "$COPILOT" "traceContent ? 'SPAN_ONLY' : 'NO_CONTENT'" "'NO_CONTENT'"
plantswap "$RULE2" "the agent options drop the flag" "$FAST/adapters/agent-environment.test.ts" "$AGENT" "options.traceContent === true)," "false),"
plantswap "$RULE2" "the provider shim drops the flag" "$FAST/promptfoo/provider-call.test.ts" "$PROVIDER" "traceContent: call.run.traceContent === true," ""
plantswap "$RULE2" "the run context parser drops the flag" "$FAST/promptfoo/provider-call.test.ts" "$SHIM" "    (value.traceContent === undefined || typeof value.traceContent === 'boolean') &&" "    value.traceContent === undefined &&"
plantswap "$RULE2" "the run never writes the flag to run.json" "$SLOW" "$RUN" "    traceContent: args.traceContent," ""
plantswap "$RULE2" "the parser ignores --trace-content" "$FAST/promptfoo/cli-args.pure.test.ts" "$ARGS" "const traceContent = rest.includes('--trace-content');" "const traceContent = false;"
plantswap "$RULE2" "--trace-content is passed on to promptfoo" "$FAST/promptfoo/cli-args.pure.test.ts" "$ARGS" "argument !== '--regrade' && argument !== '--trace-content'" "argument !== '--regrade'"
plantswap "$RULE2" "--trace-content is allowed with --regrade" "$FAST/promptfoo/cli-args.pure.test.ts" "$ARGS" "if (regrade && traceContent) throw" "if (false) throw"
plantswap "$RULE3" "the help drops --trace-content from the usage line" "$FAST/promptfoo/command-args.pure.test.ts" "$ARGS" "[--regrade] [--trace-content] [--repo <dir>]" "[--regrade] [--repo <dir>]"
plantswap "$RULE3" "the help drops the explanation" "$FAST/promptfoo/command-args.pure.test.ts" "$HELPTEXT" "--trace-content puts prompt, response and tool content in that run's traces" "--trace-content is a flag"
plantswap "$RULE3" "the report note is dropped" "$FAST/report.pure.test.ts" "$REPORT" "...(options.traceContent === true ? [TRACE_CONTENT_NOTE, ''] : [])," ""
plantswap "$RULE3" "the report note is always written" "$FAST/report.pure.test.ts" "$REPORT" "options.traceContent === true ? [TRACE_CONTENT_NOTE, ''] : []" "[TRACE_CONTENT_NOTE, '']"
plantswap "$RULE3" "the run passes no flag to the report" "$SLOW" "$RUN" "{ traceContent: report.traceContent }" "{}"
plantswap "$RULE3" "the stderr notice is dropped" "$SLOW" "$RUN" "  if (args.traceContent) surroundings.io.err(TRACE_CONTENT_NOTICE);
" ""
