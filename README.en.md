# JiangXin 匠心 — Web Design Aesthetics & Motion Craft

An Agent Skill that teaches an AI coding agent to design web pages like an award-winning studio and build them like a senior creative developer. Built for **DeepSeek Harness**; works with any tool that supports the open [Agent Skills](https://agentskills.io) format.

**What it covers**
- A five-step workflow: read the brief → write a design brief (concept, style, palette, type, layout, motion personality, signature moment, explicit no-gos) → build tokens → build inside-out → polish and verify.
- Twelve aesthetic rules and a blacklist of "AI-generated" tells.
- Visual system: OKLCH palettes, real dark mode, font choice, and first-class **Chinese typography**.
- Layout: grids, 12 hero compositions, content-shaped section patterns, responsive and mobile rules.
- Interaction: eight states, forms, dialogs, feedback, pointer effects, accessibility.
- Motion: durations, easing and physically-derived spring curves, choreography, scroll animation, GSAP, performance, reduced motion.
- Transitions: View Transitions, shared elements, circular reveal, curtains, wipes, dissolves, FLIP, gooey, zoom-through, WebGL ink-bleed, scroll transitions, framework routing.
- 3D: camera, light, physical materials, color management, post-processing, Three.js recipes, React Three Fiber.
- 24 UI style recipes and 30+ effect recipes.

**Bundled code** (zero dependencies): design tokens, base and motion CSS, 25 effect classes, an interaction kit, transition helpers, a WebGL shader background, WebGL image transitions, a starter page and a Three.js hero template.

**Tools**: `scripts/audit.py` (static audit), `scripts/shoot.mjs` (headless Chrome/Edge screenshots at four widths in light and dark, plus runtime checks), `scripts/inline.py` (bundle into a single HTML file).

## Install

```bash
# DeepSeek Harness (scans ~/.dsh/skills and ~/.agents/skills, reloads automatically)
git clone https://github.com/zhangzimocao/jiangxin.git ~/.dsh/skills/jiangxin
# or
sh install.sh            # macOS / Linux
.\install.ps1            # Windows
```

Then ask for any web page, or type `/jiangxin`.

## Test

```bash
python -m unittest discover -s tests -v
```

MIT License.
