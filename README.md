<div align="center">

# 匠心 JiangXin

**网页设计美学与动效工艺 Skill**

为 **DeepSeek Harness** 打造 · 兼容所有支持 [Agent Skills](https://agentskills.io) 标准的 AI 工具

让 AI 做出来的网页，一眼看上去是“有人认真设计过的”，而不是“AI 套的模板”。

![License](https://img.shields.io/badge/license-MIT-green)
![Deps](https://img.shields.io/badge/dependencies-0-brightgreen)
![Skill](https://img.shields.io/badge/Agent%20Skills-compatible-purple)

[它教会 AI 什么](#-它教会-ai-什么) · [安装](#-安装) · [怎么用](#-怎么用) · [自带的代码](#-自带的代码) · [English](README.en.md)

</div>

---

## ✨ 它教会 AI 什么

把顶级设计工作室的审美和资深前端的工艺，写成 AI 能照着执行的规则：

| 模块 | 内容 |
|---|---|
| 🧭 **设计流程** | 读题 → 写设计简报（概念 / 风格 / 色彩 / 字体 / 版式 / 动效性格 / 签名时刻 / 不做）→ 搭令牌 → 由内而外搭建 → 精修验收 |
| 🎯 **审美铁律** | 12 条：主体决定风格、一处惊艳其余安静、字体就是性格、一个强调色、留白是材料…… |
| 🚫 **AI 味黑名单** | 紫蓝渐变、三张一样的特性卡、全大写小标签、emoji 图标、每个区块都淡入上移……出现即返工 |
| 🎨 **视觉系统** | OKLCH 建色、10 套配色配方、真暗色、字体选择与可商用中文字体、**中文排印**（行高、禁则、标点挤压、着重号、竖排） |
| 📐 **版式构图** | 网格系统、首屏构图 12 式、按内容形状编排区块、响应式与移动端 |
| 👆 **交互** | 八种状态、按钮表单弹层、反馈与加载、磁吸 / 倾斜 / 聚光灯、无障碍 |
| 🎞️ **动效** | 时长表、缓动与**真实物理弹簧曲线**、编排与首屏序列、滚动动画、GSAP、性能、减弱动效 |
| 🌀 **神仙级转场** | 视图转场、共享元素变形、圆形扩散、幕布叠层、遮罩擦除、方块溶解、FLIP、液态、缩放穿越、**WebGL 水墨晕染**、滚动转场、各框架路由转场 |
| 🧊 **3D 审美** | 镜头、灯光、物理材质速查、色彩管理、后期、Three.js 配方（釉面球、粒子星系、波浪地形、产品展台、滚动镜头）、R3F |
| 💅 **24 种 UI 风格** | 极简瑞士、编辑杂志、新中式、侘寂、暗黑科技、玻璃、新野兽派、赛博朋克、全息镭射、国潮、游戏 HUD…… |
| ⚡ **30+ 炫酷特效** | 辉光、霓虹、故障、全息、液态玻璃、乱码解码、可变字重、墨迹拖尾、粒子星座、星空跃迁…… |
| ✅ **验收** | 精修清单、截图怎么看、常见问题速修表、交付话术 |

## 🚀 安装

### DeepSeek Harness（推荐）

DeepSeek Harness 会自动扫描 `~/.dsh/skills/` 和 `~/.agents/skills/`，**放进去就能用，不用重启**。

**方式一：git clone**

Windows（PowerShell）：
```powershell
git clone https://github.com/zhangzimocao/jiangxin.git "$HOME\.dsh\skills\jiangxin"
```
macOS / Linux：
```bash
git clone https://github.com/zhangzimocao/jiangxin.git ~/.dsh/skills/jiangxin
```

**方式二：安装脚本**（只复制运行需要的文件）
```powershell
.\install.ps1              # Windows，默认装到 ~/.dsh/skills/jiangxin
```
```bash
sh install.sh              # macOS / Linux
```

**方式三：手动**：把整个文件夹改名为 `jiangxin`，放到 `~/.dsh/skills/` 下。

### 其他 AI 工具

| 工具 | 目录 | 安装脚本参数 |
|---|---|---|
| DeepSeek Harness | `~/.dsh/skills/jiangxin` | `-Target dsh`（默认） |
| 通用目录 | `~/.agents/skills/jiangxin` | `-Target agents` |
| Claude Code | `~/.claude/skills/jiangxin` | `-Target claude` |
| Codex CLI | `~/.codex/skills/jiangxin` | `-Target codex` |
| 其他 | 该工具的 skills 目录 | `-Target <路径>` |

## 💬 怎么用

装好后直接提需求，匠心会自动启用；也可以输入 `/jiangxin` 召唤。

```
帮我做一个独立咖啡馆的官网首页，要有高级感
给我的 AI 写作工具做个落地页，暗色、炫酷一点，首屏要有 3D
这个页面太丑了，有 AI 味，帮我改精致
做一个茶叶品牌的新品页，新中式，图片之间用水墨晕染转场
作品集网站，作品之间的转场要神仙级
```

AI 会先给出设计简报（概念、风格、色彩、字体、版式、签名时刻、不做什么），确认方向后再写代码；写完会自检、截图，并告诉你验证了什么。

## 🧰 自带的代码

全部零依赖，普通 `<script>` 即可，双击打开的本地 HTML 也能跑：

| 文件 | 作用 |
|---|---|
| `assets/css/tokens.css` | 设计令牌：亮暗配色、流式字阶、间距、圆角、阴影、缓动与物理弹簧 |
| `assets/css/base.css` | 现代重置、中文排印默认值、焦点环、版式原语 |
| `assets/css/motion.css` | 滚动入场、拆字、滚动驱动、视图转场、减弱动效 |
| `assets/css/effects.css` | 25 个特效类 |
| `assets/js/kit.js` | 入场、拆字、磁吸、倾斜、聚光灯、乱码解码、数字滚动、视差、跑马灯 |
| `assets/js/transitions.js` | 视图转场、圆形扩散主题切换、共享元素、FLIP、幕布、方块溶解、多页转场 |
| `assets/js/shader-bg.js` | WebGL 着色器背景：mesh / flow / aurora / nebula |
| `assets/js/gl-transition.js` | WebGL 图片转场：水墨、位移、涟漪、故障、漩涡、缩放、像素 |
| `assets/templates/` | 起手页、Three.js 首屏模板 |
| `assets/showcase/index.html` | 活体样本册：所有东西的真实用法 |

自检工具（DeepSeek Harness 自带 Python 和 Node）：

```bash
python scripts/audit.py  页面.html            # 静态审查：AI 味、可访问性、性能隐患
node   scripts/shoot.mjs 页面.html --both     # 用本机 Chrome/Edge 截 4 个宽度 × 亮暗，并做运行时体检
python scripts/inline.py 页面.html -o 单文件.html   # 把本地 CSS/JS 内联成一个文件
```

## 🧩 项目结构

```
jiangxin/
├── SKILL.md              ← 主指令：流程、铁律、黑名单、动效速查、知识地图
├── references/           ← 按需加载的知识库（11 篇）
├── assets/               ← 可直接复制进项目的代码与模板
├── scripts/              ← audit.py · shoot.mjs · inline.py
├── tests/                ← 单元测试
└── install.ps1 / install.sh
```

## 🧪 测试

```bash
python -m unittest discover -s tests -v
```

## 📄 License

[MIT](LICENSE)
