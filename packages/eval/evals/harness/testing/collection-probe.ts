export const NPX_STUB = `#!/usr/bin/env bash
set -euo pipefail
printf '%s|telemetry=%s,%s\\n' "$*" "\${DISABLE_TELEMETRY:-}" "\${DO_NOT_TRACK:-}" >>"$STUB_STATE/npx.log"
[[ $1 == --yes && $2 == skills@1.9.1 && $3 == add ]]
source=$4
shift 4
while (($#)); do
  if [[ $1 == --agent ]]; then agent=$2; fi
  shift
done
target=.agents/skills
if [[ $agent == claude-code ]]; then target=.claude/skills; fi
mkdir -p "$target"
cp -R "$source"/. "$target"
if [[ -n \${STUB_LEAVES_OUT:-} ]]; then rm -rf "\${target:?}/$STUB_LEAVES_OUT"; fi
printf '{}\\n' >skills-lock.json
`;

export const PROBE_SUITE_SETTINGS = `prompts:
  - '{{message}}'
tracing:
  enabled: true
  failOnReceiverStartFailure: true
  otlp:
    http:
      enabled: true
      host: 127.0.0.1
evaluateOptions:
  repeat: 3
tests: file://cases/*/*.json
`;
