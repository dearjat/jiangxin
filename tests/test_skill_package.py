# -*- coding: utf-8 -*-
"""校验 skill 包：frontmatter 合规（DeepSeek Harness 约束）、引用的文件都存在、知识库都有路由、资产一致。"""
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILL = ROOT / "SKILL.md"


def read_frontmatter(text):
    lines = text.splitlines()
    assert lines and lines[0].strip() == "---", "SKILL.md 必须以 --- 开头"
    end = next(i for i in range(1, len(lines)) if lines[i].strip() == "---")
    data, parent = {}, None
    for line in lines[1:end]:
        if not line.strip():
            continue
        if line.startswith((" ", "\t")) and parent:
            k, _, v = line.strip().partition(":")
            data[parent][k.strip()] = v.strip().strip('"')
            continue
        k, _, v = line.partition(":")
        k, v = k.strip(), v.strip()
        if v == "":
            data[k], parent = {}, k
        else:
            data[k], parent = v.strip('"'), None
    return data, "\n".join(lines[end + 1:])


class TestFrontmatter(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.text = SKILL.read_text("utf-8")
        cls.meta, cls.body = read_frontmatter(cls.text)

    def test_name(self):
        name = self.meta.get("name", "")
        self.assertRegex(name, r"^[a-z0-9]+(-[a-z0-9]+)*$")
        self.assertLessEqual(len(name), 64)
        self.assertEqual(name, ROOT.name if ROOT.name == "jiangxin" else name)

    def test_description(self):
        desc = self.meta.get("description", "")
        self.assertTrue(desc)
        self.assertLessEqual(len(desc), 500, "DeepSeek Harness 目录默认只展示前 500 字")
        for kw in ("网页", "排版", "布局", "动效", "转场", "3D", "风格", "炫酷", "高级感", "AI 味"):
            self.assertIn(kw, desc)

    def test_no_rejected_keys(self):
        for bad in ("disableModelInvocation", "modelInvocable", "userInvocable"):
            self.assertNotIn(bad, self.meta, f"{bad} 会让 DeepSeek Harness 丢弃整个 skill")
        allowed = {"name", "description", "license", "compatibility", "metadata", "allowed-tools",
                   "whenToUse", "disable-model-invocation", "user-invocable"}
        self.assertTrue(set(self.meta) <= allowed, set(self.meta) - allowed)
        self.assertLessEqual(len(self.meta.get("compatibility", "")), 500)

    def test_body_is_concise(self):
        self.assertLess(len(self.body.splitlines()), 500, "SKILL.md 正文应保持精简，细节放 references/")


class TestRouting(unittest.TestCase):
    PATTERN = re.compile(r"`?((?:references|assets|scripts)/[A-Za-z0-9_.\-/]+\.(?:md|py|mjs|js|css|html|json))`?")

    def test_referenced_files_exist(self):
        docs = [SKILL, ROOT / "README.md"] + sorted((ROOT / "references").glob("*.md"))
        missing = []
        for doc in docs:
            for rel in self.PATTERN.findall(doc.read_text("utf-8")):
                if not (ROOT / rel).exists():
                    missing.append(f"{doc.name} → {rel}")
        self.assertEqual(missing, [])

    def test_every_reference_is_routed(self):
        text = SKILL.read_text("utf-8")
        for ref in (ROOT / "references").glob("*.md"):
            self.assertIn(f"references/{ref.name}", text, f"{ref.name} 没有在 SKILL.md 中被引用")

    def test_long_references_have_toc(self):
        for ref in (ROOT / "references").glob("*.md"):
            lines = ref.read_text("utf-8").splitlines()
            if len(lines) > 100:
                self.assertTrue(any(l.strip() == "## 目录" for l in lines), f"{ref.name} 超过 100 行，需要目录")

    def test_runtime_files_present(self):
        for rel in ("assets/css/tokens.css", "assets/css/base.css", "assets/css/motion.css", "assets/css/effects.css",
                    "assets/js/kit.js", "assets/js/transitions.js", "assets/js/shader-bg.js", "assets/js/gl-transition.js",
                    "assets/templates/starter.html", "assets/templates/three-hero.html", "assets/showcase/index.html",
                    "scripts/audit.py", "scripts/shoot.mjs", "scripts/inline.py", "LICENSE"):
            self.assertTrue((ROOT / rel).is_file(), rel)


class TestAssets(unittest.TestCase):
    CSS = sorted((ROOT / "assets/css").glob("*.css"))
    JS = sorted((ROOT / "assets/js").glob("*.js"))

    def test_assets_carry_trusted_mark(self):
        # audit.py 靠这个标记识别 skill 自带资产
        for f in self.CSS + self.JS:
            self.assertIn("匠心 JiangXin ·", f.read_text("utf-8")[:400], f.name)

    def test_every_css_variable_is_defined(self):
        defined, used = set(), {}
        for f in self.CSS:
            t = f.read_text("utf-8")
            defined |= set(re.findall(r"(--[\w-]+)\s*:", t))
            for name in re.findall(r"var\((--[\w-]+)\s*\)", t):   # 没有回退值的引用
                used.setdefault(name, f.name)
        for f in self.JS:
            t = f.read_text("utf-8")
            defined |= set(re.findall(r"setProperty\(\s*'(--[\w-]+)'", t))
            for name in re.findall(r"var\((--[\w-]+)\s*\)", t):
                used.setdefault(name, f.name)
        missing = {n: f for n, f in used.items() if n not in defined}
        self.assertEqual(missing, {}, "这些变量被引用却没有定义（也没有回退值）")

    def test_brace_balance(self):
        for f in self.CSS:
            t = re.sub(r"/\*[\s\S]*?\*/", "", f.read_text("utf-8"))
            self.assertEqual(t.count("{"), t.count("}"), f.name)

    @unittest.skipUnless(shutil.which("node"), "需要 node")
    def test_javascript_parses(self):
        for f in self.JS + [ROOT / "scripts/shoot.mjs"]:
            r = subprocess.run(["node", "--check", str(f)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, f"{f.name}: {r.stderr}")


if __name__ == "__main__":
    unittest.main(verbosity=2)
