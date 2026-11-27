# -*- coding: utf-8 -*-
"""audit.py 与 inline.py 的行为测试（只用标准库）。"""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import audit  # noqa: E402
import inline  # noqa: E402

BAD = """<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, user-scalable=no">
<script src="https://cdn.jsdelivr.net/npm/gsap@latest/dist/gsap.min.js"></script>
<script src="https://unpkg.com/three/build/three.module.js"></script>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
<style>
  .card { transition: all .3s; height: 100vh; z-index: 9999; background: linear-gradient(#667eea, #764ba2); }
  .card:focus { outline: none; }
  .grow { transition: width .3s, opacity .3s; }
  @keyframes slide { from { left: 0; } to { left: 100px; } }
  body { cursor: none; font-family: Inter, sans-serif; }
</style>
</head>
<body>
<img src="a.jpg">
<button><svg viewBox="0 0 10 10"></svg></button>
<button>🚀 开始</button>
<a href="#">了解更多 →</a>
<input type="text" name="email" placeholder="邮箱">
<p>Lorem ipsum dolor sit amet. 我们为企业赋能，打造一站式极致体验。</p>
<script>alert('hi'); requestAnimationFrame(function loop(){ requestAnimationFrame(loop); });
renderer.setPixelRatio(window.devicePixelRatio);</script>
</body>
</html>
"""

GOOD = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>青岚 — 新茶</title>
<meta name="description" content="青岚今年的新茶。">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js"></script>
<style>
  :root { --accent: oklch(0.55 0.15 160); }
  .btn { transition: transform .2s, background-color .2s; }
  .btn:focus-visible { outline: 2px solid var(--accent); }
  @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
  h1 { font-family: "Noto Serif SC", serif; }
</style>
</head>
<body>
<h1>一片叶的四季</h1>
<img src="tea.jpg" alt="新采的茶叶" width="800" height="600">
<button aria-label="关闭"><svg viewBox="0 0 10 10"></svg></button>
<label for="mail">邮箱</label><input id="mail" type="email">
<a href="/shop">去选茶</a>
</body>
</html>
"""


def run_audit(html, name="page.html", extra=None):
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / name
        p.write_text(html, encoding="utf-8")
        for fname, content in (extra or {}).items():
            (Path(d) / fname).write_text(content, encoding="utf-8")
        rep = audit.audit_page(p)
        return {i["code"] for i in rep.items}, rep


class TestAudit(unittest.TestCase):
    def test_bad_page_is_caught(self):
        codes, _ = run_audit(BAD)
        expected = {"E02", "E03", "E04", "E05", "E06", "E07", "E08", "E09", "E10",
                    "W01", "W02", "W03", "W04", "W05", "W09", "W10", "W11", "W12", "W15", "W16",
                    "W17", "W18", "W19", "W20", "W23", "W26", "W28"}
        self.assertEqual(expected - codes, set(), "漏报")

    def test_good_page_is_clean(self):
        codes, _ = run_audit(GOOD)
        self.assertEqual({c for c in codes if c.startswith("E")}, set())
        self.assertEqual(codes, set(), codes)

    def test_missing_viewport(self):
        codes, _ = run_audit(GOOD.replace('<meta name="viewport" content="width=device-width, initial-scale=1">', ""))
        self.assertIn("E01", codes)

    def test_ignore_directive(self):
        codes, _ = run_audit(BAD.replace("<body>", "<body><!-- jx-audit: ignore W19 W26 E06 -->"))
        self.assertNotIn("W19", codes)
        self.assertNotIn("W26", codes)
        self.assertNotIn("E06", codes)
        self.assertIn("E07", codes)

    def test_linked_css_is_read(self):
        html = GOOD.replace("<style>", '<link rel="stylesheet" href="site.css"><style>')
        codes, _ = run_audit(html, extra={"site.css": ".hero { height: 100vh; }"})
        self.assertIn("W04", codes)
        codes, _ = run_audit(html, extra={"site.css": ".hero { height: 100vh; height: 100svh; }"})
        self.assertNotIn("W04", codes)

    def test_pinned_mirror_url_is_fine(self):
        html = GOOD.replace("gsap@3.13.0/dist/gsap.min.js", "gsap@3.13.0/dist/gsap.min.js\"></script>"
                            "<script src=\"https://registry.npmmirror.com/three/0.170.0/files/build/three.module.js")
        codes, _ = run_audit(html)
        self.assertNotIn("E09", codes)

    def test_skill_pages_have_no_errors(self):
        for rel in ("assets/showcase/index.html", "assets/templates/three-hero.html", "assets/templates/starter.html"):
            rep = audit.audit_page(ROOT / rel)
            errors = [i for i in rep.items if i["level"] == "error"]
            self.assertEqual(errors, [], rel)

    def test_cli_json(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "x.html"
            p.write_text(BAD, encoding="utf-8")
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                code = audit.main([str(p), "--json"])
            data = json.loads(buf.getvalue())
            self.assertEqual(code, 1)
            self.assertGreater(data["errors"], 0)


class TestInline(unittest.TestCase):
    def test_inline_css_js_and_urls(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / "jx").mkdir()
            (d / "img").mkdir()
            (d / "img" / "dot.svg").write_text("<svg xmlns='http://www.w3.org/2000/svg'/>", encoding="utf-8")
            (d / "jx" / "a.css").write_text(".x { background: url(../img/dot.svg); }", encoding="utf-8")
            (d / "jx" / "a.js").write_text("window.A = 1; // </script> 不能提前闭合", encoding="utf-8")
            (d / "jx" / "b.js").write_text("window.B = 2;", encoding="utf-8")
            (d / "index.html").write_text(
                '<!doctype html><html><head><link rel="stylesheet" href="jx/a.css">'
                '<script src="jx/a.js" defer></script><script src="jx/b.js"></script>'
                '<script src="https://cdn.example.com/x.js"></script></head><body><p>hi</p></body></html>', encoding="utf-8")
            out = d / "dist" / "index.html"
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(inline.main([str(d / "index.html"), "-o", str(out)]), 0)
            html = out.read_text("utf-8")
            self.assertIn("<style>", html)
            self.assertIn("url(../img/dot.svg)", html)            # 相对路径按输出位置修正
            self.assertIn("window.B = 2;", html)
            self.assertIn("<\\/script>", html)                    # 内联 JS 里的 </script> 被转义
            self.assertLess(html.index("window.B"), html.index("window.A"))   # defer 的脚本挪到 body 末尾
            self.assertLess(html.index("window.A"), html.index("</body>"))
            self.assertIn("https://cdn.example.com/x.js", html)   # 远程脚本保留

    def test_inline_images(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / "p.svg").write_text("<svg xmlns='http://www.w3.org/2000/svg'/>", encoding="utf-8")
            (d / "index.html").write_text('<html><body><img src="p.svg" alt=""></body></html>', encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()):
                inline.main([str(d / "index.html"), "-o", str(d / "o.html"), "--images"])
            self.assertIn("data:image/svg+xml;base64,", (d / "o.html").read_text("utf-8"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
