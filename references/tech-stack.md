# 技术选型与工程落地

## 目录
1. 选型
2. 单文件 HTML
3. 版本锁定与 CDN（含国内网络）
4. React / Vue / Svelte
5. Tailwind 与组件库
6. 字体加载
7. 图片与媒体
8. 性能预算
9. SEO 与分享
10. 文件与样式组织

---

## 1. 选型

| 场景 | 方案 |
|---|---|
| 一次性展示页、原型、活动页 | 单文件 HTML（写完用 `scripts/inline.py` 内联资产） |
| 多页官网、文档站 | 静态多页 + 跨文档视图转场；内容多用 Astro |
| 有状态的应用、复杂交互 | Vite + React / Vue / Svelte |
| 已有项目 | 跟随项目已有的栈和组件库，只补令牌和工艺 |

不要为了一个页面引入框架；也不要在 React 项目里手写 DOM 操作绕开框架。

## 2. 单文件 HTML

骨架见 `assets/templates/starter.html`。要点：
- `<head>` 顺序：charset → viewport → title / description → theme-color → favicon → **防闪烁内联脚本** → 样式 → 脚本（`defer`）。
- 开发时引用 `jx/*.css`、`jx/*.js`；交付单文件时：
  ```
  python <skill>/scripts/inline.py index.html -o dist/index.html
  ```
  它会把本地 CSS/JS 内联（`defer` 脚本挪到 `</body>` 前保持执行顺序）、修正 CSS 里的相对 `url()`；加 `--images` 会把 200KB 以下的本地图片转成 data URI。
- 用户双击打开（file://）时 ES 模块的本地 import 会被浏览器拦截：assets 都是普通脚本，不受影响；Three.js 通过 import map 从 CDN 加载，也不受影响。

## 3. 版本锁定与 CDN（含国内网络）

**永远锁定确切版本号**，不要 `@latest`，不要只写大版本。以下版本已确认存在且可访问：

| 库 | 地址 |
|---|---|
| Three.js | `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js`，扩展：`…/three@0.170.0/examples/jsm/` |
| GSAP（含全部插件，3.13 起免费） | `https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js`、`ScrollTrigger.min.js`、`SplitText.min.js`、`MorphSVGPlugin.min.js` |
| Lenis 平滑滚动 | `https://cdn.jsdelivr.net/npm/lenis@1.3.4/dist/lenis.min.js` |

Three.js 用 import map：
```html
<script type="importmap">
{ "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
               "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/" } }
</script>
```

**国内网络**
- jsdelivr 偶尔不稳：同样路径换 `https://unpkg.com/包名@版本/路径`，或国内镜像 `https://registry.npmmirror.com/包名/版本/files/路径`（例：`https://registry.npmmirror.com/three/0.170.0/files/build/three.module.js`）。
- npm 安装慢：`npm config set registry https://registry.npmmirror.com`，或 `pnpm --registry https://registry.npmmirror.com`。
- Google Fonts 在大陆可能慢或打不开：正文用系统字体栈；特色字体自托管子集；必须用时准备好看的回退字体。
- 正式上线的项目：依赖用 npm 安装并打包，不依赖公共 CDN。

## 4. React / Vue / Svelte

**令牌和样式**：在入口文件引入 `jx/tokens.css`、`base.css`、`motion.css`（需要时再引 `effects.css`）。

**React**
```jsx
// index.html 里用普通 <script src="/jx/kit.js" defer> 引入，或复制进 public/
useEffect(() => { window.JX?.init(ref.current); }, []);   // 组件挂载后初始化 data-* 效果
```
- 组件进出场、布局动画：Motion（`npm i motion`，`import { motion, AnimatePresence } from 'motion/react'`）。
- 路由转场：`document.startViewTransition(() => flushSync(() => setState(...)))`，React Router 7 的 `<Link viewTransition>`。
- 3D：`@react-three/fiber` + `@react-three/drei`。

**Vue**
```js
onMounted(() => window.JX?.init(root.value));
```
- `<Transition>` / `<TransitionGroup>`（自带 FLIP，写 `.list-move { transition: transform .5s var(--ease-out); }`）。
- Nuxt 开启 `experimental.viewTransition`。

**Svelte**：内置 `transition:`、`animate:flip`；SvelteKit 用 `onNavigate` 接视图转场（见 `transitions.md`）。

## 5. Tailwind 与组件库

**Tailwind v4**：把令牌映射成主题变量（引用其他变量时用 `@theme inline`）：
```css
@import "tailwindcss";
@import "./jx/tokens.css";
@theme inline {
  --color-bg: var(--bg);           --color-surface: var(--surface);
  --color-fg: var(--fg);           --color-fg-2: var(--fg-2);
  --color-accent: var(--accent);   --color-line: var(--line);
  --font-display: var(--font-display);
  --ease-out-expo: var(--ease-out-expo);
  --radius-card: var(--radius-m);
}
```
然后写 `bg-bg text-fg border-line rounded-card ease-out-expo`。

**Tailwind v3**：`theme.extend.colors = { bg: 'var(--bg)', fg: 'var(--fg)', accent: 'var(--accent)' }`。

**规则**
- 不要交付 Tailwind 默认调色板（`indigo-500`、`gray-*`）和默认阴影 `shadow-lg` 的组合——那就是模板感的来源。
- 不要 `bg-gradient-to-r from-purple-500 to-pink-500`。
- **shadcn/ui**：它用 `--background --foreground --primary --border --radius` 等变量，把它们指向匠心令牌，改圆角，再调组件细节；不要原样交付默认外观。

## 6. 字体加载

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@600;700&display=swap" rel="stylesheet">
```
- 一定带 `display=swap`；只加载用到的字重。
- 自托管：woff2 + `unicode-range`；中文标题用子集（只含页面用到的字）。
- 回退字体对齐尺寸，减少换字时的跳动：
  ```css
  @font-face { font-family: "Fraunces Fallback"; src: local("Georgia"); size-adjust: 104%; ascent-override: 92%; descent-override: 24%; }
  h1 { font-family: "Fraunces", "Fraunces Fallback", var(--font-serif); }
  ```
- 只 `preload` 首屏标题那一个字体文件。

## 7. 图片与媒体

- 格式：AVIF / WebP 优先；`<picture>` 提供回退；SVG 用于图标和插画。
- 一定写 `width` 和 `height`（或 `aspect-ratio`），防止加载时跳动。
- 首屏大图 `fetchpriority="high"`，其余 `loading="lazy" decoding="async"`。
- 响应式：`srcset` + `sizes`。
- 背景视频：`muted autoplay loop playsinline` + `poster`，≤ 3MB，减弱动效时暂停，并提供暂停按钮。
- 没有真实图片时，不要外链随机图床；用排印、CSS / SVG 图形或着色器背景，或留出标注清楚的占位块。

## 8. 性能预算

| 指标 | 目标 |
|---|---|
| LCP（最大内容绘制） | < 2.5s |
| CLS（布局偏移） | < 0.1 |
| INP（交互响应） | < 200ms |
| 首屏 JS（不含 3D） | < 150KB gzip |
| 字体 | ≤ 2 个字族，首屏只等 1 个文件 |
| 首屏图片 | < 300KB |

- Three.js（约 150KB gzip）和模型在首屏文字渲染之后再加载，先显示海报图。
- 动画只动 transform / opacity；离屏暂停；见 `motion.md` 第 9 节。

## 9. SEO 与分享

```html
<title>具体的页面名 — 品牌</title>
<meta name="description" content="一句话说清这页是什么、对谁有用">
<meta property="og:title" content="…"><meta property="og:description" content="…">
<meta property="og:image" content="https://…/og.png">   <!-- 1200×630 -->
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#…" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#…" media="(prefers-color-scheme: dark)">
```
语义化标题层级、`lang`、有意义的链接文字；内容在 HTML 里，不要只在 JS 动画之后出现。

## 10. 文件与样式组织

```
project/
├── index.html
├── jx/                 ← 从 skill 复制：tokens.css base.css motion.css effects.css kit.js transitions.js …
├── css/site.css        ← 本站组件，只用令牌
├── js/site.js          ← 本站交互
└── img/
```
- 层级顺序：`@layer jx.reset, jx.base, jx.motion, jx.effects;` 之后是你自己的样式（不放进 layer，天然优先），不用拼选择器权重。
- 组件变体用自定义属性，而不是复制一份类：`.btn { --btn-bg: var(--accent); background: var(--btn-bg); } .btn.is-quiet { --btn-bg: transparent; }`。
- 注意选择器权重冲突：`.section .title` 和 `.hero h1` 这类互相覆盖，尤其是区块之间的 margin / padding。
