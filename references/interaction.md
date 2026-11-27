# 交互：状态、反馈与手感

## 目录
1. 每个可交互元素的八种状态
2. 按钮
3. 链接
4. 表单
5. 菜单、弹层、对话框、抽屉
6. 提示与反馈
7. 列表、卡片、标签页、手风琴
8. 加载与等待
9. 拖拽与手势
10. 指针增强：磁吸、倾斜、聚光灯、光标
11. 键盘与无障碍
12. 时间感

---

## 1. 每个可交互元素的八种状态

| 状态 | 视觉变化 | 时长 |
|---|---|---|
| 常态 | 看得出能点：颜色、形状、指针 | — |
| 悬停 | 加深一档、底色微变或边框变色；**只写在 `@media (hover: hover)` 里** | 150–200ms |
| 按下 | `scale(.97)` 或再加深一档 | 80–120ms |
| 焦点 | `:focus-visible` 2px 实线环，偏移 2–3px；输入框用 3px 柔光环 | 即时 |
| 禁用 | 透明度 .45、`cursor: not-allowed`、没有悬停效果；最好说明为什么禁用 | — |
| 加载 | 保持宽度不跳、出现转圈、`aria-busy="true"`、防重复点击 | — |
| 选中 | 强调色浅底 + 强调色字 + 勾选图标（不能只靠颜色） | 150ms |
| 错误 | 危险色边框 + 下方一句原因和修法 | 150ms |

## 2. 按钮

- **尺寸**：高度 32 / 40 / 48，左右内边距 12 / 16 / 20–24。手机主按钮 ≥ 44px 高。
- **层级**：主按钮（实心强调色，每个视图一个）→ 次按钮（描边或浅底）→ 文字按钮 → 危险按钮（只在危险操作时出现）。
- **文案**：动词 + 宾语，“保存修改”“导出 PDF”“删除 3 个文件”。
- **图标按钮**：必须有 `aria-label`，点击区域 ≥ 40px，最好配提示。
- **完整写法**：
```css
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: .5em;
  min-height: 44px; padding: 0 1.25em; border-radius: var(--radius-s);
  font-weight: 600; white-space: nowrap;
  transition: background-color var(--dur-2) var(--ease-out), transform var(--dur-1) var(--ease-out);
}
.btn-primary { background: var(--accent); color: var(--on-accent); box-shadow: var(--shadow-inset); }
@media (hover: hover) { .btn-primary:hover { background: var(--accent-hover); } }
.btn:active:not(:disabled) { transform: scale(.97); }
.btn:disabled { opacity: .45; cursor: not-allowed; }
.btn[aria-busy="true"] { color: transparent; pointer-events: none; position: relative; }
.btn[aria-busy="true"]::after {
  content: ""; position: absolute; inset: 0; margin: auto; width: 18px; height: 18px;
  border-radius: 50%; border: 2px solid var(--on-accent); border-right-color: transparent;
  animation: jx-spin .7s linear infinite;
}
```
加载时先锁宽度：`btn.style.width = btn.offsetWidth + 'px'`，再设 `aria-busy`。

## 3. 链接

- 正文链接要有下划线（`text-underline-offset: .22em; text-decoration-thickness: .07em`），悬停时下划线变实。
- 导航链接可以无下划线，但当前页要有明确标识（字重、颜色、指示条），并加 `aria-current="page"`。
- 外链加一个小图标或说明；新窗口打开要告诉用户。
- 动效版下划线：`.fx-underline`（从左画出、向右收回）。

## 4. 表单

- **标签在输入框上方**，不要用 placeholder 当标签（一输入就消失）。
- 输入框高度 40–48px，字号 16px（手机），内边距 12–16px。
- 焦点：边框变强调色 + 3px 柔光环 `box-shadow: 0 0 0 3px var(--accent-soft)`。
- **校验时机**：离开输入框时校验一次，提交时全部校验；不要每敲一个字就报错。
- **错误信息**：放在输入框下方，说原因和修法——“邮箱里少了 @，例如 name@studio.cn”，并设 `aria-invalid="true"` 与 `aria-describedby`。
- 用对类型：`type="email" inputmode="numeric" autocomplete="email"`，手机会弹出对的键盘、浏览器能自动填。
- 提交按钮不要在表单未完成时就禁用——让用户点，然后告诉他缺什么。
- 必填用“必填”二字或星号加说明；选填少的时候标“选填”更清楚。
- 长表单分组、分步；步骤条只在真的有步骤时出现。

## 5. 菜单、弹层、对话框、抽屉

**对话框用原生 `<dialog>`**：`showModal()` 自带焦点困住、Esc 关闭、背景遮罩。进出动画：
```css
dialog {
  opacity: 0; transform: translateY(8px) scale(.98);
  transition: opacity var(--dur-3) var(--ease-out), transform var(--dur-3) var(--ease-out),
              overlay var(--dur-3) allow-discrete, display var(--dur-3) allow-discrete;
}
dialog[open] { opacity: 1; transform: none; }
@starting-style { dialog[open] { opacity: 0; transform: translateY(8px) scale(.98); } }
dialog::backdrop { background: var(--scrim); opacity: 0;
  transition: opacity var(--dur-3), overlay var(--dur-3) allow-discrete, display var(--dur-3) allow-discrete; }
dialog[open]::backdrop { opacity: 1; }
@starting-style { dialog[open]::backdrop { opacity: 0; } }
```
- **下拉 / 弹出层**：原生 `popover` 属性 + `popovertarget`；从触发点长出来（`transform-origin` 对准触发按钮），150–200ms，`scale(.96)` → 1。
- **抽屉**：从边缘滑入 300ms；手机上用底部抽屉，带拖拽把手，下滑关闭。
- **滚动锁**：打开时 `html { overflow: hidden }`，配合 `scrollbar-gutter: stable` 防止页面横跳。
- **关闭后焦点回到触发按钮**。点遮罩关闭、Esc 关闭、关闭按钮，三者都要有。
- 弹层里不要再套弹层。

## 6. 提示与反馈

- **轻提示（Toast）**：桌面右下、手机底部居中；最多叠 3 条；4–6 秒自动消失（错误不自动消失）；悬停暂停；可滑走；`role="status"` 或 `aria-live="polite"`。
- **可撤销胜过确认**：删除、归档这类可恢复操作，直接执行 + 提示里给“撤销”；只有不可恢复的操作才弹确认框。
- **确认框**：按钮写清后果——“删除 3 个文件”，而不是“确定”；危险按钮用危险色，默认焦点放在“取消”上。
- **工具提示**：悬停 400ms 后出现，离开立即消失；键盘聚焦也要出现；只放补充信息，触屏上不依赖它。
- **成功反馈**要轻：按钮短暂变“已保存”、一个勾的描边动画，不要满屏撒花（除非真的值得庆祝，比如完成付款）。

## 7. 列表、卡片、标签页、手风琴

- **整卡可点**：卡片里放一个真链接，用伪元素撑满卡片；卡片内的其他按钮 `position: relative; z-index: 1` 浮在上面。
  ```css
  .card { position: relative; }
  .card a.stretched::after { content: ""; position: absolute; inset: 0; }
  ```
- **卡片悬停**要克制：边框变色、底色微变或图片轻微放大（1.03，在 `overflow: hidden` 里）；不要每张都上浮加大阴影。
- **标签页**：指示条滑到当前标签（`JX.flip` 或计算位置后 transform）；方向键切换；`role="tablist" / "tab" / "tabpanel"`。
- **手风琴**：用 `<details><summary>`。高度动画：
  ```css
  :root { interpolate-size: allow-keywords; }      /* Chrome 129+：允许 height: auto 过渡 */
  details::details-content { height: 0; overflow: clip; transition: height var(--dur-3) var(--ease-out), content-visibility var(--dur-3) allow-discrete; }
  details[open]::details-content { height: auto; }
  ```
  兼容写法：内容外包一层 `display: grid; grid-template-rows: 0fr → 1fr` 过渡，内层 `overflow: hidden`。

## 8. 加载与等待

- 300ms 内能完成的不显示加载（避免闪一下）；超过 300ms 显示转圈；超过 1 秒用骨架屏或进度；超过 10 秒给进度和预计时间，并允许离开。
- **骨架屏**形状要和真实内容一致（`.fx-skeleton`），微光要淡。
- **乐观更新**：点赞、收藏、开关——先改界面，失败再回滚并提示。
- **流式内容**（AI 输出、长列表）：分块淡入，不要整页闪烁重绘。
- **空态**：说明这是什么、怎么产生第一条，并给一个主按钮。
- **错误态**：原因 + 重试；局部失败只影响局部（一张图挂了不拖垮整个列表）。

## 9. 拖拽与手势

- 拿起：`scale(1.02)` + 更大的阴影 + 轻微倾斜（1–2°）；原位置留一个虚线占位。
- 放下：其他元素用 FLIP 滑到新位置（`JX.flip`）。
- 必须有键盘替代方案（上下移动按钮或方向键）。
- 滑动手势设阈值（移动 > 30% 宽度或速度足够才触发），否则弹回原位（弹簧）。
- 横向滑动区域加 `overscroll-behavior-x: contain`，防止整页跟着甩；`touch-action` 写清允许的方向。

## 10. 指针增强：磁吸、倾斜、聚光灯、光标

kit.js 已实现，用 data 属性声明：
```html
<a class="btn btn-primary" data-magnetic="0.3">开始</a>                 <!-- 磁吸 -->
<div class="card fx-tilt fx-holo" data-tilt="10">…</div>                 <!-- 3D 倾斜 + 全息 -->
<div data-spotlight="group">                                             <!-- 一组卡片共用一束光 -->
  <article class="card fx-spotlight" data-spotlight-item>…</article>
</div>
<script>JX.cursor()</script>                                             <!-- 跟随光标（可选） -->
```
分寸：
- 只在 `(hover: hover) and (pointer: fine)` 的设备上启用（kit.js 已判断）；触屏上不出现。
- 磁吸强度 0.2–0.4；倾斜 ≤ 12°；阻尼 λ 10–14。太大就像坏了。
- **不要隐藏原生光标**；自定义光标只是补充，悬停到可点元素时变大或显示“查看”。
- 一页最多两种指针增强。

## 11. 键盘与无障碍

- 用语义元素：`<button>` 是按钮，`<a href>` 是跳转，`<nav> <main> <header> <footer>` 划分区域。
- 页首放“跳到正文”链接（`.skip-link`）。
- Tab 顺序 = 视觉顺序；所有可点元素都能聚焦；焦点环永远可见。
- 自定义控件补全 ARIA：开关 `role="switch" aria-checked`，标签页 `role="tab" aria-selected`，展开 `aria-expanded`。
- 图片 `alt`：信息图写内容，装饰图 `alt=""`；图标按钮 `aria-label`。
- 不只靠颜色传达信息（错误、选中、状态都配图标或文字）。
- 尊重系统偏好：`prefers-reduced-motion`、`prefers-color-scheme`、`prefers-contrast: more`（加粗边框、提高对比）、`forced-colors: active`（Windows 高对比模式下边框要可见，别只用背景色区分）。
- 标题层级不跳级（h1 → h2 → h3）；每页一个 h1。
- 动态内容用 `aria-live` 播报；加载中用 `aria-busy`。

## 12. 时间感

| 时长 | 用户感觉 | 要做 |
|---|---|---|
| < 16ms（一帧） | 直接操控 | 拖拽、跟手效果必须当帧响应 |
| < 100ms | 即时 | 按下、切换给出视觉变化 |
| 100ms–1s | 有点等 | 状态变化 + 必要时转圈 |
| 1–10s | 在等 | 骨架屏或进度条，说明在做什么 |
| > 10s | 想走 | 进度 + 预计时间 + 允许后台继续 |
