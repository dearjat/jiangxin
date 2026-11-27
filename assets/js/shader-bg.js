/*! 匠心 JiangXin · shader-bg.js — WebGL 着色器背景（零依赖 · 普通 <script>）
 *
 * 声明式：<section data-shader="mesh" data-colors="oklch(...), #..., var(--accent), ...">
 * 脚本式：var bg = JX.shaderBg(el, {
 *           preset: 'mesh' | 'flow' | 'aurora' | 'nebula'  或 { light: 'mesh', dark: 'aurora' },
 *           colors: [c0, c1, c2, c3]                       或 { light: [...], dark: [...] },
 *           speed: 1, intensity: 1, grain: 0.04, mouse: true, resolution: 0.75, maxDpr: 1.5 });
 *         bg.pause() / bg.play() / bg.setColors(c) / bg.setPreset(p) / bg.destroy()
 *
 * 颜色可写任何 CSS 颜色（含 var()、light-dark()、oklch()），在 OKLab 里混合，渐变不发灰不发脏。
 * c0 是底色；mesh/flow 四色混合，aurora/nebula 在 c0 上叠加 c1–c3 的光。
 * 自动：主题切换时重新取色 · 离开视口/切到后台暂停 · 减弱动效只渲染一帧 · 无 WebGL 时退回 CSS 渐变。
 */
(function (global) {
  'use strict';

  var doc = document;
  var JX = global.JX || (global.JX = {});

  /* ── GLSL ─────────────────────────────────────────────────────────────── */
  var VERT = 'attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.0,1.0);}';

  var HEAD = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse;',
    'uniform vec3 uLab0; uniform vec3 uLab1; uniform vec3 uLab2; uniform vec3 uLab3;',
    'uniform vec3 uLin0; uniform vec3 uLin1; uniform vec3 uLin2; uniform vec3 uLin3;',
    'uniform float uGrain; uniform float uIntensity;',
    // Hash without Sine — Dave Hoskins (MIT)
    'float hash12(vec2 p){vec3 p3=fract(vec3(p.xyx)*0.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}',
    'float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);vec2 u=f*f*(3.0-2.0*f);',
    '  return mix(mix(hash12(i),hash12(i+vec2(1.0,0.0)),u.x),mix(hash12(i+vec2(0.0,1.0)),hash12(i+vec2(1.0,1.0)),u.x),u.y);}',
    'float fbm(vec2 p){float v=0.0;float a=0.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);',
    '  for(int i=0;i<5;i++){v+=a*noise(p);p=m*p;a*=0.5;}return v;}',
    // OKLab → linear sRGB — Björn Ottosson
    'vec3 lab2lin(vec3 c){float l_=c.x+0.3963377774*c.y+0.2158037573*c.z;',
    '  float m_=c.x-0.1055613458*c.y-0.0638541728*c.z;float s_=c.x-0.0894841775*c.y-1.2914855480*c.z;',
    '  float l=l_*l_*l_;float m=m_*m_*m_;float s=s_*s_*s_;',
    '  return vec3(4.0767416621*l-3.3077115913*m+0.2309699292*s,-1.2684380046*l+2.6097574011*m-0.3413193965*s,',
    '    -0.0041960863*l-0.7034186147*m+1.7076147010*s);}',
    'vec3 lin2srgb(vec3 c){c=max(c,0.0);return mix(c*12.92,1.055*pow(c,vec3(1.0/2.4))-0.055,step(vec3(0.0031308),c));}'
  ].join('\n');

  var PRESETS = {
    /* 柔和网格渐变：四个色点缓慢游走，鼠标轻轻牵引一个 */
    mesh: [
      'vec3 scene(vec2 uv,float t){float asp=uRes.x/uRes.y;vec2 p=vec2(uv.x*asp,uv.y);',
      '  vec2 w=vec2(fbm(p*1.3+vec2(t*0.05,-t*0.04)),fbm(p*1.3+vec2(-t*0.04,t*0.05)+7.3))-0.5;p+=w*0.38;',
      '  vec2 a=vec2((0.18+0.10*sin(t*0.21))*asp,0.22+0.10*cos(t*0.17));',
      '  vec2 b=vec2((0.84+0.08*cos(t*0.19))*asp,0.30+0.12*sin(t*0.23));',
      '  vec2 c=vec2((0.30+0.12*cos(t*0.15))*asp,0.84+0.08*sin(t*0.20));',
      '  vec2 d=mix(vec2((0.74+0.10*sin(t*0.18))*asp,0.72+0.10*cos(t*0.22)),vec2(uMouse.x*asp,uMouse.y),0.3);',
      '  float wa=1.0/(0.02+pow(distance(p,a),2.0));float wb=1.0/(0.02+pow(distance(p,b),2.0));',
      '  float wc=1.0/(0.02+pow(distance(p,c),2.0));float wd=1.0/(0.02+pow(distance(p,d),2.0));',
      '  vec3 lab=(uLab0*wa+uLab1*wb+uLab2*wc+uLab3*wd)/(wa+wb+wc+wd);',
      '  return lab2lin(lab);}'
    ].join('\n'),

    /* 流体大理石：多层域扭曲噪声，像釉面、墨水、丝绸 */
    flow: [
      'vec3 scene(vec2 uv,float t){float asp=uRes.x/uRes.y;vec2 p=vec2(uv.x*asp,uv.y)*1.8+(uMouse-0.5)*0.25;',
      '  vec2 q=vec2(fbm(p+vec2(0.0,t*0.06)),fbm(p+vec2(5.2,1.3)-t*0.05));',
      '  vec2 r=vec2(fbm(p+3.0*q+vec2(1.7,9.2)+t*0.08),fbm(p+3.0*q+vec2(8.3,2.8)-t*0.07));',
      '  float f=fbm(p+2.6*r);',
      '  vec3 lab=mix(uLab0,uLab1,clamp(f*f*2.4,0.0,1.0));',
      '  lab=mix(lab,uLab2,clamp(length(q)*0.85,0.0,1.0)*0.75);',
      '  lab=mix(lab,uLab3,clamp(r.y*r.y*1.6,0.0,1.0)*0.65);',
      '  return lab2lin(lab);}'
    ].join('\n'),

    /* 极光：c0 夜空上飘三道光幕（光在线性空间相加，才像真的光） */
    aurora: [
      'vec3 scene(vec2 uv,float t){float asp=uRes.x/uRes.y;vec3 col=uLin0;float px=uv.x*asp;float mx=(uMouse.x-0.5)*0.2;',
      '  for(int i=0;i<3;i++){float fi=float(i);vec3 c=i==0?uLin1:(i==1?uLin2:uLin3);',
      '    float x=px*(1.1+fi*0.25)+t*(0.05+fi*0.02)+fi*4.1+mx;',
      '    float y=0.64-fi*0.1+0.1*sin(x*1.3+fi)+0.09*(fbm(vec2(x*0.8,fi*3.7+t*0.03))-0.5);',
      '    float d=uv.y-y;float band=d>0.0?exp(-d*d*16.0):exp(-d*d*240.0);',
      '    float rays=0.5+0.5*noise(vec2(x*9.0,t*0.3+fi*10.0));',
      '    col+=c*band*rays*0.8*uIntensity;}',
      '  col+=uLin1*0.05*smoothstep(0.65,0.0,uv.y)*uIntensity;',
      '  return col;}'
    ].join('\n'),

    /* 星云：深空、星尘、视差星点 */
    nebula: [
      'vec3 scene(vec2 uv,float t){float asp=uRes.x/uRes.y;vec2 p=vec2(uv.x*asp,uv.y);vec2 par=(uMouse-0.5)*0.05;vec3 col=uLin0;',
      '  float n1=fbm(p*1.5+par+vec2(t*0.012,0.0));float n2=fbm(p*2.7-par*2.0+vec2(0.0,t*0.016)+4.0);',
      '  col+=uLin1*pow(n1,3.0)*1.7*uIntensity;col+=uLin2*pow(n2,4.0)*2.0*uIntensity;',
      '  vec2 g=p*120.0+par*500.0;vec2 id=floor(g);vec2 f=fract(g)-0.5;float h=hash12(id);',
      '  float star=step(0.988,h)*smoothstep(0.32,0.0,length(f))*(0.6+0.4*sin(t*2.0+h*60.0));',
      '  col+=uLin3*star*1.5;return col;}'
    ].join('\n')
  };

  var MAIN = 'void main(){vec2 uv=gl_FragCoord.xy/uRes;vec3 col=lin2srgb(scene(uv,uTime));' +
    'col+=(hash12(gl_FragCoord.xy+fract(uTime*7.0)*113.0)-0.5)*uGrain;gl_FragColor=vec4(col,1.0);}';

  var DEFAULT_COLORS = {
    mesh:   ['oklch(0.96 0.03 250)', 'oklch(0.86 0.08 230)', 'oklch(0.9 0.06 320)', 'oklch(0.93 0.07 85)'],
    flow:   ['oklch(0.25 0.06 265)', 'oklch(0.55 0.15 250)', 'oklch(0.8 0.08 200)', 'oklch(0.95 0.03 90)'],
    aurora: ['oklch(0.15 0.03 265)', 'oklch(0.8 0.17 160)', 'oklch(0.66 0.2 290)', 'oklch(0.76 0.13 210)'],
    nebula: ['oklch(0.12 0.03 280)', 'oklch(0.5 0.2 300)', 'oklch(0.6 0.15 220)', 'oklch(0.97 0.02 90)']
  };

  /* ── 颜色：任意 CSS 颜色 → OKLab / 线性 sRGB ─────────────────────────── */
  function toLin(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function linToLab(r, g, b) {
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    var m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    var s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  function labToLin(c) {
    var l = Math.pow(c[0] + 0.3963377774 * c[1] + 0.2158037573 * c[2], 3);
    var m = Math.pow(c[0] - 0.1055613458 * c[1] - 0.0638541728 * c[2], 3);
    var s = Math.pow(c[0] - 0.0894841775 * c[1] - 1.291485548 * c[2], 3);
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  }
  function srgbToLab(r, g, b) { return linToLab(toLin(r), toLin(g), toLin(b)); }
  function pct(s, scale) {
    if (!s || s === 'none') return 0;
    return s.charAt(s.length - 1) === '%' ? (parseFloat(s) / 100) * scale : parseFloat(s);
  }
  function parts(str) { return str.split(/[\s,/]+/).filter(Boolean); }
  function parseColor(str) {
    var m;
    str = String(str).trim();
    if ((m = str.match(/^rgba?\(([^)]*)\)$/i))) {
      var n = parts(m[1]).map(parseFloat);
      return srgbToLab(n[0] / 255, n[1] / 255, n[2] / 255);
    }
    if ((m = str.match(/^oklch\(([^)]*)\)$/i))) {
      var p = parts(m[1]);
      var C = pct(p[1], 0.4), H = (parseFloat(p[2]) || 0) * Math.PI / 180;
      return [pct(p[0], 1), C * Math.cos(H), C * Math.sin(H)];
    }
    if ((m = str.match(/^oklab\(([^)]*)\)$/i))) {
      var q = parts(m[1]);
      return [pct(q[0], 1), pct(q[1], 0.4), pct(q[2], 0.4)];
    }
    if ((m = str.match(/^color\(srgb\s+([^)]*)\)$/i))) {
      var k = parts(m[1]).map(parseFloat);
      return srgbToLab(k[0], k[1], k[2]);
    }
    return null;
  }
  var probeCanvas = null;
  function resolve(str, host) {
    var probe = doc.createElement('i');
    probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    probe.style.color = 'rgb(0, 0, 0)';
    probe.style.color = str;
    host.appendChild(probe);
    var computed = getComputedStyle(probe).color;
    probe.remove();
    var lab = parseColor(computed);
    if (lab) return lab;
    probeCanvas = probeCanvas || doc.createElement('canvas');
    probeCanvas.width = probeCanvas.height = 1;
    var ctx = probeCanvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#000';
    ctx.fillStyle = computed;
    ctx.fillRect(0, 0, 1, 1);
    var d = ctx.getImageData(0, 0, 1, 1).data;
    return srgbToLab(d[0] / 255, d[1] / 255, d[2] / 255);
  }
  function isDark(host) {
    var probe = doc.createElement('i');
    probe.style.cssText = 'position:absolute;width:0;height:0;color:light-dark(rgb(0, 0, 0), rgb(255, 255, 255))';
    host.appendChild(probe);
    var c = getComputedStyle(probe).color.replace(/\s+/g, '');
    probe.remove();
    if (c === 'rgb(255,255,255)') return true;
    if (c === 'rgb(0,0,0)') return false;
    return global.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  /** 按顶层逗号切分颜色列表（括号里的逗号不切） */
  function splitList(s) {
    var out = [], depth = 0, cur = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function pick(v, dark) { return v && !Array.isArray(v) && typeof v === 'object' ? (dark ? v.dark : v.light) || v.light || v.dark : v; }

  /* ── 主体 ─────────────────────────────────────────────────────────────── */
  function shaderBg(host, opts) {
    opts = opts || {};
    if (host.jxShader) return host.jxShader;
    var reduce = global.matchMedia('(prefers-reduced-motion: reduce)');
    var fine = global.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var speed = opts.speed == null ? 1 : opts.speed;
    var state = { preset: null, labs: null, playing: true, visible: true, time: (opts.seed == null ? Math.random() * 100 : opts.seed) };

    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.style.isolation = 'isolate';
    var canvas = doc.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:-1';
    host.insertBefore(canvas, host.firstChild);

    var gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'low-power' });

    function currentColors() {
      var dark = isDark(host);
      var list = pick(opts.colors, dark) || DEFAULT_COLORS[pick(opts.preset, dark) || 'mesh'] || DEFAULT_COLORS.mesh;
      return list.slice(0, 4).map(function (c) { return resolve(c, host); });
    }

    if (!gl) {   // 降级：CSS 渐变
      var labs0 = currentColors().map(function (l) {
        var lin = labToLin(l).map(function (v) { v = Math.max(0, Math.min(1, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; });
        return 'rgb(' + lin.map(function (v) { return Math.round(v * 255); }).join(',') + ')';
      });
      host.style.background = 'radial-gradient(60% 60% at 20% 20%, ' + labs0[1] + ', transparent), radial-gradient(60% 60% at 80% 30%, ' + labs0[2] + ', transparent), radial-gradient(60% 60% at 50% 90%, ' + labs0[3] + ', transparent), ' + labs0[0];
      canvas.remove();
      return (host.jxShader = { canvas: null, pause: function () {}, play: function () {}, setColors: function () {}, setPreset: function () {}, destroy: function () {} });
    }

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    var programs = {};
    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('[JX.shaderBg]', gl.getShaderInfoLog(s)); return null; }
      return s;
    }
    function program(name) {
      if (programs[name]) return programs[name];
      var vs = compile(gl.VERTEX_SHADER, VERT);
      var fs = compile(gl.FRAGMENT_SHADER, HEAD + '\n' + (PRESETS[name] || PRESETS.mesh) + '\n' + MAIN);
      if (!vs || !fs) return null;
      var p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.bindAttribLocation(p, 0, 'aPos');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('[JX.shaderBg]', gl.getProgramInfoLog(p)); return null; }
      var u = {};
      ['uRes', 'uTime', 'uMouse', 'uGrain', 'uIntensity', 'uLab0', 'uLab1', 'uLab2', 'uLab3', 'uLin0', 'uLin1', 'uLin2', 'uLin3'].forEach(function (k) { u[k] = gl.getUniformLocation(p, k); });
      return (programs[name] = { p: p, u: u });
    }

    function refresh() {
      var dark = isDark(host);
      var name = pick(opts.preset, dark) || 'mesh';
      state.preset = program(name) || program('mesh');
      state.labs = currentColors();
      draw();
    }

    function size() {
      var ratio = Math.min(global.devicePixelRatio || 1, opts.maxDpr || 1.5) * (opts.resolution || 0.75);
      var w = Math.max(1, Math.round(canvas.clientWidth * ratio));
      var h = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }

    var mouse = [0.5, 0.5], target = [0.5, 0.5];
    function draw() {
      var pr = state.preset;
      if (!pr || !state.labs) return;
      size();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(pr.p);
      gl.enableVertexAttribArray(0);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(pr.u.uRes, canvas.width, canvas.height);
      gl.uniform1f(pr.u.uTime, state.time);
      gl.uniform2f(pr.u.uMouse, mouse[0], mouse[1]);
      gl.uniform1f(pr.u.uGrain, opts.grain == null ? 0.04 : opts.grain);
      gl.uniform1f(pr.u.uIntensity, opts.intensity == null ? 1 : opts.intensity);
      for (var i = 0; i < 4; i++) {
        var lab = state.labs[i] || state.labs[state.labs.length - 1];
        var lin = labToLin(lab);
        gl.uniform3f(pr.u['uLab' + i], lab[0], lab[1], lab[2]);
        gl.uniform3f(pr.u['uLin' + i], Math.max(0, lin[0]), Math.max(0, lin[1]), Math.max(0, lin[2]));
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    var raf = 0, last = 0;
    function frame(t) {
      raf = 0;
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
      last = t;
      state.time += dt * speed;
      var k = 1 - Math.exp(-3 * dt);
      mouse[0] += (target[0] - mouse[0]) * k;
      mouse[1] += (target[1] - mouse[1]) * k;
      draw();
      schedule();
    }
    function schedule() {
      if (!raf && state.playing && state.visible && !doc.hidden && !reduce.matches) raf = global.requestAnimationFrame(frame);
      else if (!raf) last = 0;
    }

    function onMove(e) {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      target[0] = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      target[1] = Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height));
    }
    if (opts.mouse !== false && fine) global.addEventListener('pointermove', onMove, { passive: true });

    var io = 'IntersectionObserver' in global ? new IntersectionObserver(function (es) {
      state.visible = es[0].isIntersecting;
      schedule();
    }) : null;
    if (io) io.observe(host);
    var ro = 'ResizeObserver' in global ? new ResizeObserver(function () { draw(); }) : null;
    if (ro) ro.observe(canvas);
    function onVis() { schedule(); }
    doc.addEventListener('visibilitychange', onVis);
    var mo = new MutationObserver(refresh);
    mo.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    var mqDark = global.matchMedia('(prefers-color-scheme: dark)');
    if (mqDark.addEventListener) mqDark.addEventListener('change', refresh);
    if (reduce.addEventListener) reduce.addEventListener('change', function () { draw(); schedule(); });

    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); global.cancelAnimationFrame(raf); raf = 0; });
    canvas.addEventListener('webglcontextrestored', function () { programs = {}; buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); refresh(); schedule(); });

    refresh();
    schedule();

    var api = {
      canvas: canvas,
      pause: function () { state.playing = false; },
      play: function () { state.playing = true; schedule(); },
      setColors: function (c) { opts.colors = c; refresh(); },
      setPreset: function (p) { opts.preset = p; refresh(); },
      destroy: function () {
        state.playing = false;
        global.cancelAnimationFrame(raf);
        global.removeEventListener('pointermove', onMove);
        doc.removeEventListener('visibilitychange', onVis);
        if (io) io.disconnect();
        if (ro) ro.disconnect();
        mo.disconnect();
        var lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
        canvas.remove();
        host.jxShader = null;
      }
    };
    host.jxShader = api;
    return api;
  }

  JX.shaderBg = shaderBg;
  JX.shaderPresets = Object.keys(PRESETS);

  function init() {
    Array.prototype.slice.call(doc.querySelectorAll('[data-shader]')).forEach(function (el) {
      var colors = el.getAttribute('data-colors');
      shaderBg(el, {
        preset: el.getAttribute('data-shader') || 'mesh',
        colors: colors ? splitList(colors) : undefined,
        speed: el.hasAttribute('data-speed') ? parseFloat(el.getAttribute('data-speed')) : undefined,
        grain: el.hasAttribute('data-grain') ? parseFloat(el.getAttribute('data-grain')) : undefined
      });
    });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
