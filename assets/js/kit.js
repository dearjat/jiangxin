/*! 匠心 JiangXin · kit.js — 交互与动效小工具（零依赖 · 普通 <script> 即可，file:// 双击也能跑）
 *
 * 用 data-* 声明，自动初始化；动态插入的内容调用 JX.init(容器)。
 *   data-reveal[="rise|fade|scale|blur|left|right|clip"]  进入视口时入场（样式在 motion.css）
 *   data-stagger="80"           父元素：子元素 [data-reveal] 依次错开 80ms
 *   data-split="chars|words|lines"  拆字入场（中文按字/按词，标点不落行首）
 *   data-magnetic="0.35"        磁吸：元素被指针吸过去
 *   data-tilt="10"              3D 倾斜（最大角度），输出 --px --py --hover 供 .fx-holo 使用
 *   data-spotlight[="group"]    聚光灯坐标 --mx --my（group：容器内 [data-spotlight-item] 一起亮）
 *   data-scramble[="hover"]     乱码解码（中文用千字文字符做乱码）
 *   data-count="12800"          数字滚动；可加 data-prefix / data-suffix / data-decimals / data-duration
 *   data-parallax="0.15"        视差（正数慢于滚动，负数快于滚动）
 *   data-marquee="60"           跑马灯：按 60px/s 匀速（结构见 effects.css .fx-marquee）
 *   data-header="auto-hide"     头部：滚动后加 .is-scrolled；向下藏、向上出
 *   data-scroll-progress        阅读进度条的 JS 降级（CSS 支持滚动时间线时不介入）
 *   JX.cursor({ label: true })  跟随光标（仅精确指针设备；原生光标保留）
 *
 * 所有效果都尊重 prefers-reduced-motion；触屏设备不启用依赖悬停的效果。
 */
(function (global) {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  root.classList.add('js');

  var mqReduce = global.matchMedia('(prefers-reduced-motion: reduce)');
  var mqFine = global.matchMedia('(hover: hover) and (pointer: fine)');
  function reduced() { return mqReduce.matches; }
  function fine() { return mqFine.matches; }

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  /** 与帧率无关的阻尼趋近：lambda 越大越跟手（8 柔和 · 12 标准 · 20 紧跟） */
  function damp(a, b, lambda, dt) { return lerp(a, b, 1 - Math.exp(-lambda * dt)); }
  function num(v, fallback) { var n = parseFloat(v); return isNaN(n) ? fallback : n; }
  function $$(sel, scope) { return Array.prototype.slice.call((scope || doc).querySelectorAll(sel)); }
  function once(el, key) { var k = 'jx' + key; if (el[k]) return false; el[k] = true; return true; }
  /** 只给读屏软件看的原文（不依赖 base.css 的 .sr-only） */
  function srOnly(text) {
    var s = doc.createElement('span');
    s.className = 'sr-only';
    s.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0';
    s.textContent = text;
    return s;
  }

  /* ── 共享的 rAF 时钟：所有动画一个循环，空闲时自动停 ───────────────────── */
  var ticks = [];
  var rafId = 0;
  var last = 0;
  function loop(t) {
    var dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
    last = t;
    for (var i = ticks.length - 1; i >= 0; i--) {
      if (ticks[i](dt, t) === false) ticks.splice(i, 1);
    }
    if (ticks.length) rafId = global.requestAnimationFrame(loop);
    else { rafId = 0; last = 0; }
  }
  /** 注册每帧回调；回调返回 false 即移除。返回取消函数。 */
  function onFrame(fn) {
    ticks.push(fn);
    if (!rafId) rafId = global.requestAnimationFrame(loop);
    return function () { var i = ticks.indexOf(fn); if (i > -1) ticks.splice(i, 1); };
  }

  /* ── 进入视口 ─────────────────────────────────────────────────────────── */
  function inView(el, cb, opts) {
    opts = opts || {};
    if (!('IntersectionObserver' in global)) { cb(el); return function () {}; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          cb(e.target);
          if (opts.once !== false) io.unobserve(e.target);
        } else if (opts.onLeave) {
          opts.onLeave(e.target);
        }
      });
    }, { rootMargin: opts.rootMargin || '0px 0px -12% 0px', threshold: opts.threshold || 0 });
    io.observe(el);
    return function () { io.disconnect(); };
  }

  /* ── 1. 入场 ──────────────────────────────────────────────────────────── */
  function reveal(scope) {
    $$('[data-stagger]', scope).forEach(function (parent) {
      var step = num(parent.getAttribute('data-stagger'), 70);
      var base = num(parent.getAttribute('data-stagger-delay'), 0);
      $$('[data-reveal]', parent).forEach(function (child, i) {
        if (!child.style.getPropertyValue('--reveal-delay')) {
          child.style.setProperty('--reveal-delay', Math.min(base + i * step, base + 600) + 'ms');
        }
      });
    });
    $$('[data-reveal]', scope).forEach(function (el) {
      if (!once(el, 'Reveal')) return;
      var d = el.getAttribute('data-delay');
      if (d) el.style.setProperty('--reveal-delay', num(d, 0) + 'ms');
      if (reduced()) { el.classList.add('is-in'); return; }
      inView(el, function () { el.classList.add('is-in'); });
    });
  }

  /* ── 2. 拆字 ──────────────────────────────────────────────────────────── */
  var CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;
  // 不能出现在行首的标点（并到前一个字上）/ 不能出现在行尾的标点（并到后一个字上）
  var NO_START = /^[，。、；：？！）」』》〉】〕”’…—～·,.;:?!)\]}%]+$/;
  var NO_END = /^[（「『《〈【〔“‘([{]+$/;

  function graphemes(text) {
    if (global.Intl && Intl.Segmenter) {
      var seg = new Intl.Segmenter(root.lang || 'zh', { granularity: 'grapheme' });
      return Array.from(seg.segment(text), function (s) { return s.segment; });
    }
    return Array.from(text);
  }
  function words(text) {
    if (global.Intl && Intl.Segmenter) {
      var seg = new Intl.Segmenter(root.lang || 'zh', { granularity: 'word' });
      return Array.from(seg.segment(text), function (s) { return s.segment; });
    }
    return text.split(/(\s+)/);
  }
  /** 把字符流切成「单元」：中文一字一元，拉丁一词一组；标点粘到相邻单元上 */
  function units(text, mode) {
    var raw = mode === 'words' ? words(text) : graphemes(text);
    var out = [];
    raw.forEach(function (t) {
      if (!t) return;
      if (/^\s+$/.test(t)) { out.push({ space: t }); return; }
      var prev = out[out.length - 1];
      if (prev && !prev.space && NO_START.test(t)) { prev.text += t; return; }
      if (prev && !prev.space && NO_END.test(prev.text) && prev.text.length < 3) { prev.text += t; return; }
      out.push({ text: t });
    });
    return out;
  }

  function splitNode(node, mode, counter) {
    if (node.nodeType === 3) {
      var frag = doc.createDocumentFragment();
      var list = units(node.nodeValue, mode);
      var word = null;
      list.forEach(function (u) {
        if (u.space) { word = null; frag.appendChild(doc.createTextNode(u.space)); return; }
        var span = doc.createElement('span');
        span.className = 'jx-u';
        span.textContent = u.text;
        span.style.setProperty('--i', counter.i++);
        // 字符模式下把连续的拉丁字母包进不换行的词组里，避免单词被拆到两行
        if (mode === 'chars' && !CJK.test(u.text)) {
          if (!word) { word = doc.createElement('span'); word.className = 'jx-w'; frag.appendChild(word); }
          word.appendChild(span);
        } else {
          word = null;
          frag.appendChild(span);
        }
      });
      node.parentNode.replaceChild(frag, node);
    } else if (node.nodeType === 1 && !/^(SCRIPT|STYLE|SVG|IMG|BR)$/i.test(node.nodeName)) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) { splitNode(n, mode, counter); });
    }
  }

  function buildLines(el, text) {
    el.textContent = '';
    var holder = doc.createElement('span');
    holder.setAttribute('aria-hidden', 'true');
    var parts = units(text, CJK.test(text) ? 'chars' : 'words');
    parts.forEach(function (u) {
      if (u.space) { holder.appendChild(doc.createTextNode(u.space)); return; }
      var s = doc.createElement('span');
      s.textContent = u.text;
      s.style.display = 'inline-block';
      holder.appendChild(s);
    });
    el.appendChild(holder);
    // 按 offsetTop 分行
    var lines = [];
    var top = null;
    Array.prototype.slice.call(holder.childNodes).forEach(function (n) {
      if (n.nodeType === 1) {
        var t = n.offsetTop;
        if (top === null || Math.abs(t - top) > 2) { lines.push([]); top = t; }
      }
      if (!lines.length) lines.push([]);
      lines[lines.length - 1].push(n.nodeType === 1 ? n.textContent : n.nodeValue);
    });
    holder.textContent = '';
    lines.forEach(function (parts2, i) {
      var line = doc.createElement('span');
      line.className = 'jx-line';
      var inner = doc.createElement('span');
      inner.className = 'jx-u';
      inner.style.setProperty('--i', i);
      inner.textContent = parts2.join('').replace(/^\s+|\s+$/g, '');
      line.appendChild(inner);
      holder.appendChild(line);
    });
  }

  function split(el, mode) {
    if (!once(el, 'Split')) return;
    mode = mode || el.getAttribute('data-split') || 'chars';
    var text = el.textContent.replace(/\s+/g, ' ').trim();
    var sr = srOnly(text);   // 读屏只读一遍原文

    if (mode === 'lines') {
      el.jxText = text;
      buildLines(el, text);
      el.insertBefore(sr, el.firstChild);
      var w = el.clientWidth;
      if ('ResizeObserver' in global) {
        var timer = 0;
        new ResizeObserver(function () {
          if (Math.abs(el.clientWidth - w) < 2) return;
          w = el.clientWidth;
          clearTimeout(timer);
          timer = setTimeout(function () {
            var wasIn = el.classList.contains('is-in');
            buildLines(el, el.jxText);
            el.insertBefore(sr, el.firstChild);
            if (wasIn) el.classList.add('is-in');
          }, 150);
        }).observe(el);
      }
    } else {
      var wrap = doc.createElement('span');
      wrap.setAttribute('aria-hidden', 'true');
      while (el.firstChild) wrap.appendChild(el.firstChild);
      splitNode(wrap, mode, { i: 0 });
      el.appendChild(sr);
      el.appendChild(wrap);
    }
    if (el.hasAttribute('data-reveal')) return; // 交给 reveal 统一触发
    if (reduced()) { el.classList.add('is-in'); return; }
    inView(el, function () { el.classList.add('is-in'); });
  }

  /* ── 3. 磁吸 ──────────────────────────────────────────────────────────── */
  function magnetic(el) {
    if (!once(el, 'Magnetic') || !fine() || reduced()) return;
    var strength = num(el.getAttribute('data-magnetic'), 0.35);
    var inner = el.querySelector('[data-magnetic-inner]');
    var x = 0, y = 0, tx = 0, ty = 0, running = false;
    function tick(dt) {
      x = damp(x, tx, 12, dt);
      y = damp(y, ty, 12, dt);
      el.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
      if (inner) inner.style.transform = 'translate3d(' + (x * 0.4).toFixed(2) + 'px,' + (y * 0.4).toFixed(2) + 'px,0)';
      if (tx === 0 && ty === 0 && Math.abs(x) < 0.05 && Math.abs(y) < 0.05) {
        el.style.transform = '';
        if (inner) inner.style.transform = '';
        running = false;
        return false;
      }
    }
    function start() { if (!running) { running = true; onFrame(tick); } }
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      var cx = r.left - x + r.width / 2;   // 扣掉当前位移，量到的是“原位”中心
      var cy = r.top - y + r.height / 2;
      tx = (e.clientX - cx) * strength;
      ty = (e.clientY - cy) * strength;
      start();
    });
    el.addEventListener('pointerleave', function () { tx = 0; ty = 0; start(); });
  }

  /* ── 4. 3D 倾斜 ───────────────────────────────────────────────────────── */
  function tilt(el) {
    if (!once(el, 'Tilt') || !fine() || reduced()) return;
    var max = num(el.getAttribute('data-tilt'), 8);
    var persp = num(el.getAttribute('data-perspective'), 900);
    var s = { rx: 0, ry: 0, px: 0.5, py: 0.5, h: 0 };
    var t = { rx: 0, ry: 0, px: 0.5, py: 0.5, h: 0 };
    var rect = null, running = false;
    function tick(dt) {
      var k;
      for (k in s) s[k] = damp(s[k], t[k], 10, dt);
      el.style.transform = 'perspective(' + persp + 'px) rotateX(' + s.rx.toFixed(3) + 'deg) rotateY(' + s.ry.toFixed(3) + 'deg)';
      el.style.setProperty('--px', s.px.toFixed(4));
      el.style.setProperty('--py', s.py.toFixed(4));
      el.style.setProperty('--hover', s.h.toFixed(3));
      var settled = true;
      for (k in s) if (Math.abs(s[k] - t[k]) > 0.001) settled = false;
      if (settled && t.h === 0) { el.style.transform = ''; running = false; return false; }
    }
    function start() { if (!running) { running = true; onFrame(tick); } }
    el.addEventListener('pointerenter', function () { rect = el.getBoundingClientRect(); });
    el.addEventListener('pointermove', function (e) {
      if (!rect) rect = el.getBoundingClientRect();
      var px = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      var py = clamp((e.clientY - rect.top) / rect.height, 0, 1);
      t.ry = (px - 0.5) * 2 * max;
      t.rx = -(py - 0.5) * 2 * max;
      t.px = px; t.py = py; t.h = 1;
      start();
    });
    el.addEventListener('pointerleave', function () {
      rect = null;
      t.rx = 0; t.ry = 0; t.px = 0.5; t.py = 0.5; t.h = 0;
      start();
    });
  }

  /* ── 5. 聚光灯坐标 ────────────────────────────────────────────────────── */
  function spotlight(el) {
    if (!once(el, 'Spot') || !fine()) return;
    var group = el.getAttribute('data-spotlight') === 'group';
    var items = group ? $$('[data-spotlight-item]', el) : [el];
    var ex = 0, ey = 0, raf = 0;
    function update() {
      raf = 0;
      items.forEach(function (it) {
        var r = it.getBoundingClientRect();
        it.style.setProperty('--mx', (ex - r.left).toFixed(1) + 'px');
        it.style.setProperty('--my', (ey - r.top).toFixed(1) + 'px');
      });
    }
    el.addEventListener('pointermove', function (e) {
      ex = e.clientX; ey = e.clientY;
      if (!raf) raf = global.requestAnimationFrame(update);
    });
    el.addEventListener('pointerenter', function () { el.classList.add('is-lit'); });
    el.addEventListener('pointerleave', function () { el.classList.remove('is-lit'); });
    if (group) {
      items.forEach(function (it) {
        it.addEventListener('pointerenter', function () { it.classList.add('is-lit'); });
        it.addEventListener('pointerleave', function () { it.classList.remove('is-lit'); });
      });
    }
  }

  /* ── 6. 乱码解码 ──────────────────────────────────────────────────────── */
  var GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=/<>';
  var GLYPHS_ZH = '天地玄黄宇宙洪荒日月盈昃辰宿列张寒来暑往秋收冬藏云腾致雨露结为霜金生丽水玉出昆冈剑号巨阙珠称夜光';
  function scramble(el, opts) {
    opts = opts || {};
    var final = el.jxFinal || el.textContent;
    el.jxFinal = final;
    if (reduced()) { el.textContent = final; return Promise.resolve(); }
    if (el.jxScrambling) return el.jxScrambling;
    var chars = Array.from(final);
    var pool = Array.from(CJK.test(final) ? GLYPHS_ZH : GLYPHS);
    var dur = opts.duration || num(el.getAttribute('data-duration'), 900);
    var n = chars.length;
    var at = chars.map(function (c, i) { return (0.12 + 0.72 * (i / Math.max(1, n - 1)) + Math.random() * 0.16) * dur; });
    var shown = chars.map(function () { return pool[(Math.random() * pool.length) | 0]; });
    var sr = srOnly(final);
    var vis = doc.createElement('span');
    vis.setAttribute('aria-hidden', 'true');
    el.textContent = '';
    el.appendChild(sr);
    el.appendChild(vis);
    var start = 0, lastSwap = 0;
    el.jxScrambling = new Promise(function (resolve) {
      onFrame(function (dt, now) {
        if (!start) start = now;
        var t = now - start;
        var swap = now - lastSwap > 55;
        if (swap) lastSwap = now;
        var html = '';
        var done = true;
        for (var i = 0; i < n; i++) {
          var c = chars[i];
          if (t >= at[i] || /\s/.test(c)) { html += c; continue; }
          done = false;
          if (swap) shown[i] = pool[(Math.random() * pool.length) | 0];
          html += shown[i];
        }
        vis.textContent = html;
        if (done) {
          el.textContent = final;
          el.jxScrambling = null;
          resolve();
          return false;
        }
      });
    });
    return el.jxScrambling;
  }
  function bindScramble(el) {
    if (!once(el, 'Scramble')) return;
    var mode = el.getAttribute('data-scramble');
    if (mode === 'hover') {
      if (!fine()) return;
      el.addEventListener('pointerenter', function () { scramble(el); });
      el.addEventListener('focus', function () { scramble(el); });
    } else {
      inView(el, function () { scramble(el); });
    }
  }

  /* ── 7. 数字滚动 ──────────────────────────────────────────────────────── */
  function count(el) {
    if (!once(el, 'Count')) return;
    var raw = (el.getAttribute('data-count') || el.textContent).replace(/[^\d.\-]/g, '');
    var to = parseFloat(raw);
    if (isNaN(to)) return;
    var decimals = el.hasAttribute('data-decimals') ? num(el.getAttribute('data-decimals'), 0) : ((raw.split('.')[1] || '').length);
    var from = num(el.getAttribute('data-from'), 0);
    var dur = num(el.getAttribute('data-duration'), 1600);
    var prefix = el.getAttribute('data-prefix') || '';
    var suffix = el.getAttribute('data-suffix') || '';
    var fmt = new Intl.NumberFormat(root.lang || undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    function text(v) { return prefix + fmt.format(v) + suffix; }
    el.style.fontVariantNumeric = 'tabular-nums';
    el.textContent = text(to);
    if (reduced()) return;
    // 锁住最终宽度，滚动时不抖
    if (getComputedStyle(el).display === 'inline') el.style.display = 'inline-block';
    el.style.minWidth = el.getBoundingClientRect().width + 'px';
    el.textContent = text(from);
    inView(el, function () {
      var t0 = 0;
      onFrame(function (dt, now) {
        if (!t0) t0 = now;
        var p = clamp((now - t0) / dur, 0, 1);
        var e = 1 - Math.pow(1 - p, 4);
        el.textContent = text(from + (to - from) * e);
        if (p >= 1) { el.textContent = text(to); return false; }
      });
    });
  }

  /* ── 8. 视差 ──────────────────────────────────────────────────────────── */
  var parallaxItems = [];
  var parallaxBound = false;
  function docTop(el) { var t = 0; while (el) { t += el.offsetTop; el = el.offsetParent; } return t; }
  function measureParallax() {
    parallaxItems.forEach(function (p) { p.top = docTop(p.el); p.h = p.el.offsetHeight; });
  }
  function updateParallax() {
    var sy = global.scrollY, vh = global.innerHeight;
    parallaxItems.forEach(function (p) {
      if (p.top + p.h < sy - vh || p.top > sy + vh * 2) return;
      var y = (p.top + p.h / 2 - (sy + vh / 2)) * -p.speed;
      p.el.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0)';
    });
  }
  function parallax(el) {
    if (!once(el, 'Parallax') || reduced()) return;
    parallaxItems.push({ el: el, speed: num(el.getAttribute('data-parallax'), 0.15), top: 0, h: 0 });
    measureParallax();
    updateParallax();
    if (parallaxBound) return;
    parallaxBound = true;
    var raf = 0;
    global.addEventListener('scroll', function () {
      if (!raf) raf = global.requestAnimationFrame(function () { raf = 0; updateParallax(); });
    }, { passive: true });
    global.addEventListener('resize', function () { measureParallax(); updateParallax(); });
    global.addEventListener('load', function () { measureParallax(); updateParallax(); });
  }

  /* ── 9. 跑马灯 ────────────────────────────────────────────────────────── */
  function marquee(el) {
    if (!once(el, 'Marquee')) return;
    var track = el.querySelector('.fx-marquee__track');
    if (!track) {
      track = doc.createElement('div');
      track.className = 'fx-marquee__track';
      while (el.firstChild) track.appendChild(el.firstChild);
      el.appendChild(track);
    }
    el.classList.add('fx-marquee');
    if (reduced()) return;
    var clone = track.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    $$('a, button, input, [tabindex]', clone).forEach(function (n) { n.setAttribute('tabindex', '-1'); });
    el.appendChild(clone);
    var pxps = num(el.getAttribute('data-marquee'), 60);
    function setDur() { el.style.setProperty('--marquee-dur', (track.scrollWidth / pxps).toFixed(2) + 's'); }
    setDur();
    if ('ResizeObserver' in global) new ResizeObserver(setDur).observe(track);
  }

  /* ── 10. 头部：滚动态 + 向下隐藏 ────────────────────────────────────────── */
  function header(el) {
    if (!once(el, 'Header')) return;
    var autoHide = el.getAttribute('data-header') === 'auto-hide';
    var lastY = global.scrollY, raf = 0;
    function update() {
      raf = 0;
      var y = global.scrollY;
      el.classList.toggle('is-scrolled', y > 8);
      if (autoHide) {
        if (y > lastY + 4 && y > 120 && !el.contains(doc.activeElement)) el.classList.add('is-hidden');
        else if (y < lastY - 4 || y < 120) el.classList.remove('is-hidden');
      }
      lastY = y;
    }
    update();
    global.addEventListener('scroll', function () { if (!raf) raf = global.requestAnimationFrame(update); }, { passive: true });
  }

  /* ── 11. 阅读进度（CSS 不支持滚动时间线时的降级） ─────────────────────── */
  function progress(el) {
    if (!once(el, 'Progress')) return;
    if (global.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()')) return;
    var raf = 0;
    function update() {
      raf = 0;
      var max = root.scrollHeight - global.innerHeight;
      el.style.setProperty('--progress', max > 0 ? (global.scrollY / max).toFixed(4) : 0);
    }
    update();
    global.addEventListener('scroll', function () { if (!raf) raf = global.requestAnimationFrame(update); }, { passive: true });
    global.addEventListener('resize', update);
  }

  /* ── 12. 跟随光标 ─────────────────────────────────────────────────────── */
  function cursor(opts) {
    opts = opts || {};
    if (!fine() || reduced() || doc.querySelector('.jx-cursor')) return null;
    var ring = doc.createElement('div');
    ring.className = 'jx-cursor';
    ring.setAttribute('aria-hidden', 'true');
    var label = doc.createElement('span');
    label.className = 'jx-cursor__label';
    ring.appendChild(label);
    doc.body.appendChild(ring);
    var x = -100, y = -100, tx = -100, ty = -100, running = false;
    var interactive = opts.selector || 'a, button, [role="button"], input, select, textarea, label, [data-cursor]';
    function tick(dt) {
      x = damp(x, tx, opts.lambda || 18, dt);
      y = damp(y, ty, opts.lambda || 18, dt);
      ring.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      if (Math.abs(x - tx) < 0.1 && Math.abs(y - ty) < 0.1) { running = false; return false; }
    }
    doc.addEventListener('pointermove', function (e) {
      tx = e.clientX; ty = e.clientY;
      if (x < -50) { x = tx; y = ty; }
      if (!running) { running = true; onFrame(tick); }
      ring.classList.add('is-visible');
      var target = e.target.closest ? e.target.closest(interactive) : null;
      var text = target && target.getAttribute('data-cursor');
      ring.classList.toggle('is-hover', !!target && !text);
      ring.classList.toggle('has-label', !!text);
      if (text) label.textContent = text;
    });
    doc.addEventListener('pointerleave', function () { ring.classList.remove('is-visible'); });
    return ring;
  }

  /* ── SVG 滤镜（.fx-gooey / .fx-ink 用到时自动注入一次） ─────────────────── */
  function filters() {
    if (doc.getElementById('jx-filters') || !doc.querySelector('.fx-gooey, .fx-ink')) return;
    var holder = doc.createElement('div');
    holder.innerHTML =
      '<svg id="jx-filters" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>' +
      '<filter id="jx-goo"><feGaussianBlur in="SourceGraphic" stdDeviation="8" result="b"/>' +
      '<feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" result="g"/>' +
      '<feComposite in="SourceGraphic" in2="g" operator="atop"/></filter>' +
      '<filter id="jx-ink" x="-10%" y="-10%" width="120%" height="120%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" seed="7" result="t"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="t" scale="5" xChannelSelector="R" yChannelSelector="G"/></filter>' +
      '</defs></svg>';
    doc.body.appendChild(holder.firstChild);
  }

  /* ── 初始化 ───────────────────────────────────────────────────────────── */
  function init(scope) {
    scope = scope || doc;
    $$('[data-split]', scope).forEach(function (el) { split(el); });
    reveal(scope);
    $$('[data-magnetic]', scope).forEach(magnetic);
    $$('[data-tilt]', scope).forEach(tilt);
    $$('[data-spotlight]', scope).forEach(spotlight);
    $$('[data-scramble]', scope).forEach(bindScramble);
    $$('[data-count]', scope).forEach(count);
    $$('[data-parallax]', scope).forEach(parallax);
    $$('[data-marquee]', scope).forEach(marquee);
    $$('[data-header]', scope).forEach(header);
    $$('[data-scroll-progress]', scope).forEach(progress);
    filters();
  }

  var JX = global.JX || (global.JX = {});
  JX.version = '1.0.0';
  JX.init = init;
  JX.reveal = reveal;
  JX.split = split;
  JX.magnetic = magnetic;
  JX.tilt = tilt;
  JX.spotlight = spotlight;
  JX.scramble = scramble;
  JX.count = count;
  JX.parallax = parallax;
  JX.marquee = marquee;
  JX.header = header;
  JX.cursor = cursor;
  JX.inView = inView;
  JX.onFrame = onFrame;
  JX.clamp = clamp;
  JX.lerp = lerp;
  JX.damp = damp;
  JX.reduced = reduced;
  JX.fine = fine;

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { init(); });
  else init();
})(window);
