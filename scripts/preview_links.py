"""Write direct article preview links for the author and connected AI tools."""
import json
import os
import sys
import re
import subprocess
from pathlib import Path
from urllib.parse import unquote

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from site_settings import ORIGIN


def changed_files(event, branch):
    before = event.get("before", "")
    if re.fullmatch(r"[a-f0-9]{40}", before) and before.strip("0") and not event.get("forced"):
        revisions = [before, "HEAD"]
    elif branch.startswith("draft/"):
        # A branch can be created with several commits in its first push.
        revisions = ["refs/remotes/origin/main...HEAD"]
    else:
        return []
    paths = subprocess.check_output(
        ["git", "diff", "--name-only", "--no-renames", "-z", *revisions, "--", "content"],
        encoding="utf-8",
    )
    return paths.rstrip("\0").split("\0") if paths else []


def article_links(posts, changed, env):
    if env.get("GITHUB_REF_NAME") in {"main", "master"}:
        base = ORIGIN
    else:
        base = (env.get("BRANCH_PREVIEW_URL") or env["PREVIEW_URL"]).rstrip("/")
    links = []
    for post in posts:
        source_dir = "content" + unquote(post["url"])
        if not any(path.startswith(source_dir) for path in changed):
            continue
        title = re.sub(r"([\\\[\]])", r"\\\1", post["title"]).replace("\n", " ").replace("\r", " ")
        links.append(f'- [{title}]({base}{post["url"]})')
    return links


def main():
    posts = json.loads(Path("_site/posts.json").read_text(encoding="utf-8"))
    event_file = os.environ.get("GITHUB_EVENT_PATH")
    event = json.loads(Path(event_file).read_text(encoding="utf-8")) if event_file else {}
    branch = os.environ.get("GITHUB_REF_NAME", "")
    links = article_links(posts, changed_files(event, branch), os.environ)
    heading = "已发布文章" if branch in {"main", "master"} else "单篇文章预览"
    lines = [f"## {heading}", "", *(links or ["本次没有匹配到可展示的文章。"]), ""]
    output = "\n".join(lines)
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as stream:
            stream.write(output)
    print(output)


if __name__ == "__main__":
    main()
