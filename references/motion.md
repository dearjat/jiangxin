# 动效系统

## 目录
1. 动效的四个用途
2. 时长
3. 缓动：曲线与弹簧
4. 编排：顺序、交错、首屏序列
5. 进场与离场
6. 滚动动画
7. 实现选型
8. 代码配方
9. 性能
10. 减弱动效

---

## 1. 动效的四个用途

每段动画至少服务一个：
1. **反馈**：我点到了、它在处理、它成功了。
2. **方位**：新东西从哪来、旧东西到哪去（菜单从按钮长出来，删除的条目缩回去）。
3. **连续**：两个状态之间是同一个东西在变（缩略图变成详情大图）。
4. **气质**：品牌的性格——沉稳、利落、俏皮、厚重。

只为“好看”而动的，一页只允许一处（那就是签名时刻）。

## 2. 时长

| 场景 | 时长 |
|---|---|
| 按压、颜色、图标切换 | 100–150ms |
| 开关、提示、下拉、标签切换 | 180–240ms |
| 弹层、抽屉、卡片展开 | 280–400ms |
| 区块入场、页面转场 | 450–700ms |
| 首屏编排（整体） | ≤ 1500ms，600ms 内主要文字可读 |
| WebGL 转场 | 900–1800ms |
| 环境循环 | 8–30s |

- 距离越远时间越长，但不是线性：移动 2 倍距离，时长约 1.3 倍。
- 手机上略快（×0.85），大屏上略慢。
- 离开比进入快 25–35%。
- 频繁发生的动作要更快（每天点几十次的按钮，动效 ≤ 150ms）。

## 3. 缓动：曲线与弹簧

tokens.css 里的曲线：

| 令牌 | 曲线 | 用于 |
|---|---|---|
| `--ease-out` | cubic-bezier(0.22, 1, 0.36, 1) | 默认：进入、展开、悬停 |
| `--ease-out-expo` | cubic-bezier(0.16, 1, 0.3, 1) | 戏剧化减速：首屏、大位移、遮罩升起 |
| `--ease-in` | cubic-bezier(0.5, 0, 0.75, 0) | 离开、收起 |
| `--ease-in-out` | cubic-bezier(0.65, 0, 0.35, 1) | 屏内从 A 移到 B、转场 |
| `--ease-spring-gentle` | linear(…) 回弹约 1% | 稳重的弹性：卡片落位 |
| `--ease-spring-snappy` | linear(…) 回弹约 8% | 开关、徽章、点赞 |
| `--ease-spring-bouncy` | linear(…) 回弹约 23% | 俏皮：贴纸、儿童产品；配 800ms |

弹簧曲线是按真实阻尼振动算出来再采样的 `linear()`，配 `--dur-spring`（500–800ms）用：
```css
.toggle-thumb { transition: transform var(--dur-spring) var(--ease-spring-snappy); }
```

**规则**
- 进入用减速（ease-out），离开用加速（ease-in），屏内移动用 in-out。
- 线性只给：进度条、匀速旋转、跑马灯。
- 不要用默认的 `ease`，不要所有东西一条曲线。
- 回弹（back-out、bouncy）只给小元素和俏皮的品牌；大面板回弹会显得廉价。

**JS 里的弹簧**（可打断的手势、拖拽松手）：
```js
// 半隐式欧拉积分：stiffness 刚度、damping 阻尼。170/26 柔和 · 300/22 利落 · 180/12 弹跳
function spring({ from, to, stiffness = 300, damping = 22, mass = 1, onUpdate, onDone }) {
  let x = from, v = 0, last = performance.now();
  (function tick(now) {
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    const a = (-stiffness * (x - to) - damping * v) / mass;
    v += a * dt; x += v * dt;
    onUpdate(x);
    if (Math.abs(v) < 0.01 && Math.abs(x - to) < 0.01) { onUpdate(to); onDone && onDone(); return; }
    requestAnimationFrame(tick);
  })(last);
}
```
**跟手阻尼**（磁吸、倾斜、视差、光标都用它，与帧率无关）：
```js
x += (target - x) * (1 - Math.exp(-lambda * dt));   // lambda 8 柔和 · 12 标准 · 20 紧跟
```

## 4. 编排：顺序、交错、首屏序列

- **顺序**：容器 → 标题 → 正文 → 行动 → 媒体。重要的先到。
- **交错**：同类元素依次出现，间隔 30–80ms，总长封顶约 500ms（元素多就缩短间隔，或只交错前 6 个）。
- **重叠**：下一段在上一段结束前就开始，像接力而不是排队。
- **方向来自原因**：下拉菜单从按钮往下长，提示从屏幕边缘滑入，删除的条目向被删的方向收走。
- **同一轴向**：前进向左滑、后退向右滑；进入更深层级用放大，返回用缩小。全站统一。

**首屏序列模板**（一次，且只有这一次）：
```
0ms      背景 / 着色器淡入（600ms）
150ms    标题逐行遮罩升起（每行间隔 90ms，900ms，--ease-out-expo）
450ms    副标题淡入 + 上移 12px（600ms）
600ms    主按钮出现（500ms），次按钮晚 80ms
800ms    视觉物件 / 3D 入场（1000ms）
1200ms   滚动提示开始轻微呼吸
```
用 `.jx-in` + `--d` 延迟就能写（见 motion.css），或用 GSAP 时间线。首屏序列**不能挡住交互**，也不要每次切回页面都重播。

## 5. 进场与离场

- 进场：减速、稍长、可以有小位移和模糊（`filter: blur(8px)` → 0 很有质感，但只用在少量大元素上）。
- 离场：加速、更短、更简单——淡出 + 小位移即可。
- **缩放不从 0 开始**：面板从 0.96，弹窗从 0.98，图标 / 徽章从 0.6 配弹簧。
- **新插入的元素**用 `@starting-style` 定义起始态：
  ```css
  .toast { transition: opacity .3s var(--ease-out), translate .3s var(--ease-out); }
  @starting-style { .toast { opacity: 0; translate: 0 12px; } }
  ```
- **从 `display: none` 切换**：`transition-behavior: allow-discrete` + 给 `display` 加入过渡列表。
- **先动画后移除**：`await el.animate([...], {...}).finished; el.remove();`

## 6. 滚动动画

**原则**
- 只给关键时刻：首屏之后的 2–3 个重点，而不是每个区块都“淡入上移”。
- 入场一次就好（不要上下滚动反复触发）。
- 触发点：元素顶部进入视口下方 85–88% 处。
- 位移小（16–32px），时长 600–900ms。
- **不能把关键内容藏在滚动触发后面**：JS 失败、截图、搜索引擎都要看得到（motion.css 只在 `html.js` 时隐藏）。

**CSS 原生滚动驱动**（零 JS，Chrome 115+、Safari 26+；不支持时元素保持静止可见）：
```css
@supports (animation-timeline: view()) {
  .reveal { animation: jx-rise linear both; animation-timeline: view(); animation-range: entry 5% cover 35%; }
  .progress { animation: jx-grow-x linear both; animation-timeline: scroll(root); }
  .parallax { animation: drift linear both; animation-timeline: view(); animation-range: cover; }
  @keyframes drift { from { translate: 0 -60px; } to { translate: 0 60px; } }
}
```
`animation-range` 关键词：`entry`（进入视口）、`exit`（离开）、`cover`（从开始进入到完全离开）、`contain`（完全在视口内）。

**kit.js 版本**：`data-reveal`、`data-stagger`、`data-split`、`data-parallax`，自动处理减弱动效。

**钉住叙事（GSAP ScrollTrigger）**：
```html
<script src="https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/ScrollTrigger.min.js"></script>
<script>
gsap.registerPlugin(ScrollTrigger);
gsap.timeline({ scrollTrigger: { trigger: '.story', start: 'top top', end: '+=200%', pin: true, scrub: 0.6 } })
  .to('.story .device', { rotateY: 25, scale: 0.9 })
  .to('.story .layer', { yPercent: -40, stagger: 0.1 }, '<')
  .to('.story .caption-2', { opacity: 1 }, '-=0.2');
</script>
```
- `scrub: 0.5–1` 让滚动带一点惯性。
- 钉住的长度别超过 3 屏，用户会以为卡住了。
- 横向滚动区块：钉住容器，`x: () => -(track.scrollWidth - innerWidth)`。

**平滑滚动库（Lenis 等）**：只给讲故事的营销页；应用、文档、长文不要用。必须尊重减弱动效。

## 7. 实现选型

| 需求 | 用 |
|---|---|
| 状态变化（悬停、展开、切换） | CSS transition |
| 循环、入场 | CSS @keyframes |
| JS 控制、可取消、要知道何时结束 | WAAPI：`el.animate()` |
| DOM 替换（切页、切视图、排序） | View Transitions（`JX.vt`），见 transitions.md |
| 复杂时间线、滚动钉住、文字拆分、SVG 变形 | GSAP 3.13（插件全部免费） |
| React 组件进出场、布局动画 | Motion（`motion/react`） |
| Vue 进出场 | `<Transition>` / `<TransitionGroup>`（自带 FLIP） |
| 3D | Three.js 渲染循环（见 three-d.md） |

一个项目只选一个动画库；只为一个淡入引入 GSAP 不值得。

## 8. 代码配方

**列表交错进入（纯 CSS）**
```html
<ul class="list"><li style="--i:0">…</li><li style="--i:1">…</li></ul>
<style>
.list li { animation: jx-rise .6s var(--ease-out) both; animation-delay: calc(var(--i) * 60ms); }
</style>
```

**WAAPI**
```js
const a = card.animate(
  [{ opacity: 0, transform: 'translateY(16px) scale(.98)' }, { opacity: 1, transform: 'none' }],
  { duration: 500, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
await a.finished;
```

**GSAP 首屏时间线 + 拆字**
```js
gsap.registerPlugin(SplitText);   // SplitText.min.js 同版本 CDN
const split = SplitText.create('.hero h1', { type: 'lines', mask: 'lines' });
gsap.timeline({ defaults: { ease: 'expo.out', duration: 1 } })
  .from(split.lines, { yPercent: 110, stagger: 0.09 })
  .from('.hero p', { opacity: 0, y: 12, duration: 0.6 }, 0.45)
  .from('.hero .btn', { opacity: 0, y: 10, stagger: 0.08, duration: 0.5 }, 0.6);
```

**Motion（React）**
```jsx
import { motion, AnimatePresence } from 'motion/react';
<AnimatePresence>
  {open && (
    <motion.div initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 4, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }} />
  )}
</AnimatePresence>
```

**SVG 描线**
```html
<path d="…" pathLength="1" class="draw"/>
<style>.draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 1.2s var(--ease-in-out) forwards; }
@keyframes draw { to { stroke-dashoffset: 0; } }</style>
```

**进度环**：`stroke-dasharray: 100; stroke-dashoffset: calc(100 - var(--p))`，`pathLength="100"`。

**数字滚动**：`<b data-count="12800" data-suffix=" 人">12800 人</b>`（kit.js，自动等宽、锁宽度防抖）。

## 9. 性能

- **只动合成层属性**：`transform`、`opacity`；`filter`、`clip-path` 在小面积上也可以。不要动画 `width / height / top / left / margin / padding / box-shadow`。
- 阴影要动：给伪元素放大阴影，动伪元素的 `opacity`（`.fx-lift` 就是这样做的）。
- `will-change` 只在动画即将开始时加、结束后去掉；不要全局挂。
- 大面积 `backdrop-filter`、`filter: blur()` 很贵：滚动时会掉帧，手机上减量。
- 先读后写：一帧里先集中读取布局（getBoundingClientRect），再集中写样式，避免布局抖动。
- 长页面：`content-visibility: auto; contain-intrinsic-size: auto 800px;`。
- rAF 循环在离开视口（IntersectionObserver）或切到后台（`document.hidden`）时暂停。
- 滚动监听用 `{ passive: true }` + rAF 节流。
- 用浏览器性能面板 4 倍 CPU 降速测一遍；60fps 的预算是每帧 16ms。

## 10. 减弱动效

用户开启“减弱动态效果”（`prefers-reduced-motion: reduce`）时：
- **去掉**：视差、自动播放、大位移、缩放穿越、旋转、滚动劫持、平滑滚动、首屏长序列。
- **保留**：≤ 200ms 的淡入淡出、状态反馈（按下、选中、加载）。
- motion.css 已全局处理；kit.js、transitions.js、shader-bg.js、gl-transition.js 都已自动降级。
- 自己写的 JS 动画先判断：`if (matchMedia('(prefers-reduced-motion: reduce)').matches) { 直接到终态 }`。
- 自动播放超过 5 秒的动画（轮播、背景视频），要给“暂停”按钮。
