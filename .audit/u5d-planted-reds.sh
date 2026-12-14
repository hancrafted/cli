#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u5d-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
  git clean -qfd packages scripts .archgate .audit >/dev/null
}

H=packages/eval/evals/harness
S=packages/eval/src
CONCURRENT='sh .audit/u5b-fake-cli-baseline.sh cli'
CONCURRENT_BINARY='npm run -s gen:embedded >/dev/null && npm run -s build:bin >/dev/null && sh .audit/u5b-fake-cli-baseline.sh cli dist/hancrafted'
RUN_CONFIG='npx vitest run --project eval run-config.pure'
EXPORT_ENV='npx vitest run --project eval export-environment'
MACHINE='npx vitest run --project host node-machine'
SLOT='npx vitest run --project eval agent-slot slot-wiring'

plantswap "1 each run has its own receiver port" "the run takes port 4318 again (node entry, two runs at once)" "$CONCURRENT" $H/promptfoo/run.ts 'await ports.machine.freeLoopbackPort()' '4318'
plantswap "1 each run has its own receiver port" "the run takes port 4318 again (built binary, two runs at once)" "$CONCURRENT_BINARY" $H/promptfoo/run.ts 'await ports.machine.freeLoopbackPort()' '4318'
plantswap "2 the run's port reaches promptfoo" "the run's config copy keeps no port" "$RUN_CONFIG" $H/promptfoo/run-config.pure.ts "document.setIn([...RECEIVER_PATH, 'port'], receiverPort)" 'undefined'
plantswap "2 the run's port reaches promptfoo" "the run's config copy keeps no port (two runs at once)" "$CONCURRENT" $H/promptfoo/run-config.pure.ts "document.setIn([...RECEIVER_PATH, 'port'], receiverPort)" 'undefined'
plantswap "3 the run's port reaches the agent CLI" "the exported endpoint is fixed to 4318" "$EXPORT_ENV" $H/traces/export-environment.pure.ts 'http://127.0.0.1:${port}' 'http://127.0.0.1:4318'
plantswap "3 the run's port reaches the agent CLI" "the provider hands the agent port 4318" "$CONCURRENT" $H/promptfoo/provider-call.ts 'receiverPort: call.run.receiverPort,' 'receiverPort: 4318,'
plantswap "4 a free port is free" "the host hands out port 4318 every time" "$MACHINE" packages/host/src/lib/node-machine.impure.ts 'server.listen(0, LOOPBACK' 'server.listen(4318, LOOPBACK'
plantswap "5 agent calls hold a slot" "an agent call takes no slot" "$SLOT" $S/index.ts "underAgentSlot({ slots: ports.slots, cwd, label: 'eval:agent' }, answer)" 'answer()'
plantswap "5 agent calls hold a slot" "a judge call takes no slot" "$SLOT" $S/index.ts "underAgentSlot({ slots: ports.slots, cwd, label: 'eval:judge' }, () =>" '(() =>'
plantswap "5 agent calls hold a slot" "the slot is never given back" "$SLOT" $S/lib/agent-slot.impure.ts '    lease.release();' '    void lease;'
