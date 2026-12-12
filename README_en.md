# huasushis.net

[中文](README.md) · [Writing](PUBLISHING.md) · [Syntax](docs/formats.md) · [Maintenance](docs/maintaining.md)

A personal static site with Markdown and Typst posts. Install [uv](https://docs.astral.sh/uv/) and Typst 0.14.2. CI uses Noto CJK. From the repository root run

```sh
uv run build.py new Blog/example --title "Example" --format md
uv run build.py check
uv run build.py preview Blog/example
```

Use `--format typ` for Typst. Edit `content/Blog/example/index.md` or `index.typ` and its `post.yaml`. Change `Blog` to `Muse` for essays. Put local images in `assets/` next to the post. See [working examples](examples/). The preview opens the article on localhost. Rebuild with `uv run build.py build --drafts` and refresh after edits.

Push a `draft/slug` branch for a per-article Pages link in the Actions summary. Branch sources are public in a public repository. Verify dates, links and math before setting `draft: false`. Production builds use `uv run build.py build -f` and publish `_site/`. The [deployment workflow](.github/workflows/deploy.yml) skips Pages for forks unless a project is configured.

The original template and code carry the [MIT license](LICENSE). See the [credits](README.md#来源) for third-party assets. Replace personal posts, images and account settings before reusing the site.
