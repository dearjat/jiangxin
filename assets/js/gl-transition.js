/*! 匠心 JiangXin · gl-transition.js — WebGL 图片转场（零依赖 · 普通 <script>）
 *
 *   var s = JX.glSlider(容器, {
 *     slides: ['a.jpg', 'b.jpg', imgEl, canvasEl],   // 图片地址 / <img> / <canvas>
 *     effect: 'ink',          // ink 水墨晕染 · displace 流体位移 · ripple 涟漪 · glitch 故障
 *                             // swirl 漩涡 · zoom 缩放穿越 · pixel 像素化 · fade 交叉淡化
 *     duration: 1400, strength: 1, ink: '#14120f', labels: ['第一张的替代文本', ...]
 *   });
 *   s.next() / s.prev() / s.go(2, { effect: 'ripple', origin: s.originFrom(event) })  → Promise
 *
 * 容器需要有尺寸（例如 aspect-ratio: 16/9）。图片按 cover 方式铺满，不变形。
 * 跨域图片需要服务器允许 CORS；最好同源。只在转场时渲染，静止时零开销。
 * 减弱动效时自动改为 300ms 交叉淡化；没有 WebGL 时退回 CSS 淡入淡出。
 */
(function (global) {
  'use strict';

  var doc = document;
  var JX = global.JX || (global.JX = {});

  var VERT = 'attribute vec2 aPos;varying vec2 vUv;void main(){vUv=aPos*0.5+0.5;gl_Position=vec4(aPos,0.0,1.0);}';
  var HEAD = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec2 vUv;',
    'uniform sampler2D uFrom; uniform sampler2D uTo;',
    'uniform vec2 uFromSize; uniform vec2 uToSize; uniform vec2 uRes;',
    'uniform float uProgress; uniform float uTime; uniform float uStrength;',
    'uniform vec2 uOrigin; uniform vec3 uInk;',
    'vec2 cover(vec2 uv,vec2 img){float rc=uRes.x/uRes.y;float ri=img.x/img.y;',
    '  vec2 s=rc>ri?vec2(1.0,ri/rc):vec2(rc/ri,1.0);return (uv-0.5)*s+0.5;}',
    'vec4 A(vec2 uv){return texture2D(uFrom,cover(uv,uFromSize));}',
    'vec4 B(vec2 uv){return texture2D(uTo,cover(uv,uToSize));}',
    // Hash without Sine — Dave Hoskins (MIT)
    'float hash12(vec2 p){vec3 p3=fract(vec3(p.xyx)*0.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}',
    'float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);vec2 u=f*f*(3.0-2.0*f);',
    '  return mix(mix(hash12(i),hash12(i+vec2(1.0,0.0)),u.x),mix(hash12(i+vec2(0.0,1.0)),hash12(i+vec2(1.0,1.0)),u.x),u.y);}',
    'float fbm(vec2 p){float v=0.0;float a=0.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);',
    '  for(int i=0;i<5;i++){v+=a*noise(p);p=m*p;a*=0.5;}return v;}',
    'const float PI=3.14159265;'
  ].join('\n');

  var FX = {
    fade: 'void main(){gl_FragColor=mix(A(vUv),B(vUv),uProgress);}',

    /* 水墨晕染：从 origin 向外，沿宣纸纤维般的噪声边界洇开，边缘带一圈墨色 */
    ink: [
      'void main(){float p=uProgress;float asp=uRes.x/uRes.y;vec2 q=vec2(vUv.x*asp,vUv.y);',
      '  vec2 o=vec2(uOrigin.x*asp,uOrigin.y);float d=distance(q,o)/length(vec2(asp,1.0));',
      '  float n=fbm(q*3.0+4.0)*0.5+fbm(q*11.0-2.0)*0.16;float v=d*0.75+n*0.55;',
      '  float thr=p*1.38-0.1;float e=0.03;',
      '  float m=1.0-smoothstep(thr-e,thr,v);',
      '  vec4 col=mix(A(vUv),B(vUv),m);',
      '  float fringe=exp(-pow((v-thr+e*0.5)/(e*1.7),2.0))*smoothstep(0.0,0.06,p)*(1.0-smoothstep(0.9,1.0,p));',
      '  float wet=m*smoothstep(thr-e*8.0,thr,v)*0.22;',
      '  col.rgb=mix(col.rgb,uInk,clamp(fringe*0.8*uStrength+wet*(1.0-p),0.0,1.0));',
      '  gl_FragColor=col;}'
    ].join('\n'),

    /* 流体位移：两张图沿噪声方向彼此推开、交融 */
    displace: [
      'void main(){float p=uProgress;float n=fbm(vUv*3.0+1.7);',
      '  vec2 dir=vec2(cos(n*6.2831),sin(n*6.2831))*0.22*uStrength;',
      '  vec4 a=A(vUv+dir*p);vec4 b=B(vUv-dir*(1.0-p));',
      '  gl_FragColor=mix(a,b,smoothstep(0.0,1.0,p));}'
    ].join('\n'),

    /* 涟漪：从 origin 扩散一圈水波，波后是新图 */
    ripple: [
      'void main(){float p=uProgress;float asp=uRes.x/uRes.y;vec2 q=vec2(vUv.x*asp,vUv.y);vec2 o=vec2(uOrigin.x*asp,uOrigin.y);',
      '  vec2 dv=q-o;float d=length(dv);float maxD=length(vec2(max(o.x,asp-o.x),max(o.y,1.0-o.y)));',
      '  float front=p*(maxD+0.3);float k=d-front;',
      '  float wave=exp(-k*k*50.0)*sin(k*70.0)*(1.0-p*0.6);',
      '  vec2 off=(d>0.0001?dv/d:vec2(0.0))*wave*0.03*uStrength;off.x/=asp;',
      '  float m=smoothstep(front+0.03,front-0.03,d);',
      '  gl_FragColor=mix(A(vUv+off),B(vUv+off),m);}'
    ].join('\n'),

    /* 故障：分行错位 + RGB 分离，各行在不同时刻切换 */
    glitch: [
      'void main(){float p=uProgress;float s=sin(p*PI);float rows=22.0;float row=floor(vUv.y*rows);',
      '  float tick=floor(uTime*18.0);float on=step(0.5,hash12(vec2(row*1.7,tick)));',
      '  float shift=(hash12(vec2(row,tick))-0.5)*0.14*s*on*uStrength;vec2 uv=vec2(vUv.x+shift,vUv.y);',
      '  float sw=step(hash12(vec2(row,3.0))*0.6+0.2,p);vec2 ca=vec2(0.014*s*uStrength,0.0);',
      '  vec4 a=vec4(A(uv+ca).r,A(uv).g,A(uv-ca).b,1.0);vec4 b=vec4(B(uv+ca).r,B(uv).g,B(uv-ca).b,1.0);',
      '  vec4 col=mix(a,b,sw);col.rgb*=1.0-0.1*s*step(0.5,fract(vUv.y*uRes.y*0.5));gl_FragColor=col;}'
    ].join('\n'),

    /* 漩涡：中心卷起再展开 */
    swirl: [
      'void main(){float p=uProgress;float asp=uRes.x/uRes.y;vec2 c=vec2(0.5);vec2 q=(vUv-c)*vec2(asp,1.0);',
      '  float d=length(q);float ang=sin(p*PI)*3.2*uStrength*smoothstep(0.95,0.0,d);',
      '  float cs=cos(ang);float sn=sin(ang);q=mat2(cs,-sn,sn,cs)*q;vec2 uv=q/vec2(asp,1.0)+c;',
      '  gl_FragColor=mix(A(uv),B(uv),smoothstep(0.3,0.7,p));}'
    ].join('\n'),

    /* 缩放穿越：旧图冲向镜头，新图从远处落定，带径向模糊 */
    zoom: [
      'void main(){float p=uProgress;vec2 c=uOrigin;float s=sin(p*PI);vec4 acc=vec4(0.0);',
      '  for(int i=0;i<12;i++){float t=float(i)/11.0;vec2 u=c+(vUv-c)*(1.0-s*0.16*t*uStrength);',
      '    vec4 a=A(c+(u-c)/(1.0+p*0.6));vec4 b=B(c+(u-c)/(1.0+(1.0-p)*0.35));',
      '    acc+=mix(a,b,smoothstep(0.3,0.7,p));}',
      '  gl_FragColor=acc/12.0;}'
    ].join('\n'),

    /* 像素化：先碎成马赛克，切换后再拼回 */
    pixel: [
      'void main(){float p=uProgress;float s=sin(p*PI);float bs=max(1.0,floor(s*s*56.0*uStrength));',
      '  vec2 px=(floor(vUv*uRes/bs)+0.5)*bs/uRes;vec2 uv=bs>1.0?px:vUv;',
      '  gl_FragColor=mix(A(uv),B(uv),smoothstep(0.4,0.6,p));}'
    ].join('\n')
  };

  var DEFAULTS = {
    ink: { duration: 1800, ease: 'inOutSine' },
    displace: { duration: 1200, ease: 'inOutCubic' },
    ripple: { duration: 1300, ease: 'outCubic' },
    glitch: { duration: 800, ease: 'linear' },
    swirl: { duration: 1300, ease: 'inOutCubic' },
    zoom: { duration: 1100, ease: 'inOutQuart' },
    pixel: { duration: 1000, ease: 'inOutSine' },
    fade: { duration: 700, ease: 'inOutSine' }
  };
  var EASE = {
    linear: function (t) { return t; },
    outCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
    inOutCubic: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    inOutQuart: function (t) { return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2; },
    inOutSine: function (t) { return -(Math.cos(Math.PI * t) - 1) / 2; }
  };

  function hexToRgb(c) {
    var probe = doc.createElement('canvas').getContext('2d');
    probe.fillStyle = '#000';
    probe.fillStyle = c;
    probe.fillRect(0, 0, 1, 1);
    var d = probe.getImageData(0, 0, 1, 1).data;
    return [d[0] / 255, d[1] / 255, d[2] / 255];
  }

  function load(src) {
    if (src && (src.tagName === 'CANVAS' || (src.tagName === 'IMG' && src.complete && src.naturalWidth))) return Promise.resolve(src);
    return new Promise(function (resolve, reject) {
      var img = src && src.tagName === 'IMG' ? src : new Image();
      if (typeof src === 'string') { img.crossOrigin = 'anonymous'; img.decoding = 'async'; img.src = src; }
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('图片加载失败：' + (img.src || src))); };
    });
  }
  function dims(el) { return [el.naturalWidth || el.videoWidth || el.width, el.naturalHeight || el.videoHeight || el.height]; }

  function glSlider(host, opts) {
    opts = opts || {};
    var reduce = global.matchMedia('(prefers-reduced-motion: reduce)');
    var index = 0, busy = false, queued = null;
    var labels = opts.labels || [];
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';

    var canvas = doc.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    canvas.setAttribute('role', 'img');
    host.appendChild(canvas);
    var gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, alpha: false });

    var sources = [];
    var textures = [];
    var ready = Promise.all((opts.slides || []).map(load)).then(function (list) {
      sources = list;
      canvas.setAttribute('aria-label', labels[0] || (list[0] && list[0].alt) || '图片');
      if (gl) list.forEach(function (el, i) { textures[i] = texture(el); });
      else fallbackInit();
      render(0, 0, 0);
    });

    /* ── 无 WebGL：CSS 交叉淡化 ── */
    var stack = [];
    function fallbackInit() {
      canvas.remove();
      sources.forEach(function (el, i) {
        var node = el.tagName === 'CANVAS' ? el : el.cloneNode();
        node.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:opacity 700ms ease;opacity:' + (i === 0 ? 1 : 0);
        host.appendChild(node);
        stack.push(node);
      });
    }

    function texture(el) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
      return t;
    }

    var programs = {};
    var buf = null;
    function program(name) {
      if (programs[name]) return programs[name];
      function sh(type, src) {
        var s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('[JX.glSlider]', name, gl.getShaderInfoLog(s)); return null; }
        return s;
      }
      var vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, HEAD + '\n' + (FX[name] || FX.fade));
      if (!vs || !fs) return name === 'fade' ? null : program('fade');
      var p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.bindAttribLocation(p, 0, 'aPos');
      gl.linkProgram(p);
      var u = {};
      ['uFrom', 'uTo', 'uFromSize', 'uToSize', 'uRes', 'uProgress', 'uTime', 'uStrength', 'uOrigin', 'uInk'].forEach(function (k) { u[k] = gl.getUniformLocation(p, k); });
      return (programs[name] = { p: p, u: u });
    }

    var ink = hexToRgb(opts.ink || '#14120f');
    var current = { from: 0, to: 0, p: 0, effect: 'fade', origin: [0.5, 0.5] };

    function size() {
      var ratio = Math.min(global.devicePixelRatio || 1, opts.maxDpr || 2);
      var w = Math.max(1, Math.round(canvas.clientWidth * ratio)), h = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }

    function render(from, to, p, effect, origin, time) {
      if (!gl || !textures.length) return;
      var pr = program(effect || 'fade');
      if (!pr) return;
      size();
      if (!buf) {
        buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(pr.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures[from]);
      gl.uniform1i(pr.u.uFrom, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, textures[to]);
      gl.uniform1i(pr.u.uTo, 1);
      var a = dims(sources[from]), b = dims(sources[to]);
      gl.uniform2f(pr.u.uFromSize, a[0], a[1]);
      gl.uniform2f(pr.u.uToSize, b[0], b[1]);
      gl.uniform2f(pr.u.uRes, canvas.width, canvas.height);
      gl.uniform1f(pr.u.uProgress, p);
      gl.uniform1f(pr.u.uTime, time || 0);
      gl.uniform1f(pr.u.uStrength, opts.strength == null ? 1 : opts.strength);
      gl.uniform2f(pr.u.uOrigin, (origin || [0.5, 0.5])[0], (origin || [0.5, 0.5])[1]);
      gl.uniform3f(pr.u.uInk, ink[0], ink[1], ink[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function go(i, o) {
      o = o || {};
      return ready.then(function () {
        var n = sources.length;
        if (!n) return;
        i = ((i % n) + n) % n;
        if (i === index && !busy) return;
        if (busy) { queued = [i, o]; return; }
        var effect = reduce.matches ? 'fade' : (o.effect || opts.effect || 'ink');
        var def = DEFAULTS[effect] || DEFAULTS.fade;
        var dur = reduce.matches ? 300 : (o.duration || opts.duration || def.duration);
        var ease = EASE[o.ease || opts.ease || def.ease] || EASE.inOutCubic;
        var from = index;
        busy = true;
        canvas.setAttribute('aria-label', labels[i] || sources[i].alt || '图片');
        if (typeof opts.onChange === 'function') opts.onChange(i, from);
        if (!gl) {
          stack.forEach(function (node, k) { node.style.opacity = k === i ? 1 : 0; });
          index = i;
          busy = false;
          return new Promise(function (r) { setTimeout(r, 700); });
        }
        var origin = o.origin || [0.5, 0.5];
        return new Promise(function (resolve) {
          var t0 = 0;
          function frame(t) {
            if (!t0) t0 = t;
            var p = Math.min(1, (t - t0) / dur);
            render(from, i, ease(p), effect, origin, t / 1000);
            if (p < 1) { global.requestAnimationFrame(frame); return; }
            index = i;
            busy = false;
            render(i, i, 0, 'fade');
            resolve();
            if (queued) { var q = queued; queued = null; go(q[0], q[1]); }
          }
          global.requestAnimationFrame(frame);
        });
      });
    }

    var timer = 0;
    function autoplay() {
      if (!opts.autoplay || reduce.matches) return;
      clearTimeout(timer);
      timer = setTimeout(function () { api.next().then(autoplay); }, opts.autoplay);
    }

    if ('ResizeObserver' in global) new ResizeObserver(function () { if (!busy) render(index, index, 0, 'fade'); }).observe(canvas);

    var api = {
      canvas: canvas,
      ready: ready,
      get index() { return index; },
      get length() { return sources.length; },
      go: go,
      next: function (o) { return go(index + 1, o); },
      prev: function (o) { return go(index - 1, o); },
      /** 把指针事件换算成转场原点（0–1，左下为原点） */
      originFrom: function (e) {
        var r = canvas.getBoundingClientRect();
        return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
      },
      destroy: function () {
        clearTimeout(timer);
        var lose = gl && gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
        canvas.remove();
      }
    };
    ready.then(autoplay);
    return api;
  }

  JX.glSlider = glSlider;
  JX.glEffects = Object.keys(FX);
})(window);
