#!/usr/bin/env bash
# Usage: u6c5-fix-repros.sh <scratch dir> [binary]. Reproduces review findings F1 (a, b, c) and F2 on fresh scratch clones of refine-dogfood.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCRATCH="${1:?scratch dir}"
BIN="${2:-$HERE/dist/hancrafted}"
SRC="${DOGFOOD_SRC:-$HOME/Developer/refine-dogfood}"
mkdir -p "$SCRATCH/shim"
printf '#!/bin/sh\nexit 1\n' > "$SCRATCH/shim/gh"
chmod +x "$SCRATCH/shim/gh"
export PATH="$SCRATCH/shim:$PATH"
commit() { git add -A && git -c user.email=t@example.com -c user.name=scratch commit -qm "$1"; }
quiet() { "$BIN" "$@" 2>&1 | grep -E '^(conflict|replace|create|delete|effect|update:)' | grep -v '^    '; return "${PIPESTATUS[0]}"; }
EDIT='an edit the user made by hand'

converged() {
  local clone="$SCRATCH/$1"
  rm -rf "$clone"
  git clone -q "$SRC" "$clone" && cp -R "$SRC/node_modules" "$clone/node_modules"
  cd "$clone" || exit 9
  "$BIN" update --keep=.fallowrc.json --force=evals/harness/metadata.pure.ts >/dev/null 2>&1
  commit 'update to the binary under test'
}

edit_skill() { printf '\n%s\n' "$EDIT" >> ".agents/skills/$1/SKILL.md"; }

kept() { grep -q "$EDIT" ".agents/skills/$1/SKILL.md" && echo kept || echo "replaced by the pinned version"; }

user_skill() {
  node -e '
const fs = require("fs");
const lock = JSON.parse(fs.readFileSync("skills-lock.json", "utf8"));
lock.skills["my-grill"] = { ...lock.skills["grill-me"], skillName: "grill-me" };
fs.writeFileSync("skills-lock.json", JSON.stringify(lock, null, 2) + "\n");'
  cp -R .agents/skills/grill-me .agents/skills/my-grill
  sed -i '' 's/^name: grill-me$/name: my-grill/' .agents/skills/my-grill/SKILL.md
  local hash
  hash=$(node --input-type=module -e "
import { createHash } from 'node:crypto';
import { skillFolderHash } from '$HERE/packages/init/src/update/skill-folder.pure.ts';
import { skillFiles } from '$HERE/packages/init/src/update/skill-folders.impure.ts';
import { nodePorts, sourceTreeRoot, treeAssets } from '$HERE/packages/host/src/index.ts';
const fs = nodePorts(treeAssets(sourceTreeRoot())).fs;
console.log(skillFolderHash(skillFiles(fs, process.cwd() + '/.agents/skills/my-grill'), (t) => createHash('sha256').update(t).digest('hex')));")
  node -e '
const fs = require("fs");
const lock = JSON.parse(fs.readFileSync("skills-lock.json", "utf8"));
lock.skills["my-grill"].computedHash = process.argv[1];
fs.writeFileSync("skills-lock.json", JSON.stringify(lock, null, 2) + "\n");' "$hash"
  commit 'the user adds a skill of their own'
}

older_ask_matt() {
  node -e '
const fs = require("fs");
const { createHash } = require("crypto");
const sha = (text) => `sha256:${createHash("sha256").update(text).digest("hex")}`;
const lock = JSON.parse(fs.readFileSync("skills-lock.json", "utf8"));
const manifest = JSON.parse(fs.readFileSync(".hancrafted/manifest.json", "utf8"));
lock.skills["ask-matt"] = { ...lock.skills["ask-matt"], ref: "older-ref" };
fs.writeFileSync("skills-lock.json", JSON.stringify(lock, null, 2) + "\n");
manifest.parts["skill:ask-matt"] = { digest: sha(JSON.stringify(lock.skills["ask-matt"])), policy: "tool" };
for (const part of Object.values(manifest.parts)) delete part.tree;
fs.writeFileSync(".hancrafted/manifest.json", JSON.stringify(manifest, null, 2) + "\n");'
  commit 'an older ask-matt entry and a manifest that records no skill tree'
}

printf '## F1 (a) a user-owned skill edited, an install due because a curated folder is missing\n\n```\n'
converged f1a && user_skill
edit_skill my-grill; rm -rf .agents/skills/ask-matt; commit 'edit my-grill, lose ask-matt'
quiet update; printf 'update exit %s\nmy-grill edit: %s\n```\n\n' "$?" "$(kept my-grill)"

printf '## F1 (b) a curated skill edited, an install due because another curated folder is missing\n\n```\n'
converged f1b
edit_skill cleanup; rm -rf .agents/skills/ask-matt; commit 'edit cleanup, lose ask-matt'
quiet update; printf 'update exit %s\ncleanup edit: %s\n```\n\n' "$?" "$(kept cleanup)"

printf '## F1 (c) a curated skill edited, a changed entry reinstalled, the manifest records no tree\n\n```\n'
converged f1c && older_ask_matt
edit_skill cleanup; commit 'edit cleanup'
quiet update; printf 'update exit %s\ncleanup edit: %s\n```\n\n' "$?" "$(kept cleanup)"

printf '## F1 (c) taken by --force=.agents/skills/cleanup\n\n```\n'
quiet update --force=.agents/skills/cleanup; printf 'update exit %s\ncleanup edit: %s\n```\n\n' "$?" "$(kept cleanup)"

printf '## F2 save-exact=true in the user npm config, an older fallow range\n\n```\n'
converged f2
node "$HERE/.audit/u6c5-dogfood-drift.mjs" "$PWD" >/dev/null
git checkout -q -- skills-lock.json
node -e '
const fs = require("fs");
const m = JSON.parse(fs.readFileSync(".hancrafted/manifest.json", "utf8"));
const lock = JSON.parse(fs.readFileSync("skills-lock.json", "utf8"));
const { createHash } = require("crypto");
m.parts["skill:ask-matt"] = { digest: `sha256:${createHash("sha256").update(JSON.stringify(lock.skills["ask-matt"])).digest("hex")}`, policy: "tool" };
fs.writeFileSync(".hancrafted/manifest.json", JSON.stringify(m, null, 2) + "\n");'
commit 'an older fallow range'
export npm_config_save_exact=true
quiet update; printf 'update exit %s\n' "$?"
printf 'package.json fallow: %s\n' "$(jq -r .devDependencies.fallow package.json)"
commit 'after update'
quiet update; printf 'second update exit %s\n' "$?"
quiet update --check; printf 'check exit %s\n```\n' "$?"
unset npm_config_save_exact
