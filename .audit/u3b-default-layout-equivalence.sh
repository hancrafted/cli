#!/usr/bin/env bash
# The packs of a base commit and the packs of HEAD give the same HMOD-001..004, HCODE-004 and HDEP-002 verdicts on a default-layout target.
# Usage: SCRATCH_ROOT=<empty folder> [BASE=c6edc5b] bash .audit/u3b-default-layout-equivalence.sh   (needs dist/hancrafted built from HEAD)
cd "$(git rev-parse --show-toplevel)" || exit 9
BASE="${BASE:-c6edc5b}"; ROOT="${SCRATCH_ROOT:?set SCRATCH_ROOT to an empty folder}"
BIN="$PWD/dist/hancrafted"; AGBIN="$PWD/node_modules/.bin/archgate"
rm -rf "$ROOT/old" "$ROOT/new" "$ROOT/basepacks"; mkdir -p "$ROOT/basepacks"
git archive "$BASE" packages/adr/packs | tar -x -C "$ROOT/basepacks"

make_target() {
  local dir="$1" write
  mkdir -p "$dir"; git -C "$dir" init -q
  write() { mkdir -p "$dir/$(dirname "$1")"; printf '%s\n' "$2" > "$dir/$1"; }
  write harness.config.json '{ "baseBranch": "main", "sourceGlobs": ["src/**/*.ts"], "adrPacks": ["hmod"] }'
  write docs/source.md '# Source'
  write src/index.ts 'export const a = 1;'
  write src/lib/thing.ts 'export const t = 1;'
  write src/packages/index.ts 'export const i = 1;'
  write src/packages/utils.ts 'export const u = 1;'
  write src/packages/loose.ts 'export type Loose = number;'
  write src/packages/loose.pure.types.ts 'export const x = 1;'
  write src/packages/PriceEngine/index.ts 'export const p = 1;'
  write src/packages/billing/index.ts 'export const b = 1;'
  write src/packages/billing/invoice-total.ts 'export const it = 1;'
  write src/packages/billing/index.pure.ts 'export const ip = 1;'
  write src/packages/billing/lib/round.ts 'export const r = 1;'
  write src/packages/billing/lib/round.pure.types.ts 'export type R = number;'
  write src/packages/billing/lib/utils.pure.ts 'export const u = 1;'
  write src/packages/billing/helpers/x.pure.ts 'export const x = 1;'
  write src/packages/billing/lib/roundTotal.pure.ts 'export const rt = 1;'
  write src/packages/billing/lib/total.pure.ts $'export const t1 = Date.now();\nexport const t2 = Math.random();\nexport const t3 = new Date();\nexport const t4 = process.env.X;\nexport interface Total { a: 1 }'
  write src/packages/billing/lib/ok.pure.ts 'export const year = (at: Date): number => at.getUTCFullYear() + Math.max(0, 1);'
  write src/packages/billing/lib/invoice.types.ts $'export const zero = 0;\nimport { money } from \'./money.pure\';\nexport interface Invoice { a: 1 }'
  write src/packages/billing/lib/clock.impure.ts $'export interface Clock { now(): number }\nexport type Tick = number;\nexport enum Kind { A }'
  write src/packages/billing/lib/pointer.impure.ts $'// decision: HMOD-001 §9\nexport const p = 1;\n// evidence: docs/source.md\nexport const q = 2;\n// evidence: https://example.test/x\nexport const r = 3;'
  write src/packages/billing/lib/ok.test.ts 'export interface Fixture { a: 1 }'
  write src/packages/billing/tests/scenario.build.test.ts 'export const s = 1;'
  write src/packages/billing/lib/store.adapter.ts 'export const s = 1;'
  write src/packages/billing/lib/two-layer.pure.ts 'export const p = 1;'
  write package.json '{ "name": "target", "dependencies": { "left": "^1.0.0", "star": "*", "tilde": "~1.2.3" }, "devDependencies": { "exact": "1.0.0" } }'
  write packages/loose/package.json '{ "name": "loose", "dependencies": { "left": "^1.0.0" } }'
  write .npmrc 'save-prefix=^'
}

make_target "$ROOT/new"; make_target "$ROOT/old"
(cd "$ROOT/new" && "$BIN" adr sync >/dev/null)
mkdir -p "$ROOT/old/.archgate/adrs"
cp "$ROOT/basepacks/packages/adr/packs/adrs/"* "$ROOT/old/.archgate/adrs/"
cp "$ROOT/basepacks/packages/adr/packs/rules.d.ts" "$ROOT/old/.archgate/rules.d.ts"
cp "$ROOT/new/.archgate/config.json" "$ROOT/old/.archgate/config.json"

python3 - "$ROOT/old" "$ROOT/new" "$AGBIN" <<'PY'
import json, subprocess, sys
old_dir, new_dir, agbin = sys.argv[1:4]
def verdicts(target):
    found = {}
    for adr in ['HMOD-001', 'HMOD-002', 'HMOD-003', 'HMOD-004', 'HCODE-004', 'HDEP-002']:
        out = subprocess.run([agbin, 'check', '--adr', adr, '--output', 'json'], cwd=target, capture_output=True, text=True, stdin=subprocess.DEVNULL).stdout
        for rule in json.loads(out)['results']:
            for v in rule['violations']:
                found.setdefault(rule['adrId'] + ' ' + rule['ruleId'], set()).add((v['file'], v.get('line'), v['message'] if rule['adrId'] == 'HDEP-002' else ''))
    return found
old, new = verdicts(old_dir), verdicts(new_dir)
if not old and not new:
    sys.exit('no violations on either side: nothing compared')
same = True
for key in sorted(set(old) | set(new)):
    equal = old.get(key, set()) == new.get(key, set())
    same = same and equal
    print(key, 'old', len(old.get(key, ())), 'new', len(new.get(key, ())), 'IDENTICAL' if equal else 'DIFF')
sys.exit(0 if same else 1)
PY
