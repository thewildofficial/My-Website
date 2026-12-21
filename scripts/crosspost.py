# /// script
# requires-python = ">=3.10"
# dependencies = ["beautifulsoup4==4.14.3", "Pillow>=11.3"]
# ///
"""Run uv run scripts/crosspost.py to copy new public essays into Hugo."""
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime
from pathlib import Path
from PIL import Image
from xml.etree import ElementTree
from bs4 import BeautifulSoup, Comment

ROOT = Path(__file__).resolve().parents[1]
PUBLICATION = "https://abanhasan.substack.com"


def fetch(url):
    return subprocess.check_output(["curl", "-fsSL", "--proto", "=https",
                                    "--retry", "2", "--max-time", "60", url])


def image(url):
    if not url.startswith("https://substackcdn.com/"):
        raise ValueError(f"Review image host: {url}")
    data = fetch(url)
    for magic, ext in [(b"\xff\xd8\xff", "jpg"), (b"\x89PNG", "png"),
                       (b"GIF8", "gif"), (b"RIFF", "webp")]:
        if data.startswith(magic):
            return data, ext
    raise ValueError(f"Unexpected image type: {url}")


def import_post(item):
    link = item.findtext("link", "")
    slug = link.removeprefix(PUBLICATION + "/p/")
    if not re.fullmatch(r"[a-z0-9-]+", slug) or not link.startswith(PUBLICATION + "/p/"):
        raise ValueError(link)
    posts = ROOT / "content/posts"
    target = posts / (slug + ".html")
    if any(posts.glob(slug + ".*")) or (posts / slug).exists():
        return
    body = item.findtext("{http://purl.org/rss/1.0/modules/content/}encoded")
    if not body or "paywall" in body or item.findtext("{*}creator") != "Aban":
        print("Review separately:", link)
        return
    soup = BeautifulSoup(body, "html.parser")
    for tag in soup.select(".subscription-widget-wrap-editor, script, style, form, button, svg"):
        tag.decompose()
    for comment in soup.find_all(string=lambda x: isinstance(x, Comment)):
        comment.extract()
    for tag in soup.select("a"):
        if tag.img or not tag.get("href", "").startswith(("https://", "http://")):
            tag.unwrap()
        else:
            tag.attrs = {"href": tag["href"]}
    allowed = "p h2 h3 h4 strong em blockquote br hr ul ol li figure figcaption code pre sup sub s".split()
    for tag in soup.find_all():
        if tag.name in allowed:
            tag.attrs = {}
        elif tag.name in ("span", "div", "picture", "source", "g", "input"):
            tag.unwrap()
        elif tag.name not in ("img", "a"):
            raise ValueError(f"Review <{tag.name}> in {slug}")
    images = soup.find_all("img")
    with ThreadPoolExecutor(5) as pool:
        for n, (tag, (data, ext)) in enumerate(zip(images, pool.map(image, [t["src"] for t in images])), 1):
            path = Path("images/substack") / slug / f"{n}.{ext}"
            dest = ROOT / "static" / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            if dest.exists() and dest.read_bytes() != data:
                raise FileExistsError(dest)
            dest.write_bytes(data)
            with Image.open(dest) as img:
                tag.attrs = {"src": "/" + str(path), "alt": tag.get("alt", ""),
                             "width": img.width, "height": img.height,
                             "loading": "lazy" if n > 1 else "eager"}
    for p in soup.find_all("p"):
        if not p.get_text(strip=True) and not p.find(["img", "br"]):
            p.decompose()
    meta = dict(title=item.findtext("title"), date=parsedate_to_datetime(item.findtext("pubDate")).isoformat(),
                substack=link, notoc=True, draft=False)
    html = "\n".join(str(t) if t.name else t.output_ready() for t in soup.contents)
    if "{{" in html or len(soup.get_text(strip=True)) < 100:
        raise ValueError(f"Review content in {slug}")
    with target.open("x") as out:
        out.write(json.dumps(meta, ensure_ascii=False, indent=2) + "\n\n" + html)
        out.write(f'\n\n<p><small>Originally published on <a href="{link}">Substack</a>.</small></p>\n')
    print("Added", slug, flush=True)


if __name__ == "__main__":
    channel = ElementTree.fromstring(fetch(PUBLICATION + "/feed")).find("channel")
    if channel.findtext("link").rstrip("/") != PUBLICATION:
        raise ValueError("Unexpected publication")
    for post in channel.findall("item"):
        import_post(post)
