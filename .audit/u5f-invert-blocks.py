"""Invert describe(X){success,failure,edge} into success{X} failure{X} edge{X}.

Usage: python3 -I invert_blocks.py [--write] FILE...
Top-level text between describes, and declarations a describe holds before
its first block, are hoisted above the first describe, in order.
Leaves a file alone (prints NOOP) when its name does not end in .test.ts or
when it holds no top-level describe, so a grader or lib file is never rewritten.
Refuses (exit 1, prints reason) any file whose top-level describe holds
anything besides the three blocks and blank lines.
"""
import re, sys

TOP_OPEN = re.compile(r"^describe\((.+), \(\) => \{$")
TOP_CLOSE = "});"
SUB_OPEN = re.compile(r"^  describe\('(success|failure|edge) cases', \(\) => \{$")
SUB_CLOSE = "  });"
ORDER = ["success", "failure", "edge"]

def parse(lines):
    head, tops, i = [], [], 0
    while i < len(lines) and not TOP_OPEN.match(lines[i]):
        head.append(lines[i]); i += 1
    while i < len(lines):
        line = lines[i]
        if line.strip() == "":
            i += 1; continue
        m = TOP_OPEN.match(line)
        if not m:
            head.append(line); i += 1; continue
        name, blocks, pending = m.group(1), {}, []
        i += 1
        while lines[i] != TOP_CLOSE:
            sm = SUB_OPEN.match(lines[i])
            if lines[i].strip() == "":
                i += 1; continue
            if not sm:
                if not blocks:
                    head.append(lines[i][2:]); i += 1; continue
                if lines[i].lstrip().startswith("//"):
                    pending.append(lines[i]); i += 1; continue
                raise ValueError(f"line {i+1}: non-block text inside {name}: {lines[i]!r}")
            kind = sm.group(1)
            if kind in blocks:
                raise ValueError(f"line {i+1}: repeated {kind} in {name}")
            i += 1; body = list(pending); pending = []
            while lines[i] != SUB_CLOSE:
                body.append(lines[i]); i += 1
            blocks[kind] = body; i += 1
        if pending:
            raise ValueError(f"trailing comment inside {name}")
        if sorted(blocks) != sorted(ORDER):
            raise ValueError(f"{name} holds {sorted(blocks)}")
        tops.append((name, blocks)); i += 1
    return head, tops

def render(head, tops):
    out = list(head)
    while out and out[-1].strip() == "": out.pop()
    out.append("")
    for k, kind in enumerate(ORDER):
        out.append(f"describe('{kind} cases', () => {{")
        for j, (name, blocks) in enumerate(tops):
            if j: out.append("")
            out.append(f"  describe({name}, () => {{")
            out.extend(blocks[kind])
            out.append("  });")
        out.append("});")
        if k < 2: out.append("")
    return "\n".join(out) + "\n"

def main(argv):
    write = "--write" in argv
    bad = 0
    for path in [a for a in argv if a != "--write"]:
        if not re.search(r"\.test\.[cm]?[jt]sx?$", path):
            print(f"NOOP {path}: not a test file"); continue
        lines = open(path).read().rstrip("\n").split("\n")
        try:
            head, tops = parse(lines)
        except (ValueError, IndexError) as e:
            print(f"SKIP {path}: {e}"); bad += 1; continue
        if not tops:
            print(f"NOOP {path}: no top-level describe"); continue
        if write:
            open(path, "w").write(render(head, tops))
        print(f"OK {path} ({len(tops)} describe)")
    return 1 if bad else 0

sys.exit(main(sys.argv[1:]))
