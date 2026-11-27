# 神仙级转场

转场是最好的炫技时机：用户注意力最集中、内容在变化、动效有明确的意义（从这里到那里）。

## 目录
0. 转场语法：先定规矩
1. View Transitions 基础
2. 跨页面转场（多页站点）
3. 共享元素变形
4. 圆形扩散（主题切换、打开详情）
5. 方向感知滑动
6. 幕布叠层
7. 遮罩擦除
8. 方块溶解与像素化
9. 文字转场
10. FLIP 布局动画
11. 液态粘连
12. SVG 路径变形
13. 3D 翻转与立方体
14. 缩放穿越
15. WebGL 图片转场：水墨晕染、涟漪、故障……
16. 滚动转场：钉住、卡片堆叠、裁切揭幕
17. 开场序列
18. 框架里的路由转场
19. 禁忌

---

## 0. 转场语法：先定规矩

一个网站的转场要像一门语言，前后一致：

| 关系 | 转场 |
|---|---|
| 前进（下一页、下一步） | 新内容从右侧滑入 / 放大进入 |
| 后退 | 反方向：从左滑入 / 缩小退出 |
| 进入更深层级（列表 → 详情） | 共享元素变形，或从点击处圆形扩散 |
| 同级切换（标签、筛选） | 交叉淡化，或同轴短距离滑动 |
| 打开临时层（弹窗、抽屉） | 从触发点或屏幕边缘长出来 |
| 换主题、换模式 | 从按钮处圆形扩散 |

时长 400–800ms；转场期间可以打断；任何转场都不能让用户等超过 1 秒。

## 1. View Transitions 基础

浏览器先给旧画面拍快照，执行你的 DOM 更新，再给新画面拍快照，然后在两张快照之间做动画。Chrome / Edge 111+、Safari 18+ 支持；不支持时 `JX.vt` 直接执行更新，不报错。

```js
JX.vt(() => render(nextState), { type: 'slide' });   // fade | slide | slide-back | zoom | blur | lift
```
原生写法与自定义：
```js
document.startViewTransition(() => updateDOM());
```
```css
::view-transition-old(root) { animation: 300ms var(--ease-in) both fade-out; }
::view-transition-new(root) { animation: 500ms var(--ease-out) both rise-in; }
```
伪元素树：`::view-transition` → `::view-transition-group(名字)` → `::view-transition-image-pair(名字)` → `-old(名字)` / `-new(名字)`。`root` 是整页；给任意元素 `view-transition-name: hero` 就能单独动它。

**要点**
- `view-transition-name` 在同一时刻必须唯一，重复会让整个转场失败。列表里只给“被点的那一个”临时加名字。
- 转场期间页面是快照，不可交互；所以要短。
- motion.css 已经写好 fade / slide / slide-back / zoom / blur / lift / circle 七种类型的样式。

## 2. 跨页面转场（多页站点）

同源的普通链接跳转也能有转场（Chrome 126+、Safari 18.2+）。两个页面都加上：
```css
@view-transition { navigation: auto; }        /* motion.css 已包含 */
```
页面之间同名的元素会自动变形：两页的 logo、标题、封面图都写同一个 `view-transition-name`。

按导航方向设置类型：
```js
window.addEventListener('pagereveal', (e) => {
  if (!e.viewTransition) return;
  const back = navigation.activation?.navigationType === 'traverse';   // 浏览器前进/后退
  e.viewTransition.types.add(back ? 'slide-back' : 'slide');
});
```
**降级**：不支持的浏览器用 `JX.pages({ colors: ['var(--accent)', 'var(--fg)'] })`——点击同站链接时幕布盖住、跳转、新页面揭开。头部内联脚本加一句，避免新页面闪一下：
```html
<script>try{if(sessionStorage.getItem('jx-pt'))document.documentElement.classList.add('jx-pt')}catch(e){}</script>
```

## 3. 共享元素变形

最“神”的转场：缩略图飞起来变成详情页大图，标题从卡片里滑到页头。
```js
card.addEventListener('click', () => {
  JX.morph(card.querySelector('img'), () => {
    showDetail(item);                                  // 换成详情视图
    return document.querySelector('.detail img');      // 返回目标元素
  });
});
```
细节：
```css
/* 比例不同的图片变形时别拉伸 */
::view-transition-old(jx-morph), ::view-transition-new(jx-morph) { height: 100%; object-fit: cover; }
::view-transition-group(jx-morph) { animation-duration: 600ms; animation-timing-function: var(--ease-out-expo); }
```
- 同时变形多个元素（图、标题、价格）就给它们各自的名字，并让它们错开 40–60ms 更有层次：`::view-transition-group(title) { animation-delay: 60ms; }`。
- 文字变形时字号差太大会糊，可以让文字交叉淡化，只让图片变形。

## 4. 圆形扩散（主题切换、打开详情）

新画面从点击处以圆形展开，旧画面被吞没。
```js
JX.themeToggle(document.querySelector('[data-theme-toggle]'));   // 主题切换：自动从按钮处扩散
JX.circle(() => openPanel(), { x: e.clientX, y: e.clientY, duration: 700 });
JX.circle(() => closePanel(), { x, y, reverse: true });          // 收拢回某一点
```
原理：
```js
const t = document.startViewTransition(update);
await t.ready;
const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
document.documentElement.animate(
  { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
  { duration: 700, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' });
```
同时要关掉根的默认淡入淡出（motion.css 里 `html[data-vt^="circle"]` 已处理）。

## 5. 方向感知滑动

标签页、分页、步骤条：往后走向左滑，往回走向右滑。
```js
const dir = newIndex > oldIndex ? 'slide' : 'slide-back';
JX.vt(() => showTab(newIndex), { type: dir });
```
只想让内容区滑、导航不动：给内容区 `view-transition-name: panel`，并为 `::view-transition-old(panel)` / `new(panel)` 写滑动动画，根保持默认。

## 6. 幕布叠层

两三层品牌色依次盖住屏幕 → 换内容 → 依次揭开。作品集、工作室、活动站的经典转场。
```js
JX.curtain(() => loadProject(id), {
  colors: ['var(--accent)', 'oklch(0.2 0.02 260)'],   // 后面的在上层
  direction: 'up',                                     // up | down | left | right
  duration: 620, stagger: 90
});
```
- 两层最好看，三层是上限。
- 最上层的颜色就是“中场”颜色，可以在上面放 logo 或项目名，停留 200–400ms 更有仪式感。
- 总时长（盖 + 揭）控制在 1.2–1.6s。

## 7. 遮罩擦除

新画面像被一把刷子扫出来。用视图转场 + `clip-path` / `mask`：
```css
html[data-vt="wipe"]::view-transition-old(root) { animation: none; }
html[data-vt="wipe"]::view-transition-new(root) { animation: wipe 700ms var(--ease-in-out) both; }
@keyframes wipe { from { clip-path: polygon(0 0, 0 0, -20% 100%, -20% 100%); }
                  to   { clip-path: polygon(0 0, 120% 0, 100% 100%, -20% 100%); } }   /* 斜切擦除 */
```
柔边擦除用渐变遮罩：
```css
@keyframes soft-wipe { from { mask-position: 100% 0; } to { mask-position: 0 0; } }
html[data-vt="soft"]::view-transition-new(root) {
  mask-image: linear-gradient(90deg, #000 40%, transparent 60%); mask-size: 300% 100%;
  animation: soft-wipe 800ms var(--ease-in-out) both;
}
```
调用：`JX.vt(update, { type: 'wipe' })`。

## 8. 方块溶解与像素化

```js
JX.blocks(() => update(), { pattern: 'random' });                       // 随机方块
JX.blocks(() => update(), { pattern: 'diagonal', color: 'var(--accent)' }); // 对角扫过
JX.blocks(() => update(), { pattern: 'radial', x: e.clientX, y: e.clientY }); // 从点击处扩散
```
复古、游戏、像素风的首选。图片之间的像素化用 `JX.glSlider` 的 `pixel` 效果。

## 9. 文字转场

| 效果 | 用法 | 适合 |
|---|---|---|
| 行遮罩升起 | `data-split="lines"` | 大标题入场，最有编辑感 |
| 逐字浮现 | `data-split="chars"` + `--split-blur: 12px` | 中文短标题、诗句 |
| 乱码解码 | `data-scramble` / `data-scramble="hover"` | 科技、赛博、导航悬停 |
| 计数滚动 | `data-count` | 数据 |

**模糊变形（文字 A 融化成文字 B）**：两层文字交替做模糊和透明，容器加一个阈值滤镜，笔画会像液体一样粘连：
```html
<svg width="0" height="0" style="position:absolute"><filter id="threshold">
  <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 255 -140"/></filter></svg>
<div class="morph" style="filter: url(#threshold)"><span id="a">匠心</span><span id="b">独运</span></div>
```
```js
// 每帧：fraction 从 0 到 1
a.style.filter = `blur(${Math.min(8 / (1 - f) - 8, 100)}px)`; a.style.opacity = Math.pow(1 - f, 0.4);
b.style.filter = `blur(${Math.min(8 / f - 8, 100)}px)`;       b.style.opacity = Math.pow(f, 0.4);
```
（两层文字绝对定位叠在一起；适合轮换展示几个关键词。）

## 10. FLIP 布局动画

筛选、排序、增删、展开：元素从旧位置平滑滑到新位置。
```js
JX.flip('.grid > .item', () => {
  items.forEach((el) => { el.hidden = !el.matches(`[data-tag="${tag}"]`); });
}, { duration: 560, stagger: 15 });
```
原理：记录旧位置（First）→ 改 DOM（Last）→ 用 transform 把元素放回旧位置（Invert）→ 动画到 none（Play）。尺寸变化时内容会被拉伸，`scale: false` 只做位移，或改用共享元素变形。

Vue 的 `<TransitionGroup>` 和 Svelte 的 `animate:flip` 自带 FLIP。

## 11. 液态粘连

两个形状靠近时像水滴一样连在一起：模糊 + 提高透明度对比（kit.js 自动注入 `#jx-goo` 滤镜）：
```html
<nav class="fx-gooey"><span class="blob"></span><span class="blob"></span></nav>
```
用于：菜单展开时的圆点分裂、标签指示器的拉伸滑动、加载动画。注意滤镜会让内部文字也变糊——文字放在滤镜层外面。

## 12. SVG 路径变形

形状 A 变成形状 B（图标切换、装饰形状、logo 演变）：
- CSS：`path { transition: d 600ms var(--ease-in-out); }`，两个路径的指令数量和类型必须一致。Chrome / Firefox 支持，Safari 不支持（会直接跳变）。
- 稳妥：GSAP MorphSVGPlugin（3.13 起免费，`https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/MorphSVGPlugin.min.js`），自动补点：
  ```js
  gsap.registerPlugin(MorphSVGPlugin);
  gsap.to('#icon', { morphSVG: '#icon-next', duration: 0.6, ease: 'power2.inOut' });
  ```

## 13. 3D 翻转与立方体

卡片翻面：
```css
.flip { perspective: 1200px; }
.flip-inner { position: relative; transform-style: preserve-3d; transition: transform 700ms var(--ease-in-out); }
.flip.is-flipped .flip-inner { transform: rotateY(180deg); }
.flip-face { position: absolute; inset: 0; backface-visibility: hidden; }
.flip-back { transform: rotateY(180deg); }
```
立方体换面：容器 `transform: translateZ(-50vw) rotateY(-90deg)`，四个面各自 `rotateY(n*90deg) translateZ(50vw)`。只用于少数戏剧时刻（活动页、游戏）；产品页别用。

## 14. 缩放穿越

镜头冲进一个元素（窗口、门、屏幕、一个字），穿过去到达下一个场景。

视图转场版：
```css
html[data-vt="dive"]::view-transition-old(root) { animation: dive-out 900ms var(--ease-in) both; }
html[data-vt="dive"]::view-transition-new(root) { animation: dive-in 900ms var(--ease-out-expo) both; }
@keyframes dive-out { to { transform: scale(4); opacity: 0; filter: blur(8px); } }
@keyframes dive-in  { from { transform: scale(.6); opacity: 0; } }
```
设置 `transform-origin` 为被点击的元素中心，方向感更强。滚动版：GSAP ScrollTrigger 钉住首屏，把某个元素从 `scale: 1` 放大到铺满屏幕，再淡出进入下一节。

## 15. WebGL 图片转场：水墨晕染、涟漪、故障……

`assets/js/gl-transition.js`，零依赖：
```html
<div class="gallery" style="aspect-ratio: 16/9"></div>
<script src="jx/gl-transition.js"></script>
<script>
const s = JX.glSlider(document.querySelector('.gallery'), {
  slides: ['img/1.jpg', 'img/2.jpg', 'img/3.jpg'],
  labels: ['春：新芽', '夏：浓荫', '秋：落叶'],
  effect: 'ink', ink: '#1a1612'
});
next.onclick = () => s.next();
gallery.onclick = (e) => s.next({ effect: 'ripple', origin: s.originFrom(e) });
</script>
```

| 效果 | 气质 | 适合 |
|---|---|---|
| `ink` 水墨晕染 | 东方、人文、诗意 | 茶、文化、艺术、新中式 |
| `displace` 流体位移 | 时尚、艺术 | 时装、画廊、香水 |
| `ripple` 涟漪 | 自然、水、点击触发 | 饮品、海洋、温泉 |
| `glitch` 故障 | 科技、音乐、游戏 | 电子音乐、电竞、赛博 |
| `swirl` 漩涡 | 梦幻、魔法 | 奇幻、儿童、梦境 |
| `zoom` 缩放穿越 | 速度、前进 | 汽车、运动、旅行 |
| `pixel` 像素化 | 复古、游戏 | 像素风、怀旧 |

图片最好同源；跨域图片需要服务器允许 CORS。容器必须有尺寸（`aspect-ratio`）。只在转场时渲染，静止时零开销；减弱动效时自动改成 300ms 淡化。

## 16. 滚动转场：钉住、卡片堆叠、裁切揭幕

**卡片堆叠**（下一张卡盖上来，上一张缩小变暗）：
```css
.stack-card { position: sticky; top: 10vh; }
@supports (animation-timeline: view()) {
  .stack-card { animation: recede linear both; animation-timeline: view(); animation-range: exit-crossing 0% exit-crossing 100%; }
  @keyframes recede { to { transform: scale(.9); filter: brightness(.6); } }
}
```
**裁切揭幕**（下一节像窗户一样从小变大）：
```css
.reveal-section { clip-path: inset(12% 12% round 32px); animation: open linear both;
  animation-timeline: view(); animation-range: entry 0% cover 40%; }
@keyframes open { to { clip-path: inset(0 0 round 0); } }
```
**钉住叙事**、**横向滚动区块**：见 `motion.md` 第 6 节的 GSAP 写法。

## 17. 开场序列

只有在真的有资源要加载时（3D 模型、大视频）才做加载页：
- 总长 ≤ 1.5s；进度是真实的（`Promise.all` 资源加载进度），不是假装在加载。
- 结尾接一个转场直接进首屏：数字走到 100 → 幕布揭开 → 首屏标题行遮罩升起。
- 同一会话第二次进入跳过（`sessionStorage`）。
- 内容必须在 HTML 里，加载页只是盖在上面；搜索引擎和关掉 JS 的人照样能看到。

## 18. 框架里的路由转场

**React**
```jsx
import { flushSync } from 'react-dom';
function navigate(next) {
  if (!document.startViewTransition) return setPage(next);
  document.startViewTransition(() => flushSync(() => setPage(next)));
}
```
React Router 7：`<Link to="/x" viewTransition>`；组件级进出场用 Motion 的 `AnimatePresence`。

**Vue / Nuxt**
```js
let finish = null;
router.beforeResolve(() => {
  if (!document.startViewTransition) return;
  return new Promise((resolve) => {
    document.startViewTransition(() => new Promise((done) => { finish = done; resolve(); }));
  });
});
router.afterEach(async () => { await nextTick(); if (finish) { finish(); finish = null; } });   // 新路由渲染完再拍新快照
```
Nuxt：`experimental: { viewTransition: true }`。组件级用 `<Transition>`。

**SvelteKit**
```js
import { onNavigate } from '$app/navigation';
onNavigate((nav) => {
  if (!document.startViewTransition) return;
  return new Promise((resolve) => document.startViewTransition(async () => { resolve(); await nav.complete; }));
});
```
**Astro**：布局里加 `<ClientRouter />`，元素上写 `transition:name="hero"`。

## 19. 禁忌

- 每次点击都转场——日常高频操作要快，不要仪式感。
- 转场挡住内容超过 1 秒；转场期间不能取消。
- 方向混乱：前进有时左滑有时右滑。
- 一页里用五六种不同的转场——选一两种，形成语法。
- 大幅缩放、旋转、闪烁没有减弱动效的替代（会让人晕）。
- 滚动劫持破坏原生滚动（触控板惯性、键盘翻页、读屏）。
- 重复的 `view-transition-name`（整个转场会失败）。
