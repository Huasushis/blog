"""Compile unwrapped Typst documents. Never reuse a final reader page as input."""
import json
import shutil
import subprocess
from functools import lru_cache
from pathlib import Path


@lru_cache(maxsize=1)
def version():
    return subprocess.check_output(["typst", "--version"], text=True).strip()


def snapshot(paths):
    return {p: [info.st_size, info.st_mtime_ns] for p in paths if (info := Path(p).stat())}


def cached(raw, stamp, command):
    try:
        data = json.loads(stamp.read_text(encoding="utf-8"))
        return (raw.is_file() and data["command"] == command and data["inputs"]
                and snapshot(data["inputs"]) == data["inputs"])
    except (OSError, KeyError, ValueError, TypeError):
        return False


def compile_file(source, output, args, force):
    """The CLI reports actual inputs, including read(), nested imports and package files."""
    raw = Path(".build-cache/typst") / source.with_suffix(output.suffix)
    stamp = raw.with_suffix(raw.suffix + ".json")
    deps = raw.with_suffix(raw.suffix + ".deps")
    command = [version(), *args[:-1]]
    hit = not force and cached(raw, stamp, command)
    if not hit:
        raw.parent.mkdir(parents=True, exist_ok=True)
        stamp.unlink(missing_ok=True)
        result = subprocess.run(["typst", *args[:-2], "--deps", str(deps),
                                 "--deps-format", "json", str(source), str(raw)],
                                capture_output=True, text=True, encoding="utf-8")
        if result.returncode:
            raise ValueError(f"{source}\n{result.stderr.strip()}")
        paths = set(json.loads(deps.read_text(encoding="utf-8"))["inputs"])
        paths.add(str(source))
        # Optional includes may have a missing dependency. In that case skip caching.
        if all(Path(p).is_file() for p in paths):
            stamp.write_text(json.dumps(dict(command=command, inputs=snapshot(sorted(paths)))), encoding="utf-8")
        deps.unlink(missing_ok=True)
    output.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(raw, output)
    return hit
