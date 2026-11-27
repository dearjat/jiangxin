#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""匠心 JiangXin · inline.py — 把页面引用的本地 CSS / JS（可选：小图片）内联成一个 HTML 文件。

用法：
  python inline.py index.html -o dist/index.html [--images] [--max-image-kb 200]

  · <link rel="stylesheet" href="本地.css">  → <style>…</style>，并修正 CSS 里的相对 url()
  · <script src="本地.js"></script>          → 内联；带 defer 的挪到 </body> 前，保持原执行顺序
  · --images：把小于阈值的本地 <img src> 与 CSS url() 图片转成 data URI
  · 远程地址（https://、//）原样保留
只用 Python 标准库（3.8+）。
"""
import argparse
import base64
import mimetypes
import os
import re
import sys
from pathlib import Path

LINK_RE = re.compile(r"<link\b[^>]*?>", re.I)
SCRIPT_RE = re.compile(r"<script\b([^>]*?)\bsrc\s*=\s*([\"'])([^\"']+)\2([^>]*)>\s*</script>", re.I)
IMG_RE = re.compile(r"(<img\b[^>]*?\bsrc\s*=\s*)([\"'])([^\"']+)\2", re.I)
URL_RE = re.compile(r"url\(\s*([\"']?)([^\"')]+)\1\s*\)")


def is_local(u):
    return u and not re.match(r"^(?:[a-z][a-z0-9+.-]*:)?//|^(?:data|blob|mailto|tel|javascript|about):|^#", u, re.I)


def read(p):
    for enc in ("utf-8", "utf-8-sig", "gbk"):
        try:
            return p.read_text(encoding=enc)
        except UnicodeDecodeError:
            continue
    raise UnicodeDecodeError("utf-8", b"", 0, 1, "无法识别编码：%s" % p)


def data_uri(path, max_kb):
    if not path.is_file() or path.stat().st_size > max_kb * 1024:
        return None
    mime = mimetypes.guess_type(str(path))[0] or "application/octet-stream"
    if path.suffix.lower() == ".svg":
        mime = "image/svg+xml"
    return "data:%s;base64,%s" % (mime, base64.b64encode(path.read_bytes()).decode("ascii"))


def fix_css_urls(css, css_dir, html_dir, images, max_kb):
    def repl(m):
        q, u = m.group(1), m.group(2).strip()
        if not is_local(u):
            return m.group(0)
        target = (css_dir / u.split("?")[0].split("#")[0]).resolve()
        if images:
            d = data_uri(target, max_kb)
            if d:
                return "url(\"%s\")" % d
        rel = os.path.relpath(target, html_dir).replace(os.sep, "/")
        return "url(%s%s%s)" % (q, rel, q)
    return URL_RE.sub(repl, css)


def main(argv=None):
    ap = argparse.ArgumentParser(description="匠心 · 内联成单文件")
    ap.add_argument("html", help="入口 HTML")
    ap.add_argument("-o", "--out", help="输出文件（默认 <名字>.single.html）")
    ap.add_argument("--images", action="store_true", help="把小图片转成 data URI")
    ap.add_argument("--max-image-kb", type=int, default=200)
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass

    src = Path(args.html).resolve()
    if not src.is_file():
        print("找不到：%s" % src, file=sys.stderr)
        return 2
    html_dir = src.parent
    out = Path(args.out).resolve() if args.out else src.with_name(src.stem + ".single.html")
    html = read(src)
    stats = {"css": 0, "js": 0, "img": 0, "missing": []}

    def link_repl(m):
        tag = m.group(0)
        if not re.search(r"\brel\s*=\s*[\"']?stylesheet", tag, re.I):
            return tag
        href = re.search(r"\bhref\s*=\s*([\"'])([^\"']+)\1", tag, re.I)
        if not href or not is_local(href.group(2)):
            return tag
        f = (html_dir / href.group(2).split("?")[0]).resolve()
        if not f.is_file():
            stats["missing"].append(href.group(2))
            return tag
        css = fix_css_urls(read(f), f.parent, out.parent, args.images, args.max_image_kb)
        media = re.search(r"\bmedia\s*=\s*([\"'])([^\"']+)\1", tag, re.I)
        stats["css"] += 1
        return "<style%s>/* %s */\n%s\n</style>" % (' media="%s"' % media.group(2) if media else "", f.name, css.replace("</style", "<\\/style"))

    html = LINK_RE.sub(link_repl, html)

    deferred = []

    def script_repl(m):
        before, url, after = m.group(1), m.group(3), m.group(4)
        if not is_local(url):
            return m.group(0)
        f = (html_dir / url.split("?")[0]).resolve()
        if not f.is_file():
            stats["missing"].append(url)
            return m.group(0)
        attrs = (before + " " + after)
        is_module = re.search(r"type\s*=\s*[\"']module", attrs, re.I)
        code = read(f).replace("</script", "<\\/script")
        stats["js"] += 1
        tag = "<script%s>/* %s */\n%s\n</script>" % (' type="module"' if is_module else "", f.name, code)
        if is_module and re.search(r"^\s*import\s.+from\s+[\"']\.{1,2}/", code, re.M):
            print("提示：%s 里有相对路径的 import，内联后可能失效；建议先打包或改成绝对地址。" % f.name)
        if re.search(r"\bdefer\b", attrs, re.I) and not is_module:
            deferred.append(tag)
            return ""
        return tag

    html = SCRIPT_RE.sub(script_repl, html)
    if deferred:
        block = "\n".join(deferred) + "\n"
        idx = html.lower().rfind("</body>")
        html = html[:idx] + block + html[idx:] if idx >= 0 else html + block

    if args.images:
        def img_repl(m):
            u = m.group(3)
            if not is_local(u):
                return m.group(0)
            d = data_uri((html_dir / u.split("?")[0]).resolve(), args.max_image_kb)
            if not d:
                return m.group(0)
            stats["img"] += 1
            return "%s%s%s%s" % (m.group(1), m.group(2), d, m.group(2))
        html = IMG_RE.sub(img_repl, html)

    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")
    size = out.stat().st_size
    print("已生成 %s（%.1f KB）：内联 CSS %d 个、JS %d 个%s。" % (out, size / 1024, stats["css"], stats["js"],
          "、图片 %d 张" % stats["img"] if args.images else ""))
    if stats["missing"]:
        print("没找到、保持原样：%s" % "，".join(stats["missing"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
