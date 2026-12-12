"""Run the workflow entry point against a disposable Git history and post list."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from site_settings import ORIGIN

script = Path(__file__).with_name("preview_links.py").resolve()
with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=root, encoding="utf-8").strip()

    def commit(path, text):
        file = root / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text, encoding="utf-8")
        git("add", "--", path)
        git("-c", "user.email=qa@example.invalid", "-c", "user.name=QA", "commit", "-qm", "fixture")
        return git("rev-parse", "HEAD")

    git("init", "-q", "-b", "main")
    commit("content/Blog/other/index.md", "other")
    git("update-ref", "refs/remotes/origin/main", "HEAD")
    git("switch", "-qc", "draft/one")
    (root / "_site").mkdir()
    route = "/Blog/" + quote("推导 一") + "/"
    posts = [{"url": "/Blog/other/", "title": "Other draft", "draft": True},
             {"url": route, "title": "推导 [一]", "draft": True},
             {"url": "/Muse/music/", "title": "乐理"}]
    (root / "_site/posts.json").write_text(json.dumps(posts), encoding="utf-8")
    def links(before, branch="draft/one", alias="https://draft-one.example/"):
        (root / "event.json").write_text(json.dumps({"before": before}), encoding="utf-8")
        summary = root / "summary.md"
        summary.write_text("", encoding="utf-8")
        env = dict(os.environ, GITHUB_EVENT_PATH=str(root / "event.json"), GITHUB_REF_NAME=branch,
                   BRANCH_PREVIEW_URL=alias, PREVIEW_URL="https://single-build.example",
                   GITHUB_STEP_SUMMARY=str(summary), PYTHONUTF8="1")
        log = subprocess.check_output([sys.executable, str(script)], cwd=root, env=env, encoding="utf-8")
        assert log.strip() == summary.read_text(encoding="utf-8").strip()
        return [line for line in log.splitlines() if line.startswith("- [")]

    expected = [r"- [推导 \[一\]](https://draft-one.example" + route + ")"]
    first = commit("content/Blog/推导 一/index.md", "draft")
    assert links("0" * 40) == expected
    revised = commit("content/Blog/推导 一/index.md", "revised")
    assert links(first) == expected
    picture = commit("content/Blog/推导 一/assets/deep/image.png", "fixture")
    assert links(revised) == expected
    metadata = commit("content/Muse/music/post.yaml", "place: 南京")
    assert links(picture) == ["- [乐理](https://draft-one.example/Muse/music/)"]
    typst = commit("content/Muse/music/index.typ", "= 乐理")
    assert links(metadata, alias="") == ["- [乐理](https://single-build.example/Muse/music/)"]
    assert links(metadata, "main") == [f"- [乐理]({ORIGIN}/Muse/music/)"]
    commit("README.md", "no posts")
    assert links(typst) == []
    print("Stable single-article URLs verified for first push, revisions, assets, Typst and publication.")
