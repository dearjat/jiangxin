/*! 匠心 JiangXin · transitions.js — 转场工具（零依赖 · 普通 <script>）
 *
 *   JX.vt(update, { type })          视图转场：fade | slide | slide-back | zoom | blur | lift（样式在 motion.css）
 *   JX.circle(update, { x, y })      圆形扩散：从点击处展开新画面（reverse: true 为收拢）
 *   JX.themeToggle(button)           主题切换（圆形扩散 + 记住选择）；[data-theme-toggle] 自动绑定
 *   JX.morph(fromEl, update)         共享元素变形：update 返回目标元素，两者之间平滑变形
 *   JX.flip(targets, mutate)         FLIP 布局动画：筛选、排序、增删时元素滑到新位置
 *   JX.curtain(update, { colors })   幕布：多层色板依次盖住 → 执行 update → 依次揭开
 *   JX.blocks(update, { pattern })   方块溶解：random | diagonal | radial
 *   JX.pages({ style })              多页站点跳转转场（浏览器不支持跨文档视图转场时的降级）
 *
 * 不支持 View Transitions 的浏览器、或用户开启“减弱动效”时：直接执行 update，不报错。
 */
(function (global) {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var JX = global.JX || (global.JX = {});
  var hasVT = typeof doc.startViewTransition === 'function';
  function noop() {}
  function reduced() { return global.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function $$(sel, scope) { return Array.prototype.slice.call((scope || doc).querySelectorAll(sel)); }
  function run(update) { return Promise.resolve().then(function () { return update && update(); }); }
  function shim(p) {
    var done = p.then(noop);
    done.catch(noop);
    return { ready: Promise.resolve(), finished: done, updateCallbackDone: done, skipTransition: noop };
  }
  function clearType(t, type) {
    t.finished.finally(function () {
      if (root.getAttribute('data-vt') === type) root.removeAttribute('data-vt');
    }).catch(noop);
  }

  /* ── 视图转场 ─────────────────────────────────────────────────────────── */
  function vt(update, opts) {
    opts = opts || {};
    var type = opts.type || 'fade';
    if (!hasVT || reduced()) return shim(run(update));
    root.setAttribute('data-vt', type);
    var t;
    try { t = doc.startViewTransition({ update: update, types: [type] }); }
    catch (e) { t = doc.startViewTransition(update); }   // 旧版只接受函数
    clearType(t, type);
    return t;
  }

  /* ── 圆形扩散 ─────────────────────────────────────────────────────────── */
  function circle(update, opts) {
    opts = opts || {};
    var w = global.innerWidth, h = global.innerHeight;
    var x = opts.x == null ? w / 2 : opts.x;
    var y = opts.y == null ? h / 2 : opts.y;
    if (!hasVT || reduced()) return shim(run(update));
    var rev = !!opts.reverse;
    var type = rev ? 'circle-out' : 'circle';
    var r = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
    root.setAttribute('data-vt', type);
    var t = doc.startViewTransition(update);
    t.ready.then(function () {
      var frames = ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)'];
      root.animate({ clipPath: rev ? frames.reverse() : frames }, {
        duration: opts.duration || 700,
        easing: opts.easing || 'cubic-bezier(0.65, 0, 0.35, 1)',
        fill: 'forwards',
        pseudoElement: rev ? '::view-transition-old(root)' : '::view-transition-new(root)'
      });
    }).catch(noop);
    clearType(t, type);
    return t;
  }

  /* ── 主题切换 ─────────────────────────────────────────────────────────── */
  function currentTheme() {
    var t = root.getAttribute('data-theme');
    if (t === 'dark' || t === 'light') return t;
    return global.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function setTheme(theme, key) {
    root.setAttribute('data-theme', theme);
    try { localStorage.setItem(key || 'jx-theme', theme); } catch (e) { /* 隐私模式 */ }
    doc.dispatchEvent(new CustomEvent('jx:theme', { detail: { theme: theme } }));
  }
  function themeToggle(btn, opts) {
    opts = opts || {};
    if (!btn || btn.jxTheme) return;
    btn.jxTheme = true;
    var key = opts.storageKey || 'jx-theme';
    function sync() { btn.setAttribute('aria-pressed', String(currentTheme() === 'dark')); }
    sync();
    btn.addEventListener('click', function (e) {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      var r = btn.getBoundingClientRect();
      var kb = !e.clientX && !e.clientY;   // 键盘触发时从按钮中心展开
      circle(function () { setTheme(next, key); sync(); }, {
        x: kb ? r.left + r.width / 2 : e.clientX,
        y: kb ? r.top + r.height / 2 : e.clientY,
        duration: opts.duration || 650
      });
    });
  }

  /* ── 共享元素变形 ─────────────────────────────────────────────────────── */
  function morph(fromEl, update, opts) {
    opts = opts || {};
    var name = opts.name || 'jx-morph';
    if (!hasVT || reduced()) return shim(run(update));
    fromEl.style.viewTransitionName = name;
    var toEl = null;
    var t = vt(function () {
      fromEl.style.viewTransitionName = '';
      return Promise.resolve(update()).then(function (el) {
        toEl = el || null;
        if (toEl) toEl.style.viewTransitionName = name;
      });
    }, { type: opts.type || 'morph' });
    t.finished.finally(function () { if (toEl) toEl.style.viewTransitionName = ''; }).catch(noop);
    return t;
  }

  /* ── FLIP 布局动画 ───────────────────────────────────────────────────── */
  function flip(targets, mutate, opts) {
    opts = opts || {};
    function list() { return typeof targets === 'string' ? $$(targets) : Array.prototype.slice.call(targets); }
    var first = new Map();
    list().forEach(function (el) {
      first.set(el, el.getBoundingClientRect());
      if (el.getAnimations) el.getAnimations().forEach(function (a) { a.cancel(); });
    });
    return Promise.resolve(mutate && mutate()).then(function () {
      if (reduced()) return;
      var dur = opts.duration || 560;
      var easing = opts.easing || 'cubic-bezier(0.22, 1, 0.36, 1)';
      var stagger = opts.stagger || 0;
      var anims = [];
      list().forEach(function (el, i) {
        var a = first.get(el);
        var b = el.getBoundingClientRect();
        if (!b.width && !b.height) return;   // 被隐藏了
        var delay = i * stagger;
        if (!a || (!a.width && !a.height)) {  // 新出现
          anims.push(el.animate(
            [{ opacity: 0, transform: 'scale(0.92)' }, { opacity: 1, transform: 'none' }],
            { duration: dur, easing: easing, delay: delay, fill: 'backwards' }).finished);
          return;
        }
        var dx = a.left - b.left, dy = a.top - b.top;
        var sx = opts.scale === false ? 1 : a.width / b.width;
        var sy = opts.scale === false ? 1 : a.height / b.height;
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
        anims.push(el.animate([
          { transformOrigin: '0 0', transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')' },
          { transformOrigin: '0 0', transform: 'none' }
        ], { duration: dur, easing: easing, delay: delay, fill: 'backwards' }).finished);
      });
      return Promise.all(anims).catch(noop);
    });
  }

  /* ── 覆盖层工具 ───────────────────────────────────────────────────────── */
  function overlay() {
    var layer = doc.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:auto;overflow:hidden';
    doc.body.appendChild(layer);
    return layer;
  }
  function curtainPanels(layer, opts) {
    var colors = opts.colors || ['var(--accent)', 'var(--fg)'];
    var dir = opts.direction || 'up';
    var axis = dir === 'left' || dir === 'right' ? 'X' : 'Y';
    var sign = dir === 'up' || dir === 'left' ? 1 : -1;
    var panels = colors.map(function (c) {
      var p = doc.createElement('div');
      p.style.cssText = 'position:absolute;inset:0;background:' + c + ';will-change:transform';
      layer.appendChild(p);
      return p;
    });
    var from = 'translate' + axis + '(' + 100 * sign + '%)';
    var to = 'translate' + axis + '(' + -100 * sign + '%)';
    var o = {
      duration: opts.duration || 620,
      stagger: opts.stagger == null ? 90 : opts.stagger,
      easing: opts.easing || 'cubic-bezier(0.65, 0, 0.35, 1)'
    };
    function go(list, frames) {
      return Promise.all(list.map(function (p, i) {
        return p.animate(frames, { duration: o.duration, delay: i * o.stagger, easing: o.easing, fill: 'both' }).finished;
      }));
    }
    return {
      cover: function () { return go(panels, [{ transform: from }, { transform: 'none' }]); },
      uncover: function () { return go(panels.slice().reverse(), [{ transform: 'none' }, { transform: to }]); },
      covered: function () { panels.forEach(function (p) { p.style.transform = 'none'; }); }
    };
  }

  /* ── 幕布 ─────────────────────────────────────────────────────────────── */
  function curtain(update, opts) {
    opts = opts || {};
    if (reduced()) return run(update);
    var layer = overlay();
    var c = curtainPanels(layer, opts);
    return c.cover()
      .then(function () { return update && update(); })
      .then(function () { return c.uncover(); })
      .then(function () { layer.remove(); }, function (err) { layer.remove(); throw err; });
  }

  /* ── 方块溶解 ─────────────────────────────────────────────────────────── */
  function blocks(update, opts) {
    opts = opts || {};
    if (reduced()) return run(update);
    var w = global.innerWidth, h = global.innerHeight;
    var size = Math.max(opts.size || 80, Math.sqrt((w * h) / 520));   // 方块总数封顶约 520
    var cols = Math.ceil(w / size), rows = Math.ceil(h / size);
    var layer = overlay();
    layer.style.display = 'grid';
    layer.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
    layer.style.gridTemplateRows = 'repeat(' + rows + ', 1fr)';
    var pattern = opts.pattern || 'random';
    var ox = opts.x == null ? cols / 2 : (opts.x / w) * cols;
    var oy = opts.y == null ? rows / 2 : (opts.y / h) * rows;
    var maxD = Math.hypot(Math.max(ox, cols - ox), Math.max(oy, rows - oy)) || 1;
    var spread = opts.spread || 460;
    var dur = opts.duration || 340;
    var cells = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var cell = doc.createElement('div');
        cell.style.cssText = 'background:' + (opts.color || 'var(--fg)') + ';transform:scale(0)';
        layer.appendChild(cell);
        var d;
        if (pattern === 'diagonal') d = (c + r) / (cols + rows - 2 || 1);
        else if (pattern === 'radial') d = Math.hypot(c + 0.5 - ox, r + 0.5 - oy) / maxD;
        else d = Math.random();
        cells.push({ el: cell, d: d });
      }
    }
    function go(frames, invert) {
      return Promise.all(cells.map(function (it) {
        var k = invert ? 1 - it.d : it.d;
        return it.el.animate(frames, { duration: dur, delay: k * spread, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'both' }).finished;
      }));
    }
    return go([{ transform: 'scale(0)' }, { transform: 'scale(1.06)' }], false)
      .then(function () { return update && update(); })
      .then(function () { return go([{ transform: 'scale(1.06)' }, { transform: 'scale(0)' }], pattern === 'random'); })
      .then(function () { layer.remove(); }, function (err) { layer.remove(); throw err; });
  }

  /* ── 多页站点跳转转场 ─────────────────────────────────────────────────── */
  /* 头部内联脚本里加：if(sessionStorage.getItem('jx-pt'))document.documentElement.classList.add('jx-pt')
     这样新页面第一帧就是被盖住的，不会闪。 */
  function pages(opts) {
    opts = opts || {};
    if (!opts.force && 'onpageswap' in global) return;   // 浏览器原生跨文档转场接管（motion.css @view-transition）
    if (reduced()) { root.classList.remove('jx-pt'); return; }
    var KEY = 'jx-pt';
    var entering = false;
    try { entering = !!sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch (e) { /* 忽略 */ }
    if (entering || root.classList.contains('jx-pt')) {
      var layerIn = overlay();
      var cin = curtainPanels(layerIn, opts);
      cin.covered();
      root.classList.remove('jx-pt');
      global.requestAnimationFrame(function () {
        cin.uncover().then(function () { layerIn.remove(); });
      });
    }
    doc.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest(opts.selector || 'a[href]') : null;
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if ((a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-no-transition')) return;
      var url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;   // 同页锚点
      e.preventDefault();
      try { sessionStorage.setItem(KEY, '1'); } catch (err) { /* 忽略 */ }
      var layer = overlay();
      curtainPanels(layer, opts).cover().then(function () { location.href = url.href; });
    });
    global.addEventListener('pageshow', function (e) {
      if (!e.persisted) return;   // 从往返缓存返回：把遮罩揭开
      $$('body > div[aria-hidden="true"][style*="2147483000"]').forEach(function (n) { n.remove(); });
    });
  }

  JX.vt = vt;
  JX.circle = circle;
  JX.themeToggle = themeToggle;
  JX.setTheme = setTheme;
  JX.theme = currentTheme;
  JX.morph = morph;
  JX.flip = flip;
  JX.curtain = curtain;
  JX.blocks = blocks;
  JX.pages = pages;
  JX.supportsViewTransitions = hasVT;

  function init() { $$('[data-theme-toggle]').forEach(function (b) { themeToggle(b); }); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
