import os
import platform
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

tools = ".cache/compilers/node_modules/.bin/"
variants = {
    "locked": ["node_modules/.bin/tsc"],
    "tsc": [tools + "tsc"],
    "tsrs": [tools + "tsrs"],
    "fast": [tools + "tsrs", "--fast"],
}
print(platform.platform(), os.getloadavg(), os.cpu_count(), flush=True)
inputs = {}
samples = {}
errors = {}
with tempfile.TemporaryDirectory(dir=".cache") as scratch:
    for name, command in variants.items():
        print(name, subprocess.check_output(command + ["--version"], text=True).strip())
        files = subprocess.check_output(command + ["--listFilesOnly", "--pretty", "false"], text=True)
        inputs[name] = sorted(Path(f).name if "/@typescript/typescript-" in f or "/@tsrs/" in f else f
                              for f in files.splitlines())
        print(name, len(inputs[name]), "inputs")
        info = Path(scratch, name + ".tsbuildinfo")
        command.extend(["--noEmit", "--pretty", "false", "--tsBuildInfoFile", str(info)])
        for state in ("cold", "warm"):
            profile = subprocess.check_output(command + ["--extendedDiagnostics"], text=True)
            print(name, state, *[line for line in profile.splitlines() if line.startswith(
                ("Files:", "Parse time:", "Check time:", "Total time:", "Types:", "Instantiations:"))])
    for name in ("tsrs", "fast"):
        if inputs[name] != inputs["tsc"]:
            sys.exit(str(set(inputs[name]) ^ set(inputs["tsc"])))
    for trial in range(8):
        order = list(variants)
        offset = trial % len(order)
        for name in order[offset:] + order[:offset]:
            command = variants[name]
            info = Path(command[-1])
            info.unlink(missing_ok=True)
            for state in ("cold", "warm"):
                start = time.perf_counter()
                pid = os.posix_spawn(command[0], command, os.environ)
                _, status, usage = os.wait4(pid, 0)
                elapsed = (time.perf_counter() - start) * 1000
                if status or not info.is_file():
                    sys.exit(f"{name} {state} failed: {status}, {info.exists()}")
                rss = usage.ru_maxrss / (1048576 if sys.platform == "darwin" else 1024)
                samples.setdefault((name, state), []).append((elapsed, rss))
                print(trial, name, state, round(elapsed, 1), round(rss, 1), flush=True)
    with tempfile.NamedTemporaryFile(dir=".", suffix=".ts", prefix="tsrs-probe-", mode="w") as probe:
        probe.write("const value: number = 'bad';\nexport const bad = value.missing;\n")
        probe.flush()
        for name, command in variants.items():
            result = subprocess.run(command, text=True, capture_output=True)
            errors[name] = result.stdout + result.stderr
            print(name, result.returncode, errors[name])
            if not result.returncode or not all(code in errors[name] for code in ("TS2322", "TS2339")):
                sys.exit("missed diagnostic")
    for name, command in variants.items():
        subprocess.run(command, check=True)
        if name != "locked" and errors[name] != errors["tsc"]:
            sys.exit("diagnostics differ")
    for key, rows in samples.items():
        times, memory = zip(*rows)
        print(*key, "ms median/min/max, peak MiB median/min/max",
              *[round(f(values), 1) for values in (times, memory) for f in (statistics.median, min, max)])
