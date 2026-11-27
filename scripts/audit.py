#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""匠心 JiangXin · audit.py — 网页静态审查（只用 Python 标准库，3.8+）。

不需要浏览器：读 HTML 和它引用的本地 CSS / JS，找出
  · 错误（E）：会让页面坏掉、不可访问、不可维护的问题 → 必须修
  · 警告（W）：AI 味、性能隐患、细节缺失 → 逐条判断，有意为之可以豁免

用法：
  python audit.py index.html [更多文件或目录] [--json] [--strict]
豁免：在 HTML 注释或 CSS/JS 注释里写  jx-audit: ignore W04 W24
退出码：0 通过；1 有错误（--strict 时警告也算）；2 运行失败
"""
import argparse
import json
import os
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

RULES = {
    "E01": ("缺少 viewport", "加 <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"),
    "E02": ("禁止了缩放", "去掉 user-scalable=no / maximum-scale，视力不好的人需要放大"),
    "E03": ("<html> 缺少 lang", "中文页面写 <html lang=\"zh-CN\">，影响字形、读屏和断行"),
    "E04": ("缺少 <title>", "写一个具体的标题：页面名 — 品牌"),
    "E05": ("去掉了焦点轮廓却没有替代", "保留 :focus-visible 样式（2px 实线环），键盘用户靠它知道自己在哪"),
    "E06": ("图片缺少 alt", "信息图写清内容；装饰图写 alt=\"\""),
    "E07": ("按钮或链接没有可读名称", "图标按钮加 aria-label，或放可见文字"),
    "E08": ("表单控件没有标签", "用 <label for> 绑定，或 aria-label；placeholder 不能当标签"),
    "E09": ("CDN 依赖没有锁定版本", "写确切版本号，例 three@0.170.0；不要 @latest 或只写大版本"),
    "E10": ("Three.js 像素比没有上限", "renderer.setPixelRatio(Math.min(devicePixelRatio, 2))"),
    "W01": ("有动画但没处理减弱动效", "加 @media (prefers-reduced-motion: reduce)，或引入 motion.css"),
    "W02": ("transition: all", "只列出要过渡的属性，例 transition: transform .3s, opacity .3s"),
    "W03": ("动画了布局属性", "width/height/top/left/margin/padding 会触发重排；改用 transform / opacity"),
    "W04": ("用了 100vh", "手机地址栏会截掉底部；改 100svh / 100dvh（可先写 100vh 做回退）"),
    "W05": ("z-index 过大", "用层级令牌（--z-sticky 100 … --z-toast 500），不要 9999"),
    "W06": ("!important 过多", "用 @layer 和更清楚的选择器解决优先级"),
    "W07": ("写死的颜色过多", "改用语义令牌（--bg --fg --accent …），否则暗色和换肤改不动"),
    "W08": ("字体家族过多", "一页一到两个字族；第三个只在有理由时出现"),
    "W09": ("emoji 当图标", "换成同一套 SVG 图标（Lucide / Tabler / Phosphor），线宽统一"),
    "W10": ("占位文案", "换成真实、具体的内容；没有就写贴合主体的示例"),
    "W11": ("套话", "写具体的结果和事实，不写口号"),
    "W12": ("AI 默认紫色渐变", "从主体取色；渐变用相邻色相并在 OKLCH 里插值"),
    "W13": ("中文用了斜体", "中文没有斜体，强调用着重号 text-emphasis 或加粗"),
    "W14": ("中文用了细体", "300 以下的中文在屏幕上发虚；正文 400，标题 600–700"),
    "W15": ("Google Fonts 没有 display=swap", "链接加 &display=swap；大陆用户准备好回退字体"),
    "W16": ("缺少 meta description", "一句话说清这页是什么、对谁有用"),
    "W17": ("空链接 href=\"#\"", "填真实地址；只是按钮就用 <button>"),
    "W18": ("用了 alert / confirm / prompt", "用页面内的提示、对话框或可撤销操作"),
    "W19": ("隐藏了原生光标", "保留原生光标，自定义光标只做补充"),
    "W20": ("动画循环没有暂停逻辑", "离开视口（IntersectionObserver）或切到后台（visibilitychange）时停止 rAF"),
    "W21": ("backdrop-filter 过多", "大面积模糊很耗性能，手机上尤其卡；只给一两个浮层"),
    "W22": ("内联的大文件", "超过 150KB 的 data URI 会拖慢首屏；改成外部文件或压缩"),
    "W23": ("链接文字后面挂箭头", "“→” 挂在每个链接后是 AI 模板的标志；用下划线、悬停或图标处理"),
    "W24": ("中点串联的元信息", "“A · B · C” 是模板感来源；用排版层级或换行组织信息"),
    "W25": ("成堆的全大写小标签", "每个标题上都有字距拉开的全大写标签是 AI 默认；去掉或只留一处"),
    "W26": ("字体没有做选择", "只用了 Inter / Roboto / Arial / 系统默认；标题字体要有理由"),
    "W27": ("编号装饰", "01/02/03 只用于真的有先后顺序的内容"),
    "W28": ("图片没有尺寸", "写 width / height 或 aspect-ratio，防止加载时布局跳动"),
}

TRUSTED_MARK = "匠心 JiangXin ·"          # skill 自带资产文件的头部标记：只计入“页面有什么”，不审查其写法
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
CAPTURE = {"button", "a", "h1", "h2", "h3", "h4", "h5", "h6", "li", "title", "summary", "nav"}
FRAMED = {"button", "a", "h1", "h2", "h3", "h4", "h5", "h6", "li", "summary", "nav"}
SKIP_DIRS = {"node_modules", ".git", "dist", "build", ".next", ".nuxt", ".output", "jx-shots", "vendor", "__pycache__", ".venv"}

EMOJI = re.compile("[\U0001F300-\U0001FAFF\U0001F600-\U0001F64F✨⚡⭐✅❌❤☀-☁⚠]")
PLACEHOLDER = re.compile(r"lorem ipsum|dolor sit amet|这里是[^，。,.\s]{0,6}(?:标题|文字|内容|描述|正文)|示例文本|占位文字|待补充|\bTODO\b", re.I)
CLICHES = ["赋能", "一站式", "极致体验", "全方位", "颠覆", "引领未来", "开启新篇章", "开启您的", "打造极致", "无缝衔接",
           "unlock", "elevate", "seamless", "revolutioniz", "supercharge", "cutting-edge", "game-changer", "next-level", "unleash"]
AI_GRADIENT = re.compile(r"#667eea|#764ba2|from-purple-\d|via-purple-\d|from-indigo-\d|to-pink-\d|from-violet-\d", re.I)
CDN = re.compile(r"""(?:https?:)?//(?:cdn\.jsdelivr\.net/npm/|unpkg\.com/|esm\.sh/|cdn\.skypack\.dev/|registry\.npmmirror\.com/)([^\s"'`)<>]+)""")
COLOR = re.compile(r"#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(")
LAYOUT_PROPS = {"width", "height", "top", "left", "right", "bottom", "margin", "padding", "margin-top", "margin-left",
                "margin-right", "margin-bottom", "padding-top", "padding-left", "padding-right", "padding-bottom", "inset"}
GENERIC_FONTS = {"serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-sans-serif", "ui-serif",
                 "ui-monospace", "-apple-system", "blinkmacsystemfont", "inherit", "initial", "unset", "emoji", "math"}
BORING_FONTS = {"inter", "roboto", "arial", "helvetica", "helvetica neue", "segoe ui", "system-ui", "-apple-system", "microsoft yahei", "微软雅黑"}


def strip_comments(text):
    """把 /* */ 注释换成等量换行，保住行号。"""
    return re.sub(r"/\*[\s\S]*?\*/", lambda m: "\n" * m.group(0).count("\n"), text)


def line_of(text, idx, base=1):
    return base + text.count("\n", 0, idx)


class Source:
    def __init__(self, name, text, base_line=1, kind="css", trusted=False):
        self.name, self.text, self.base, self.kind, self.trusted = name, text, base_line, kind, trusted
        self.clean = strip_comments(text) if kind in ("css", "js") else text

    def where(self, idx):
        return "%s:%d" % (self.name, line_of(self.clean, idx, self.base))


class Collector(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.lang = None
        self.title = ""
        self.viewport = None
        self.description = False
        self.imgs, self.links, self.scripts, self.styles, self.style_attrs = [], [], [], [], []
        self.controls, self.label_for, self.frames, self.texts = [], set(), [], []
        self.named = []      # (line, tag, attrs, text, inner_name)
        self.headings = []
        self.comments = []
        self.label_depth = 0
        self.raw_tag = None
        self.raw_buf = []
        self.raw_line = 0
        self.raw_attrs = {}

    def handle_comment(self, data):
        self.comments.append(data)

    def handle_starttag(self, tag, attrs):
        a = {k: (v or "") for k, v in attrs}
        line = self.getpos()[0]
        if a.get("style"):
            self.style_attrs.append((line, a["style"]))
        if tag == "html":
            self.lang = a.get("lang", "")
        elif tag == "meta":
            name = a.get("name", "").lower()
            if name == "viewport":
                self.viewport = a.get("content", "")
            elif name == "description" and a.get("content", "").strip():
                self.description = True
        elif tag == "link" and "stylesheet" in a.get("rel", "").lower():
            self.links.append((line, a.get("href", "")))
        elif tag == "img":
            self.imgs.append((line, a))
            for f in self.frames:
                if a.get("alt"):
                    f["inner"] += a["alt"]
        elif tag in ("script", "style"):
            self.raw_tag, self.raw_buf, self.raw_line, self.raw_attrs = tag, [], line, a
        elif tag in ("input", "select", "textarea"):
            self.controls.append((line, tag, a, self.label_depth > 0))
        elif tag == "label":
            self.label_depth += 1
            if a.get("for"):
                self.label_for.add(a["for"])
        elif tag == "svg":
            for f in self.frames:
                if a.get("aria-label") or a.get("role") == "img":
                    f["inner"] += a.get("aria-label", "图")
        if tag in CAPTURE or a.get("role") == "button":
            self.frames.append({"tag": tag, "attrs": a, "line": line, "text": "", "inner": ""})
        if tag in VOID and tag in CAPTURE:
            self._close(tag)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if self.raw_tag and tag == self.raw_tag:
            content = "".join(self.raw_buf)
            if tag == "script":
                self.scripts.append((self.raw_line, self.raw_attrs, content))
            else:
                self.styles.append((self.raw_line, content))
            self.raw_tag = None
            return
        if tag == "label" and self.label_depth:
            self.label_depth -= 1
        self._close(tag)

    def _close(self, tag):
        for i in range(len(self.frames) - 1, -1, -1):
            if self.frames[i]["tag"] == tag:
                f = self.frames.pop(i)
                text = re.sub(r"\s+", " ", f["text"]).strip()
                if tag == "title" and not self.title:
                    self.title = text
                if tag in ("button", "a") or f["attrs"].get("role") == "button":
                    self.named.append((f["line"], tag, f["attrs"], text, f["inner"]))
                if tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
                    self.headings.append((f["line"], tag, text))
                if tag in FRAMED:
                    self.texts.append((f["line"], tag, text))
                break

    def handle_data(self, data):
        if self.raw_tag:
            self.raw_buf.append(data)
            return
        for f in self.frames:
            f["text"] += data
        if data.strip():
            self.texts.append((self.getpos()[0], "#text", data.strip()))


class Report:
    def __init__(self, name):
        self.name = name
        self.items = []
        self.info = {}

    def add(self, code, where, detail=""):
        self.items.append({"code": code, "level": "error" if code.startswith("E") else "warning",
                           "title": RULES[code][0], "hint": RULES[code][1], "where": where, "detail": detail})


def read(path):
    for enc in ("utf-8", "utf-8-sig", "gbk"):
        try:
            return Path(path).read_text(encoding=enc)
        except (UnicodeDecodeError, OSError):
            continue
    return ""


def is_local(href):
    return href and not re.match(r"^(?:[a-z]+:)?//|^(?:data|blob|mailto|tel|javascript):", href, re.I)


def audit_sources(rep, css, js, texts, lang_zh, page_level=True):
    """CSS / JS / 文本规则。css、js 是 Source 列表。"""
    own_css = [s for s in css if not s.trusted]
    own_js = [s for s in js if not s.trusted]
    all_css = "\n".join(s.clean for s in css)
    all_js = "\n".join(s.clean for s in js)
    everything = all_css + "\n" + all_js

    # E05 焦点
    if ":focus-visible" not in all_css and "focus-visible" not in everything:
        for s in own_css:
            m = re.search(r"outline\s*:\s*(?:none|0)\b", s.clean)
            if m:
                rep.add("E05", s.where(m.start()))
                break
    # E10 像素比
    for s in own_js:
        m = re.search(r"setPixelRatio\(\s*(?:window\.)?devicePixelRatio\s*\)", s.clean)
        if m:
            rep.add("E10", s.where(m.start()))
    # W01 减弱动效
    animated = re.search(r"@keyframes|animation\s*:|transition\s*:|\.animate\(|gsap\.|requestAnimationFrame", everything)
    if animated and "prefers-reduced-motion" not in everything:
        rep.add("W01", rep.name)
    for s in own_css:
        c = s.clean
        for m in re.finditer(r"transition(?:-property)?\s*:\s*all\b", c):
            rep.add("W02", s.where(m.start()))
        for m in re.finditer(r"transition(?:-property)?\s*:\s*([^;}]+)", c):
            props = {p.strip().split()[0] for p in m.group(1).split(",") if p.strip()}
            bad = sorted(props & LAYOUT_PROPS)
            if bad:
                rep.add("W03", s.where(m.start()), "过渡了 " + "、".join(bad))
        for m in re.finditer(r"@keyframes\s+[\w-]+\s*\{", c):
            depth, i = 1, m.end()
            while i < len(c) and depth:
                depth += {"{": 1, "}": -1}.get(c[i], 0)
                i += 1
            block = c[m.end():i]
            hit = re.search(r"(?:^|[;{\s])(width|height|top|left|right|bottom|margin(?:-\w+)?|padding(?:-\w+)?)\s*:", block)
            if hit:
                rep.add("W03", s.where(m.start()), "关键帧里动画了 " + hit.group(1))
        for m in re.finditer(r"\{[^{}]*\b100vh\b[^{}]*\}", c):
            if not re.search(r"\d+(?:d|s|l)vh", m.group(0)):
                rep.add("W04", s.where(m.start() + m.group(0).find("100vh")))
        for m in re.finditer(r"z-index\s*:\s*(\d+)", c):
            if int(m.group(1)) >= 999:
                rep.add("W05", s.where(m.start()), "z-index: " + m.group(1))
        for m in re.finditer(r"cursor\s*:\s*none", c):
            rep.add("W19", s.where(m.start()))
    imp = sum(len(re.findall(r"!important", re.sub(r"@media\s*\(prefers-reduced-motion[\s\S]*?\}\s*\}", "", s.clean))) for s in own_css)
    if imp > 10:
        rep.add("W06", rep.name, "共 %d 处" % imp)
    # W07 写死颜色（不算自定义属性的定义）
    hard = 0
    for s in own_css:
        for decl in re.finditer(r"(?:^|[;{\s])([a-z-]+)\s*:\s*([^;{}]+)", s.clean):
            if decl.group(1).startswith("--"):
                continue
            hard += len(COLOR.findall(decl.group(2)))
    if hard > 24:
        rep.add("W07", rep.name, "共 %d 处" % hard)
    rep.info["hardcoded_colors"] = hard
    # W08 / W26 字体
    fams = set()
    for s in css:
        for m in re.finditer(r"(?:font-family|--font-[\w-]+)\s*:\s*([^;}]+)", s.clean):
            first = m.group(1).split(",")[0].strip().strip("'\"").lower()
            if first and not first.startswith("var(") and first not in GENERIC_FONTS:
                fams.add(first)
    rep.info["font_families"] = sorted(fams)
    if len(fams) > 4:
        rep.add("W08", rep.name, "、".join(sorted(fams)))
    if fams and fams <= BORING_FONTS and page_level:
        rep.add("W26", rep.name, "、".join(sorted(fams)))
    # W12 紫渐变
    for s in own_css + own_js:
        m = AI_GRADIENT.search(s.clean)
        if m:
            rep.add("W12", s.where(m.start()), m.group(0))
            break
    # W13 / W14 中文斜体、细体
    if lang_zh:
        for s in own_css:
            m = re.search(r"font-style\s*:\s*italic", s.clean)
            if m:
                rep.add("W13", s.where(m.start()))
                break
        for s in own_css:
            m = re.search(r"font-weight\s*:\s*(?:100|200|300|lighter)\b", s.clean)
            if m:
                rep.add("W14", s.where(m.start()))
                break
    # W18 alert
    for s in own_js:
        m = re.search(r"(?<![\w.])(?:window\.)?(?:alert|confirm|prompt)\s*\(", s.clean)
        if m:
            rep.add("W18", s.where(m.start()))
    # W20 rAF 无暂停
    for s in own_js:
        if "requestAnimationFrame" in s.clean and not re.search(r"visibilitychange|document\.hidden|IntersectionObserver|setAnimationLoop", everything):
            rep.add("W20", s.where(s.clean.find("requestAnimationFrame")))
            break
    # W21 backdrop-filter
    bf = sum(len(re.findall(r"(?<!-)backdrop-filter\s*:", s.clean)) for s in own_css)
    if bf > 6:
        rep.add("W21", rep.name, "共 %d 处" % bf)
    # W25 全大写小标签
    up = sum(len(re.findall(r"text-transform\s*:\s*uppercase", s.clean)) for s in own_css)
    if up >= 3:
        rep.add("W25", rep.name, "text-transform: uppercase 共 %d 处" % up)
    rep.info["reduced_motion"] = "prefers-reduced-motion" in everything
    rep.info["focus_visible"] = "focus-visible" in everything
    rep.info["dark_mode"] = bool(re.search(r"prefers-color-scheme|light-dark\(|data-theme", everything))

    # 文本规则
    cliches, nums, dots = [], 0, 0
    for line, tag, text in texts:
        if tag in FRAMED and tag != "nav" and EMOJI.search(text):
            rep.add("W09", "%s:%d" % (rep.name, line), text[:24])
        if tag in ("a", "button") and re.search(r"(?:→|->|»)\s*$", text):
            rep.add("W23", "%s:%d" % (rep.name, line), text[:24])
        if tag != "#text":
            continue
        m = PLACEHOLDER.search(text)
        if m:
            rep.add("W10", "%s:%d" % (rep.name, line), m.group(0))
        low = text.lower()
        for c in CLICHES:
            if c in low:
                cliches.append("%s（第 %d 行）" % (c, line))
        if tag == "#text" and re.fullmatch(r"0[1-9]\.?", text):
            nums += 1
        if tag == "#text" and len(re.findall(r"\s·\s", text)) >= 2:
            dots += 1
    if cliches:
        rep.add("W11", rep.name, "；".join(sorted(set(cliches))[:6]))
    if nums >= 3:
        rep.add("W27", rep.name, "%d 处" % nums)
    if dots >= 3:
        rep.add("W24", rep.name, "%d 处" % dots)


def cdn_check(rep, items):
    """items: [(where, url)]"""
    seen = set()
    for where, spec in items:
        if spec in seen:
            continue
        seen.add(spec)
        if spec.startswith("registry.npmmirror.com") or re.match(r"^(@[\w.-]+/)?[\w.-]+/\d", spec) and "/files/" in spec:
            parts = spec.split("/")
            ver = parts[2] if spec.startswith("@") else parts[1]
            ok = bool(re.fullmatch(r"\d+\.\d+\.\d+[\w.+-]*", ver))
        else:
            m = re.match(r"^((?:@[\w.-]+/)?[\w.-]+)(?:@([^/?#]+))?", spec)
            if not m:
                continue
            ver = m.group(2) or ""
            ok = bool(re.fullmatch(r"\d+\.\d+\.\d+[\w.+-]*", ver))
        if not ok:
            rep.add("E09", where, spec[:80])


def audit_page(path):
    path = Path(path)
    html = read(path)
    rep = Report(path.name)
    p = Collector()
    try:
        p.feed(html)
        p.close()
    except Exception as e:  # 极端畸形的 HTML
        rep.info["parse_error"] = str(e)
    base = path.parent
    ignores = set()
    for c in p.comments + [html]:
        for m in re.finditer(r"jx-audit:\s*ignore\s+([A-Z0-9 ,]+)", c):
            ignores |= set(re.findall(r"[EW]\d\d", m.group(1)))

    # head
    if p.viewport is None:
        rep.add("E01", rep.name)
    elif re.search(r"user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*1(?:\.0)?(?![\d.])", p.viewport):
        rep.add("E02", rep.name, p.viewport)
    if not p.lang:
        rep.add("E03", rep.name)
    if not p.title.strip():
        rep.add("E04", rep.name)
    if not p.description:
        rep.add("W16", rep.name)
    lang_zh = (p.lang or "").lower().startswith("zh")

    # 收集样式与脚本
    css, js, cdn = [], [], []
    for line, href in p.links:
        if "fonts.googleapis.com" in href and "display=swap" not in href:
            rep.add("W15", "%s:%d" % (rep.name, line))
        if is_local(href):
            f = (base / href.split("?")[0]).resolve()
            if f.is_file():
                t = read(f)
                css.append(Source(f.name, t, 1, "css", TRUSTED_MARK in t[:400]))
                for m in re.finditer(r"jx-audit:\s*ignore\s+([A-Z0-9 ,]+)", t):
                    ignores |= set(re.findall(r"[EW]\d\d", m.group(1)))
        else:
            for m in CDN.finditer(href):
                cdn.append(("%s:%d" % (rep.name, line), m.group(1)))
    for line, content in p.styles:
        css.append(Source(rep.name, content, line, "css"))
    for line, style in p.style_attrs:
        css.append(Source(rep.name, "x{" + style + "}", line, "css"))
    for line, attrs, content in p.scripts:
        src = attrs.get("src", "")
        if src:
            if is_local(src):
                f = (base / src.split("?")[0]).resolve()
                if f.is_file():
                    t = read(f)
                    js.append(Source(f.name, t, 1, "js", TRUSTED_MARK in t[:400]))
                    for m in re.finditer(r"jx-audit:\s*ignore\s+([A-Z0-9 ,]+)", t):
                        ignores |= set(re.findall(r"[EW]\d\d", m.group(1)))
            else:
                for m in CDN.finditer(src):
                    cdn.append(("%s:%d" % (rep.name, line), m.group(1)))
        elif content.strip():
            js.append(Source(rep.name, content, line, "js"))
    for s in js:
        if not s.trusted:
            for m in CDN.finditer(s.text):
                cdn.append((s.where(m.start()), m.group(1)))
    for s in css:
        if not s.trusted:
            for m in re.finditer(r"@import\s+(?:url\()?['\"]?([^'\")\s;]+)", s.clean):
                for mm in CDN.finditer(m.group(1)):
                    cdn.append((s.where(m.start()), mm.group(1)))
    cdn_check(rep, cdn)

    # 元素规则
    for line, a in p.imgs:
        if "alt" not in a:
            rep.add("E06", "%s:%d" % (rep.name, line), a.get("src", "")[:60])
        if not a.get("width") and not a.get("height") and "aspect-ratio" not in a.get("style", ""):
            rep.add("W28", "%s:%d" % (rep.name, line), a.get("src", "")[:60])
        src = a.get("src", "")
        if src.startswith("data:") and len(src) > 150_000:
            rep.add("W22", "%s:%d" % (rep.name, line), "%d KB" % (len(src) // 1024))
    for line, tag, a, text, inner in p.named:
        if a.get("aria-hidden") == "true" or "hidden" in a:
            continue
        if tag == "a" and "href" not in a:
            continue
        if not (text or inner or a.get("aria-label") or a.get("aria-labelledby") or a.get("title")):
            rep.add("E07", "%s:%d" % (rep.name, line), "<%s>" % tag)
        if tag == "a" and a.get("href") == "#":
            rep.add("W17", "%s:%d" % (rep.name, line), text[:24])
    for line, tag, a, wrapped in p.controls:
        if tag == "input" and a.get("type", "text").lower() in ("hidden", "submit", "button", "reset", "image"):
            continue
        if not (wrapped or a.get("id") in p.label_for or a.get("aria-label") or a.get("aria-labelledby") or a.get("title")):
            rep.add("E08", "%s:%d" % (rep.name, line), "<%s %s>" % (tag, a.get("name") or a.get("type", "")))
    if len(html) > 0:
        big = re.findall(r"data:[\w/+.-]+;base64,[A-Za-z0-9+/=]{150000,}", html)
        if big:
            rep.add("W22", rep.name, "%d 个" % len(big))

    audit_sources(rep, css, js, p.texts, lang_zh)
    rep.items = [i for i in rep.items if i["code"] not in ignores]
    rep.info.update({"title": p.title, "lang": p.lang, "stylesheets": len(css), "scripts": len(js), "ignored": sorted(ignores)})
    return rep


def audit_code(path):
    """单独的 CSS / JS / 组件文件（没有被页面引用时）。"""
    path = Path(path)
    t = read(path)
    rep = Report(path.name)
    if TRUSTED_MARK in t[:400]:
        return None
    ext = path.suffix.lower()
    ignores = set()
    for m in re.finditer(r"jx-audit:\s*ignore\s+([A-Z0-9 ,]+)", t):
        ignores |= set(re.findall(r"[EW]\d\d", m.group(1)))
    css = [Source(path.name, t, 1, "css")] if ext in (".css", ".scss", ".vue", ".svelte") else []
    js = [Source(path.name, t, 1, "js")] if ext in (".js", ".mjs", ".jsx", ".tsx", ".ts", ".vue", ".svelte") else []
    if ext in (".jsx", ".tsx", ".vue", ".svelte"):
        css.append(Source(path.name, t, 1, "css"))
    texts = []
    if ext in (".jsx", ".tsx", ".vue", ".svelte"):
        for m in re.finditer(r">([^<>{}]{2,120})<", t):
            texts.append((line_of(t, m.start()), "#text", m.group(1).strip()))
    audit_sources(rep, css, js, texts, lang_zh=True, page_level=False)
    rep.items = [i for i in rep.items if i["code"] not in ignores and i["code"] not in ("W01", "W08", "W26")]
    cdn = [(Source(path.name, t).where(m.start()), m.group(1)) for m in CDN.finditer(t)]
    cdn_check(rep, cdn)
    return rep


def collect(targets):
    pages, code = [], []
    for t in targets:
        p = Path(t)
        if p.is_dir():
            for root, dirs, files in os.walk(p):
                dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
                for f in files:
                    fp = Path(root) / f
                    ext = fp.suffix.lower()
                    if ext in (".html", ".htm"):
                        pages.append(fp)
                    elif ext in (".css", ".js", ".mjs", ".jsx", ".tsx", ".vue", ".svelte"):
                        code.append(fp)
        elif p.is_file():
            (pages if p.suffix.lower() in (".html", ".htm") else code).append(p)
        else:
            print("找不到：%s" % t, file=sys.stderr)
    return pages, code


def main(argv=None):
    ap = argparse.ArgumentParser(description="匠心 · 网页静态审查")
    ap.add_argument("targets", nargs="+", help="HTML / CSS / JS 文件或目录")
    ap.add_argument("--json", action="store_true", help="输出 JSON")
    ap.add_argument("--strict", action="store_true", help="警告也算失败")
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding=os.environ.get("JX_ENCODING", "utf-8"))
        except Exception:
            pass

    pages, code = collect(args.targets)
    if not pages and not code:
        print("没有可审查的文件。", file=sys.stderr)
        return 2
    linked = set()
    reports = []
    for pg in pages:
        r = audit_page(pg)
        reports.append(r)
        html = read(pg)
        for href in re.findall(r"""(?:href|src)\s*=\s*["']([^"']+)""", html):
            if is_local(href):
                linked.add((pg.parent / href.split("?")[0]).resolve())
    for c in code:
        if c.resolve() in linked:
            continue
        r = audit_code(c)
        if r is not None:
            reports.append(r)

    errors = sum(1 for r in reports for i in r.items if i["level"] == "error")
    warnings = sum(1 for r in reports for i in r.items if i["level"] == "warning")
    if args.json:
        print(json.dumps({"files": [{"file": r.name, "items": r.items, "info": r.info} for r in reports],
                          "errors": errors, "warnings": warnings}, ensure_ascii=False, indent=2))
    else:
        for r in reports:
            errs = [i for i in r.items if i["level"] == "error"]
            warns = [i for i in r.items if i["level"] == "warning"]
            print("匠心 · 静态审查  %s" % r.name)
            if errs:
                print("  ✗ 错误 %d" % len(errs))
                for i in errs:
                    print("    %s %s（%s%s）\n       → %s" % (i["code"], i["title"], i["where"], "：" + i["detail"] if i["detail"] else "", i["hint"]))
            if warns:
                print("  ⚠ 警告 %d" % len(warns))
                for i in warns:
                    print("    %s %s（%s%s）\n       → %s" % (i["code"], i["title"], i["where"], "：" + i["detail"] if i["detail"] else "", i["hint"]))
            if not errs and not warns:
                print("  ✓ 没有发现问题")
            inf = r.info
            if "font_families" in inf:
                print("  ℹ 字体：%s；写死颜色 %s 处；暗色 %s；减弱动效 %s；焦点样式 %s" % (
                    "、".join(inf.get("font_families") or []) or "系统默认", inf.get("hardcoded_colors", 0),
                    "有" if inf.get("dark_mode") else "无", "有" if inf.get("reduced_motion") else "无",
                    "有" if inf.get("focus_visible") else "无"))
            print()
        print("结论：%d 个错误，%d 个警告。%s" % (errors, warnings, "先修错误。" if errors else ("逐条判断警告。" if warnings else "可以交付前的截图检查了。")))
    return 1 if errors or (args.strict and warnings) else 0


if __name__ == "__main__":
    sys.exit(main())
