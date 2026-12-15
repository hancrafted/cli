#!/usr/bin/env bash
# Usage: u6c5-fix2-repros.sh <scratch dir> [binary]. Reproduces the second U6c-5 review's S1 to S4 on fresh scratch clones of refine-dogfood.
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
quiet() { "$BIN" "$@" 2>&1 | grep -E '^(conflict|replace|create|delete|effect|kept|update:)'; return "${PIPESTATUS[0]}"; }
EDIT='an edit the user made by hand'

converged() {
  local clone="$SCRATCH/$1"
  rm -rf "$clone"
  git clone -q "$SRC" "$clone" && cp -R "$SRC/node_modules" "$clone/node_modules"
  cd "$clone" || exit 9
  "$BIN" update --keep=.fallowrc.json --force=evals/harness/metadata.pure.ts >/dev/null 2>&1
  commit 'update to the binary under test'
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
fs.writeFileSync(".hancrafted/manifest.json", JSON.stringify(manifest, null, 2) + "\n");'
  commit 'an older ask-matt entry'
}

own_copy() {
  rm .claude/skills/"$1"
  cp -R .agents/skills/"$1" .claude/skills/"$1"
  printf '\n%s\n' "$EDIT" >> .claude/skills/"$1"/SKILL.md
  commit "the user keeps their own copy of $1"
}

kept() { grep -q "$EDIT" "$1" 2>/dev/null && echo kept || echo LOST; }

printf '## S1 own copy at .claude/skills/cleanup, ask-matt entry changed\n\n```\n'
converged s1 && own_copy cleanup && older_ask_matt
quiet update; printf 'update exit %s\ncopy edit: %s\n```\n\n' "$?" "$(kept .claude/skills/cleanup/SKILL.md)"

printf '## S1b own copy at .claude/skills/ask-matt, ask-matt entry changed\n\n```\n'
converged s1b && own_copy ask-matt && older_ask_matt
quiet update; printf 'update exit %s\ncopy edit: %s\n```\n\n' "$?" "$(kept .claude/skills/ask-matt/SKILL.md)"

printf '## S1c own copy at .claude/skills/ask-matt, its .agents/skills folder missing\n\n```\n'
converged s1c && own_copy ask-matt
rm -rf .agents/skills/ask-matt; commit 'ask-matt folder gone'
quiet update; printf 'update exit %s\ncopy edit: %s\n' "$?" "$(kept .claude/skills/ask-matt/SKILL.md)"
quiet update --force=.claude/skills/ask-matt; printf 'update --force=.claude/skills/ask-matt exit %s\n.claude/skills/ask-matt is a link: %s\n```\n\n' "$?" "$(test -L .claude/skills/ask-matt && echo yes || echo no)"

printf '## S2 bare --force with an edited curated folder and a missing one\n\n```\n'
converged s2
printf '\n%s\n' "$EDIT" >> .agents/skills/cleanup/SKILL.md; rm -rf .agents/skills/ask-matt; commit s2
quiet update --force; printf 'update --force exit %s\n```\n\n' "$?"

printf '## S3 the user uninstalls cleanup (lock entry and folder) and keeps the removal\n\n```\n'
converged s3
node -e 'const fs=require("fs");const l=JSON.parse(fs.readFileSync("skills-lock.json","utf8"));delete l.skills["cleanup"];fs.writeFileSync("skills-lock.json",JSON.stringify(l,null,2)+"\n")'
rm -rf .agents/skills/cleanup .claude/skills/cleanup; commit uninstall
quiet update --keep=skills-lock.json; printf 'update --keep=skills-lock.json exit %s\n' "$?"; commit kept
quiet update --check; printf 'check exit %s\n' "$?"
quiet update; printf 'second update exit %s\ncleanup folder: %s\n```\n\n' "$?" "$(test -d .agents/skills/cleanup && echo back || echo absent)"

printf '## S4 SKILL.md is a link out of the folder, a notes file beside it, an install due\n\n```\n'
converged s4
mkdir -p docs/mine && cp .agents/skills/cleanup/SKILL.md docs/mine/cleanup.md && printf '\n%s\n' "$EDIT" >> docs/mine/cleanup.md
rm .agents/skills/cleanup/SKILL.md && ln -s ../../../docs/mine/cleanup.md .agents/skills/cleanup/SKILL.md && echo 'my notes' > .agents/skills/cleanup/NOTES.md
commit s4 && older_ask_matt
quiet update; printf 'update exit %s\nnotes: %s\n```\n' "$?" "$(test -f .agents/skills/cleanup/NOTES.md && echo kept || echo LOST)"
