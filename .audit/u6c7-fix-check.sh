#!/usr/bin/env bash
# usage: .audit/u6c7-fix-check.sh <old-checkout> [new-checkout]
# Runs the U6c-7 review fixtures F1-F20 through init --yes --dry-run and a real init --yes,
# once per checkout, on identical fixtures, and prints one Markdown table row per fixture.
# A real run uses stub npm, npx and gh. "kept" means every value, line or byte the fixture
# committed is still in the tree after the real run; otherwise the lost items are named.
set -u
old=$1
new=${2:-$(cd "$(dirname "$0")/.." && pwd)}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/bin"
printf '#!/bin/sh\nexit 0\n' > "$work/bin/npm"
printf '#!/bin/sh\nexit 0\n' > "$work/bin/gh"
printf '#!/bin/sh\nmkdir -p .agents/skills/drive/scripts && [ -f .agents/skills/drive/scripts/drive.ts ] || echo "" > .agents/skills/drive/scripts/drive.ts\nexit 0\n' > "$work/bin/npx"
chmod +x "$work/bin/"*

kept_check() {
  node --input-type=module - "$1" "$2" <<'EOF'
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const [before, after] = process.argv.slice(2);
const lost = [];
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
function within(a, b, at) {
  if (isObject(a)) {
    if (!isObject(b)) return void lost.push(at || '/');
    for (const [k, v] of Object.entries(a)) {
      if (!Object.hasOwn(b, k)) lost.push(`${at}/${k}`);
      else within(v, b[k], `${at}/${k}`);
    }
    return;
  }
  if (Array.isArray(a)) {
    if (!Array.isArray(b)) return void lost.push(at);
    for (const item of a) if (!b.some((x) => JSON.stringify(x) === JSON.stringify(item))) lost.push(`${at}[${JSON.stringify(item)}]`);
    return;
  }
  if (JSON.stringify(a) !== JSON.stringify(b)) lost.push(at);
}
const parse = (t) => { try { return JSON.parse(t); } catch { return undefined; } };
function walk(dir, rel = '') {
  for (const name of readdirSync(join(before, rel))) {
    const r = rel ? `${rel}/${name}` : name;
    if (r === '.git') continue;
    if (lstatSync(join(before, r)).isDirectory()) { walk(dir, r); continue; }
    const target = join(after, r);
    if (!existsSync(target) || lstatSync(target).isDirectory()) { lost.push(r); continue; }
    const a = readFileSync(join(before, r));
    const b = readFileSync(target);
    if (a.equals(b)) continue;
    const ja = parse(a.toString('utf8'));
    const jb = parse(b.toString('utf8'));
    if (ja !== undefined && jb !== undefined) {
      const at = lost.length;
      within(ja, jb, '');
      for (let i = at; i < lost.length; i += 1) lost[i] = `${r}#${lost[i]}`;
      continue;
    }
    if (a.includes(0) || ja !== undefined) { lost.push(r); continue; }
    const lines = new Set(b.toString('utf8').replaceAll('\r\n', '\n').split('\n'));
    for (const line of a.toString('utf8').replaceAll('\r\n', '\n').split('\n')) if (line && !lines.has(line)) lost.push(`${r}: ${line}`);
  }
}
walk(before);
process.stdout.write(lost.length === 0 ? 'kept' : `lost ${lost.join(', ')}`);
EOF
}

fixture() {
  local dir=$1 setup=$2
  rm -rf "$dir"; mkdir -p "$dir"
  (cd "$dir" && git init -q -b main && git config user.email t@t && git config user.name t \
    && bash -c "$setup" && git add -A >/dev/null 2>&1 && git commit -qm fx --allow-empty)
}

first_line() {
  grep -E '^  - |^init: |Dry run' | head -1 | sed 's/|/\\|/g' | cut -c1-110
}

run() {
  local id=$1 name=$2 setup=$3 cells=''
  for side in old new; do
    local root; [ "$side" = old ] && root=$old || root=$new
    local d="$work/$id-$side"
    fixture "$d" "$setup"
    local dry; dry=$(cd "$d" && node "$root/packages/cli/src/main.ts" init --yes --dry-run 2>&1); local dc=$?
    cp -R "$d" "$d.before"
    local real; real=$(cd "$d" && PATH="$work/bin:$PATH" node "$root/packages/cli/src/main.ts" init --yes 2>&1); local rc=$?
    local said; said=$(printf '%s\n' "$dry" | first_line)
    cells="$cells | $dc: $said | $rc | $(kept_check "$d.before" "$d")"
  done
  printf '| %s %s%s |\n' "$id" "$name" "$cells"
}

printf '| fixture | old dry-run: first line | old real exit | old data | new dry-run: first line | new real exit | new data |\n'
printf '| --- | --- | --- | --- | --- | --- | --- |\n'
run F1 'engines scalar' 'echo "{\"name\":\"x\",\"engines\":\"node >= 18\"}" > package.json'
run F2 'permissions.allow scalar' 'mkdir .claude; echo "{\"permissions\":{\"allow\":\"Bash(*)\"}}" > .claude/settings.json'
run F3 'permissions scalar' 'mkdir .claude; echo "{\"permissions\":\"ask\"}" > .claude/settings.json'
run F4 'identical knip (setup: none)' 'true'
run F5 'differing knip' 'echo "{}" > knip.json'
run F6 'differing script' 'echo "{\"name\":\"x\",\"scripts\":{\"test\":\"jest\"}}" > package.json'
run F7 'npm test placeholder' 'echo "{\"name\":\"x\",\"scripts\":{\"test\":\"echo \\\"Error: no test specified\\\" && exit 1\"}}" > package.json'
run F8 'invalid settings json' 'mkdir .claude; echo "{not json" > .claude/settings.json'
run F9 'invalid package.json' 'echo "{not json" > package.json'
run F10 'binary at knip.json' 'printf "\x00\x01\x02\xff" > knip.json'
run F11 'binary at settings.json' 'mkdir .claude; printf "\x00\x01\xff" > .claude/settings.json'
run F12 'dir at knip.json' 'mkdir -p knip.json/x; touch knip.json/x/a'
run F13 'half markers npmrc' 'printf "# harness:begin\nsave-prefix=^\n" > .npmrc'
run F14 'named block before unnamed' 'printf "# harness:begin other\nmine=1\n# harness:end other\n# harness:begin\nsave-prefix=~\n# harness:end\n" > .npmrc'
run F15 'npmrc block differing body' 'printf "# harness:begin\nsave-prefix=^\n# harness:end\n" > .npmrc'
run F16 'duplicate markers' 'printf "# harness:begin\na\n# harness:end\n# harness:begin\nb\n# harness:end\n" > .npmrc'
run F17 'harness.config.json old version' 'echo "{\"hancraftedVersion\":\"0.0.1\"}" > harness.config.json'
run F18 'type commonjs placeholder' 'echo "{\"name\":\"x\",\"type\":\"commonjs\",\"main\":\"index.js\"}" > package.json'
run F19 'domains string in archgate config' 'mkdir .archgate; echo "{\"domains\":\"x\"}" > .archgate/config.json'
run F20 'CRLF identical knip (setup: none)' 'true'
