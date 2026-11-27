# 炫酷特效配方

**分寸第一**：一页挑 1–3 个特效，集中在签名时刻；同类特效（比如两种发光）不要同时出现。每个特效都要在“减弱动效”下停下来，在触屏上有合理的表现。
标 **[资产]** 的已在 `assets/` 里实现，直接用；其余给出完整代码。

## 目录
1. 光：辉光、霓虹、聚光灯、流光边框、扫光、镭射
2. 质感：颗粒、玻璃、液态玻璃、扫描线、水墨边、纸纹
3. 文字：拆字、乱码解码、渐变字、镂空、故障、可变字重、环形文字、打字机
4. 指针：磁吸、倾斜、跟随光标、悬停填充、悬停预览图、墨迹拖尾
5. 背景：着色器、极光、网格点阵、粒子星座、星空跃迁
6. 数据与状态：数字滚动、呼吸点、骨架屏、跑马灯、庆祝
7. 搭配建议

---

## 1. 光

**辉光（多层阴影）**——让按钮、图标、数字在暗底上发光：
```css
.glow { color: oklch(0.9 0.12 200);
  text-shadow: 0 0 .05em #fff, 0 0 .2em currentColor, 0 0 .6em color-mix(in oklch, currentColor 50%, transparent); }
.glow-box { box-shadow: 0 0 0 1px color-mix(in oklch, var(--accent) 60%, transparent),
  0 0 24px -4px color-mix(in oklch, var(--accent) 60%, transparent), inset 0 0 12px -6px var(--accent); }
```
**霓虹字 [资产]** `.fx-neon`（`.is-flicker` 偶尔闪一下）。只放暗底上，只给短词。

**聚光灯卡片 [资产]** `.fx-spotlight` + `data-spotlight`：光晕和边框亮光跟着指针走；`data-spotlight="group"` 时一组卡片共用一束光（暗黑科技风的招牌）。

**流光边框 [资产]** `.fx-beam`：一束光沿边框转圈（`@property` 驱动锥形渐变角度）。只给一个最重要的卡片或按钮。

**扫光 [资产]** `.fx-shine`：悬停时一道斜光扫过按钮。

**镭射 / 全息 [资产]** `.fx-holo` + `data-tilt`：随倾斜角度变色。静止时几乎不可见，转动时才泛彩——这才高级。

## 2. 质感

**颗粒 [资产]** `.fx-grain`（`--grain: .08–.2`）：叠在任何渐变、着色器、大色块上，消除色带、增加胶片感。几乎零成本，强烈推荐。

**玻璃 [资产]** `.fx-glass`：模糊 + 提饱和 + 细亮边 + 顶部高光。背后必须有色彩。

**液态玻璃（边缘折射，渐进增强）**——Chrome 支持用 SVG 滤镜做背景折射，其他浏览器退回普通玻璃：
```html
<svg width="0" height="0" style="position:absolute"><filter id="liquid">
  <feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="2" seed="3" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="38" xChannelSelector="R" yChannelSelector="G"/></filter></svg>
<style>
.liquid { backdrop-filter: blur(6px) saturate(1.5); border-radius: 28px; border: 1px solid oklch(1 0 0 / .4);
  box-shadow: inset 0 1px 1px oklch(1 0 0 / .6), inset 0 -8px 16px -8px oklch(1 0 0 / .25), var(--shadow-3); }
@supports (backdrop-filter: url(#liquid)) { .liquid { backdrop-filter: url(#liquid) blur(4px) saturate(1.6); } }
</style>
```

**扫描线 [资产]** `.fx-scanlines`：复古屏幕、终端、赛博。

**水墨边 [资产]** `.fx-ink`：SVG 湍流位移让文字和形状边缘像墨渗进宣纸。用在大字、印章、插画上。

**纸纹**：
```css
.paper { background-color: oklch(0.96 0.015 85);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='p'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.04' numOctaves='5'/%3E%3CfeColorMatrix values='0 0 0 0 .45  0 0 0 0 .38  0 0 0 0 .28  0 0 0 .08 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23p)'/%3E%3C/svg%3E"); }
```

## 3. 文字

**拆字入场 [资产]** `data-split="chars | words | lines"`：中文按字或按词拆，标点自动粘在前一个字上、不会落到行首；读屏只读一遍原文。可调 `--split-stagger`、`--split-blur`、`--split-dur`、`--split-delay`。
- 标题行遮罩升起：`data-split="lines"`（最有编辑感）
- 中文短标题逐字带模糊浮现：`data-split="chars" style="--split-stagger: 90ms; --split-blur: 10px"`

**乱码解码 [资产]** `data-scramble`（进入视口时）/ `data-scramble="hover"`（悬停时）。中文用千字文里的字做乱码，比英文乱码更有味道。只用于短文字。

**渐变字 [资产]** `.fx-gradient-text`（`.is-flow` 缓慢流动）。只给一个短标题；正文、按钮不用。

**镂空字 [资产]** `.fx-outline-text`：用八向阴影画外轮廓（可变字体用描边会露出内部重叠线）；确定是静态字体时可用 `.is-stroke` 真透明描边。

**故障字 [资产]** `.fx-glitch`：`<span class="fx-glitch" data-text="同样的字">同样的字</span>`，大部分时间静止，偶发错位。

**可变字重随指针变化**——离指针越近的字越粗（需要可变字体，如 Noto Sans SC VF、Fraunces）：
```js
const letters = [...document.querySelectorAll('.weight-wave span')];   // 每个字一个 span
addEventListener('pointermove', (e) => {
  for (const s of letters) {
    const r = s.getBoundingClientRect();
    const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    s.style.fontVariationSettings = `"wght" ${Math.round(300 + 600 * Math.max(0, 1 - d / 240))}`;
  }
}, { passive: true });
```
```css
.weight-wave span { transition: font-variation-settings .25s var(--ease-out); }
```

**环形文字**（印章、徽章、旋转标签）：
```html
<svg class="ring" viewBox="0 0 200 200" aria-hidden="true">
  <defs><path id="ring-path" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0"/></defs>
  <text font-size="15" letter-spacing="4"><textPath href="#ring-path">匠心独运　精益求精　匠心独运　精益求精　</textPath></text>
</svg>
<style>.ring { width: 140px; animation: jx-spin 24s linear infinite; } .ring text { fill: currentColor; }</style>
```

**打字机**（终端风）：
```js
async function type(el, text, cps = 28) {
  el.textContent = '';
  for (const ch of text) { el.textContent += ch; await new Promise((r) => setTimeout(r, 1000 / cps * (/[，。,.]/.test(ch) ? 6 : 1))); }
}
```
配一个闪烁光标：`.caret { display: inline-block; width: .6ch; height: 1.1em; background: currentColor; animation: blink 1s steps(1) infinite; } @keyframes blink { 50% { opacity: 0; } }`。

## 4. 指针

**磁吸 [资产]** `data-magnetic="0.3"`；里面的文字加 `data-magnetic-inner` 会多一层视差。
**3D 倾斜 [资产]** `data-tilt="10"` + `.fx-tilt`；子元素 `style="--depth: 40"` 浮起。
**跟随光标 [资产]** `JX.cursor()`；可点元素上写 `data-cursor="查看"` 会变成带字的圆。原生光标保留。

**悬停填充（从指针进入的方向长出来）**：
```css
.fill-btn { position: relative; overflow: hidden; isolation: isolate; transition: color .4s var(--ease-out); }
.fill-btn::before { content: ""; position: absolute; left: var(--x, 50%); top: var(--y, 50%); z-index: -1;
  width: 260%; aspect-ratio: 1; border-radius: 50%; background: var(--fg);
  transform: translate(-50%, -50%) scale(0); transition: transform .5s var(--ease-out); }
.fill-btn:hover { color: var(--bg); }
.fill-btn:hover::before { transform: translate(-50%, -50%) scale(1); }
```
```js
document.querySelectorAll('.fill-btn').forEach((b) => ['pointerenter', 'pointerleave'].forEach((t) =>
  b.addEventListener(t, (e) => { const r = b.getBoundingClientRect();
    b.style.setProperty('--x', `${e.clientX - r.left}px`); b.style.setProperty('--y', `${e.clientY - r.top}px`); })));
```

**悬停预览图**（作品列表：指针移到标题上，图片跟着指针浮现）：
```html
<ul class="works"><li data-img="img/a.jpg">青瓷茶器</li><li data-img="img/b.jpg">竹编灯具</li></ul>
<img class="peek" alt="" aria-hidden="true">
<style>
.peek { position: fixed; left: 0; top: 0; width: 280px; aspect-ratio: 4/5; object-fit: cover; border-radius: 12px;
  pointer-events: none; opacity: 0; scale: .85; transition: opacity .3s var(--ease-out), scale .4s var(--ease-out); z-index: 50; }
.peek.on { opacity: 1; scale: 1; }
@media (hover: none) { .peek { display: none; } }
</style>
<script>
const peek = document.querySelector('.peek'); let x = 0, y = 0, tx = 0, ty = 0;
document.querySelectorAll('.works li').forEach((li) => {
  li.addEventListener('pointerenter', () => { peek.src = li.dataset.img; peek.classList.add('on'); });
  li.addEventListener('pointerleave', () => peek.classList.remove('on'));
});
addEventListener('pointermove', (e) => { tx = e.clientX + 24; ty = e.clientY - 160; });
(function loop() { x += (tx - x) * .15; y += (ty - y) * .15; peek.style.transform = `translate(${x}px, ${y}px)`; requestAnimationFrame(loop); })();
</script>
```

**墨迹拖尾**（指针划过留下渐渐淡去的墨痕，新中式首屏的好搭档）：
```js
function inkTrail(canvas, color = 'rgba(20, 18, 15, 0.85)') {
  if (!matchMedia('(pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d'); let last = null, raf = 0;
  const fit = () => { const d = Math.min(devicePixelRatio, 2); canvas.width = canvas.clientWidth * d; canvas.height = canvas.clientHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
  fit(); addEventListener('resize', fit);
  canvas.parentElement.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() };
    if (last) {
      const v = Math.hypot(p.x - last.x, p.y - last.y) / Math.max(1, p.t - last.t);
      ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.5, 9 - v * 4);   // 快则细，慢则粗
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    last = p; if (!raf) raf = requestAnimationFrame(fade);
  });
  function fade() {   // 每帧擦掉一点，墨迹慢慢消散
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,0.035)';
    ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.globalCompositeOperation = 'source-over';
    raf = requestAnimationFrame(fade);
  }
}
```
画布 `position: absolute; inset: 0; pointer-events: none`，叠在宣纸底上；加 `.fx-ink` 让笔触边缘毛糙。

## 5. 背景

**着色器背景 [资产]** `shader-bg.js`：
```html
<section class="hero" data-shader="flow" data-colors="oklch(0.97 0.01 230), oklch(0.9 0.04 200), oklch(0.85 0.06 255), oklch(0.99 0.005 90)">
```
| 预设 | 样子 | 适合 |
|---|---|---|
| `mesh` | 四色柔光网格渐变，缓慢游走，跟随指针 | 产品、AI、品牌首屏 |
| `flow` | 域扭曲噪声：釉面、大理石、丝绸 | 新中式、奢华、艺术 |
| `aurora` | 夜空上的三道光幕 | 夜间主题、AI、音乐 |
| `nebula` | 深空星云与星点 | 科幻、游戏、天文 |

亮暗用不同预设：`JX.shaderBg(el, { preset: { light: 'flow', dark: 'aurora' }, colors: { light: [...], dark: [...] } })`。颜色写 CSS 变量也行，主题切换时自动重新取色。

**极光（纯 CSS）[资产]** `.fx-aurora`：没有 WebGL 时的轻量版本。

**网格 / 点阵 [资产]** `.fx-grid` / `.fx-dots`：中心清晰、四周淡出。暗黑科技、开发者工具的底。

**粒子星座**（点和连线，指针排斥）：
```js
function constellation(canvas, { density = 70, link = 120, rgb = '120, 140, 255' } = {}) {
  const ctx = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w, h, pts = [], m = { x: -1e4, y: -1e4 };
  function fit() {
    const d = Math.min(devicePixelRatio, 2); w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * d; canvas.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    const n = Math.round(density * Math.min(1.4, (w * h) / (1280 * 800)));
    pts = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25 }));
  }
  function draw() {
    ctx.clearRect(0, 0, w, h);
    for (const p of pts) {
      const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
      if (d < 140) { p.vx += dx / d * .06; p.vy += dy / d * .06; }
      p.vx *= .985; p.vy *= .985; p.x = (p.x + p.vx + w) % w; p.y = (p.y + p.vy + h) % h;
    }
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < link) { ctx.strokeStyle = `rgba(${rgb}, ${(1 - d / link) * .35})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    ctx.fillStyle = `rgba(${rgb}, .9)`;
    for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 1.4, 0, 6.283); ctx.fill(); }
    if (!still && !document.hidden) requestAnimationFrame(draw);
  }
  fit(); addEventListener('resize', fit);
  canvas.parentElement.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); m = { x: e.clientX - r.left, y: e.clientY - r.top }; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !still) requestAnimationFrame(draw); });
  draw();
}
```
这是被用烂的效果——只在主题真的与“网络、连接、星图”有关时用，并且换成主体的颜色。

**星空跃迁**（穿越星海，适合加载、转场、科幻首屏）：
```js
function warp(canvas, { n = 500, speed = 0.012 } = {}) {
  const ctx = canvas.getContext('2d'); let w, h;
  const stars = Array.from({ length: n }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }));
  const fit = () => { w = canvas.width = canvas.clientWidth; h = canvas.height = canvas.clientHeight; };
  fit(); addEventListener('resize', fit);
  (function frame() {
    ctx.fillStyle = 'rgba(6, 8, 20, .35)'; ctx.fillRect(0, 0, w, h);                 // 留一点残影形成光轨
    for (const s of stars) {
      const px = s.x / s.z * w * .5 + w / 2, py = s.y / s.z * h * .5 + h / 2;
      s.z -= speed; if (s.z <= .02) { s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; s.z = 1; continue; }
      const nx = s.x / s.z * w * .5 + w / 2, ny = s.y / s.z * h * .5 + h / 2;
      ctx.strokeStyle = `rgba(210, 225, 255, ${1 - s.z})`; ctx.lineWidth = (1 - s.z) * 2;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nx, ny); ctx.stroke();
    }
    requestAnimationFrame(frame);
  })();
}
```
转场时把 `speed` 从 0.004 拉到 0.05 再落回，就是“跃迁”。

## 6. 数据与状态

**数字滚动 [资产]** `data-count="12800" data-suffix=" 人"`：自动等宽数字、锁定宽度防抖、按页面语言加千分位。
**呼吸点 [资产]** `.fx-pulse`：在线、直播、实时状态。
**骨架屏 [资产]** `.fx-skeleton`：形状和真实内容一致。
**跑马灯 [资产]** `data-marquee="60"`（每秒 60px 匀速，内容自动复制无缝循环，悬停暂停，两端淡出）。

**庆祝**（只给真正值得庆祝的时刻：付款成功、完成里程碑）——轻量彩纸：
```js
function confetti(x = innerWidth / 2, y = innerHeight / 3, colors = ['#e4572e', '#f3a712', '#29335c', '#a8c686']) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 80; i++) {
    const p = document.createElement('i'), a = Math.random() * Math.PI * 2, v = 6 + Math.random() * 8;
    p.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:8px;height:12px;background:${colors[i % colors.length]};pointer-events:none;z-index:999;border-radius:2px`;
    document.body.appendChild(p);
    p.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 },
      { transform: `translate(${Math.cos(a) * v * 30}px, ${Math.sin(a) * v * 30 + 300}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }],
      { duration: 1400 + Math.random() * 800, easing: 'cubic-bezier(.2,.6,.4,1)' }).finished.then(() => p.remove());
  }
}
```

## 7. 搭配建议

| 风格 | 推荐组合（选其中 1–3 个） |
|---|---|
| 暗黑科技 | 网格底 + 聚光灯卡片 + 流光边框（只给一张卡） |
| 新中式 | flow 着色器（淡）+ 水墨边 + 拆字 + 墨迹拖尾 / ink 转场 |
| 赛博朋克 | 霓虹字 + 故障字（偶发）+ 扫描线 + 乱码解码 |
| AI / 梦幻 | aurora 或 mesh 着色器 + 颗粒 + 玻璃 |
| 潮玩 / 收藏 | 倾斜 + 镭射 + 磁吸 |
| 编辑杂志 | 行遮罩升起 + 下划线描绘 + 悬停预览图 |
| 奢华 | 慢视差 + 扫光（只一次）+ 颗粒 |
| 科幻 / 游戏 | nebula 着色器 + 星空跃迁转场 + 数字滚动 |

**不要**：聚光灯 + 流光 + 霓虹 + 玻璃全上；粒子星座当万能背景；所有标题都渐变；特效挡住文字。
