#!/usr/bin/env bash
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCRATCH="${1:?scratch dir}"; BIN="${2:-$HERE/dist/hancrafted}"; SRC="${DOGFOOD_SRC:-$HOME/Developer/refine-dogfood}"
CASE="${3:-all}"
mkdir -p $SCRATCH/shim; printf '#!/bin/sh\nexit 1\n' > $SCRATCH/shim/gh; chmod +x $SCRATCH/shim/gh; export PATH="$SCRATCH/shim:$PATH"
commit() { git add -A && git -c user.email=t@example.com -c user.name=scratch commit -qm "$1"; }
quiet() { "$BIN" "$@" 2>&1 | grep -E '^(conflict|replace|create|delete|effect|update:|kept|    )' ; return "${PIPESTATUS[0]}"; }
converged() { local c=$SCRATCH/$1; rm -rf $c; git clone -q $SRC $c && cp -R $SRC/node_modules $c/node_modules; cd $c || exit 9; $BIN update --keep=.fallowrc.json --force=evals/harness/metadata.pure.ts >/dev/null 2>&1; commit converged; }
EDIT='USER EDIT by hand'
kept() { grep -q "$EDIT" "$1" 2>/dev/null && echo kept || echo LOST; }

case "$CASE" in all|n1)
echo "## N1 .claude/skills/ask-matt is a link to the user's own folder outside the repo; .agents/skills/ask-matt missing"
converged n1
OWN=$SCRATCH/n1-own-ask-matt; rm -rf $OWN; cp -R .agents/skills/ask-matt $OWN; echo "$EDIT" >> $OWN/SKILL.md
rm .claude/skills/ask-matt && ln -s $OWN .claude/skills/ask-matt
rm -rf .agents/skills/ask-matt; commit n1
quiet update; echo "update exit $?"
echo "link now -> $(readlink .claude/skills/ask-matt)"; echo "own folder edit: $(kept $OWN/SKILL.md)"
quiet update --force=.claude/skills/ask-matt; echo "update --force=.claude/skills/ask-matt exit $?"; echo "link now -> $(readlink .claude/skills/ask-matt)"; echo "own folder edit: $(kept $OWN/SKILL.md)"
;; esac

case "$CASE" in all|n2)
echo "## N2 user's own skill whose frontmatter name is not a folder name ('Deploy Helper'); install due"
converged n2
mkdir -p $SCRATCH/n2-src/deploy && printf -- '---\nname: Deploy Helper\ndescription: deploys\n---\n\nbody\n' > $SCRATCH/n2-src/deploy/SKILL.md
npx --yes skills@1.9.1 add $SCRATCH/n2-src/deploy --agent claude-code --yes >/dev/null 2>&1; echo "skills add exit $?"
node -e 'const l=require("./skills-lock.json");console.log("lock keys:",Object.keys(l.skills).filter(k=>/eploy/.test(k)))'; ls -d .agents/skills/*eploy* .claude/skills/*eploy* 2>&1
commit 'own skill added'
OWNED=.agents/skills/deploy-helper; [ -d "$OWNED" ] || OWNED=.claude/skills/deploy-helper
echo "the skill sits in $OWNED"; echo "$EDIT" >> "$OWNED/SKILL.md"; commit 'edit own skill'; git show --stat HEAD | tail -1
rm -rf .agents/skills/ask-matt; commit 'ask-matt missing'
quiet update; echo "update exit $?"; echo "own skill edit: $(kept "$OWNED/SKILL.md")"
quiet update --force="$OWNED"; echo "update --force=$OWNED exit $?"; echo "own skill edit after the force: $(kept "$OWNED/SKILL.md")"
;; esac

case "$CASE" in all|n3)
echo "## N3 version 1 lock, an edited curated folder (cleanup), install due (ask-matt missing)"
converged n3
node -e '
const fs=require("fs"),path=require("path"),{createHash}=require("crypto");
function legacy(dir){const files=[];const walk=(d)=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const f=path.join(d,e.name);if(e.isDirectory()){if(e.name===".git"||e.name==="node_modules")continue;walk(f);}else if(e.isFile())files.push({rel:path.relative(dir,f).split("\\").join("/"),c:fs.readFileSync(f)});}};walk(dir);files.sort((a,b)=>a.rel.localeCompare(b.rel));const h=createHash("sha256");for(const f of files){h.update(f.rel);h.update(f.c);}return h.digest("hex");}
const lock=JSON.parse(fs.readFileSync("skills-lock.json","utf8"));lock.version=1;
for(const [n,e] of Object.entries(lock.skills)){const d=".agents/skills/"+n;if(fs.existsSync(d+"/SKILL.md"))e.computedHash=legacy(d);}
fs.writeFileSync("skills-lock.json",JSON.stringify(lock,null,2)+"\n");const m=JSON.parse(fs.readFileSync(".hancrafted/manifest.json","utf8"));for(const [n,e] of Object.entries(lock.skills)){const k="skill:"+n;if(m.parts[k])m.parts[k].digest="sha256:"+createHash("sha256").update(JSON.stringify(e)).digest("hex");}fs.writeFileSync(".hancrafted/manifest.json",JSON.stringify(m,null,2)+"\n");'
commit v1
echo "$EDIT" >> .agents/skills/cleanup/SKILL.md; rm -rf .agents/skills/ask-matt; commit n3
quiet update; echo "update exit $?"
quiet update --force; echo "update --force exit $?"
quiet update --keep=skills-lock.json; echo "update --keep=skills-lock.json exit $?"; git status --porcelain | head -5
echo "cleanup edit: $(kept .agents/skills/cleanup/SKILL.md)"
quiet update --force=.agents/skills/cleanup; echo "update --force=.agents/skills/cleanup exit $?"
echo "cleanup edit after the named force: $(kept .agents/skills/cleanup/SKILL.md)"; echo "lock version: $(node -p 'require("./skills-lock.json").version')"
commit 'took cleanup back'; quiet update; echo "second update exit $?"; quiet update --check; echo "check exit $?"
;; esac
