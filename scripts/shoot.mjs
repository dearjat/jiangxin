#!/usr/bin/env node
/**
 * 匠心 JiangXin · shoot.mjs — 用本机 Chrome / Edge 无头截图，并给页面做一次运行时体检。
 * 零依赖，需要 Node 22+（内置 WebSocket）。DeepSeek Harness 自带 Node：用 load_workspace_dependencies 拿路径。
 *
 * 用法：node shoot.mjs <页面文件或 URL> [选项]
 *   --widths 360,768,1280,1440   视口宽度（默认这四个）
 *   --height 900                 视口高度（宽度 < 768 时自动用 800）
 *   --dark | --both              只拍深色 / 亮暗各一套（默认只拍亮色）
 *   --full                       整页长图（默认只拍首屏）
 *   --reduced                    模拟“减弱动效”
 *   --wait 1200                  加载后再等多少毫秒，让动画落定
 *   --no-scroll                  截图前不滚动（默认会先滚一遍，触发滚动入场）
 *   --selector ".card"           只截这个元素
 *   --eval "document.querySelector('#menu').click()"   截图前执行一段脚本（打开菜单、切换状态）
 *   --out jx-shots               输出目录
 *   --root <目录>                本地文件的静态服务根目录（默认：当前目录；页面不在当前目录下时用页面的上两级目录）
 *   --chrome <路径>              指定浏览器可执行文件（也可设环境变量 CHROME_PATH）
 *   --dpr 1                      设备像素比
 *   --json                       只输出 JSON 报告
 *
 * 产出：<out>/*.png、<out>/report.json、<out>/index.html（联系表，浏览器打开即可看全部截图）
 * 退出码：0 通过；1 发现问题（JS 报错、资源失败、横向溢出、无名按钮）；2 运行失败
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, writeFile, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* ── 参数 ──────────────────────────────────────────────────────────────── */
function parseArgs(argv) {
  const o = { widths: [360, 768, 1280, 1440], height: 900, schemes: ['light'], full: false, reduced: false, wait: 1200, scroll: true, out: 'jx-shots', dpr: 1, json: false };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--widths') o.widths = next().split(',').map((s) => parseInt(s, 10)).filter(Boolean);
    else if (a === '--height') o.height = parseInt(next(), 10);
    else if (a === '--dark') o.schemes = ['dark'];
    else if (a === '--both') o.schemes = ['light', 'dark'];
    else if (a === '--full') o.full = true;
    else if (a === '--reduced') o.reduced = true;
    else if (a === '--wait') o.wait = parseInt(next(), 10);
    else if (a === '--no-scroll') o.scroll = false;
    else if (a === '--selector') o.selector = next();
    else if (a === '--eval') o.evalCode = next();
    else if (a === '--out') o.out = next();
    else if (a === '--root') o.root = next();
    else if (a === '--chrome') o.chrome = next();
    else if (a === '--dpr') o.dpr = parseFloat(next());
    else if (a === '--json') o.json = true;
    else if (a === '-h' || a === '--help') o.help = true;
    else rest.push(a);
  }
  o.target = rest[0];
  return o;
}

const HELP = `用法：node shoot.mjs <页面文件或 URL> [--widths 360,768,1280,1440] [--both|--dark] [--full] [--reduced]
            [--wait 1200] [--no-scroll] [--selector CSS] [--eval JS] [--out jx-shots] [--root 目录] [--chrome 路径]`;

/* ── 找浏览器 ──────────────────────────────────────────────────────────── */
function findChrome(explicit) {
  const env = process.env;
  const list = [explicit, env.CHROME_PATH, env.JX_CHROME].filter(Boolean);
  if (process.platform === 'win32') {
    const pf = env.ProgramFiles || 'C:\\Program Files';
    const pf86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = env.LOCALAPPDATA || '';
    list.push(
      `${pf}\\Google\\Chrome\\Application\\chrome.exe`, `${pf86}\\Google\\Chrome\\Application\\chrome.exe`, `${local}\\Google\\Chrome\\Application\\chrome.exe`,
      `${pf86}\\Microsoft\\Edge\\Application\\msedge.exe`, `${pf}\\Microsoft\\Edge\\Application\\msedge.exe`,
      `${local}\\Chromium\\Application\\chrome.exe`);
  } else if (process.platform === 'darwin') {
    list.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium', `${env.HOME}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`);
  } else {
    for (const dir of (env.PATH || '').split(':')) {
      for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'microsoft-edge-stable']) list.push(path.join(dir, name));
    }
  }
  return list.find((p) => p && existsSync(p));
}

/* ── 本地静态服务（让 ES 模块、fetch、相对路径都和线上一致） ───────────── */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.hdr': 'application/octet-stream', '.ktx2': 'image/ktx2'
};
function serve(root) {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      try {
        const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        let file = path.resolve(root, '.' + urlPath);
        if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
        let st = await stat(file).catch(() => null);
        if (st && st.isDirectory()) { file = path.join(file, 'index.html'); st = await stat(file).catch(() => null); }
        if (!st) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('404'); return; }
        res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(await readFile(file));
      } catch (e) {
        res.writeHead(500).end(String(e));
      }
    });
    server.listen(0, '127.0.0.1', () => resolve({ port: server.address().port, close: () => server.close() }));
  });
}

/* ── 极简 CDP 客户端 ───────────────────────────────────────────────────── */
class CDP {
  constructor(url) {
    this.url = url;
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Set();
  }
  open() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(new Error('无法连接浏览器调试端口：' + (e.message || 'WebSocket error')));
      this.ws.onmessage = (ev) => {
        const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
        } else if (msg.method) {
          for (const fn of this.listeners) fn(msg);
        }
      };
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    this.ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  waitFor(method, sessionId, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { off(); reject(new Error(`等待 ${method} 超时`)); }, timeout);
      const off = this.on((m) => { if (m.method === method && (!sessionId || m.sessionId === sessionId)) { clearTimeout(t); off(); resolve(m.params); } });
    });
  }
  close() { try { this.ws.close(); } catch { /* 忽略 */ } }
}

async function launch(chrome) {
  const userDir = await mkdtemp(path.join(tmpdir(), 'jx-chrome-'));
  const proc = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${userDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
    '--disable-background-networking', '--hide-scrollbars', '--mute-audio', '--force-color-profile=srgb',
    '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1440,900', 'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('浏览器 20 秒内没有启动')), 20000);
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); resolve(m[1]); }
    });
    proc.on('exit', (code) => { clearTimeout(t); reject(new Error('浏览器启动失败，退出码 ' + code)); });
  });
  return { proc, wsUrl, userDir };
}

/* ── 页面内体检脚本 ───────────────────────────────────────────────────── */
const SCROLL_THROUGH = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const step = Math.max(200, innerHeight * 0.7);
  for (let y = 0; y < document.documentElement.scrollHeight; y += step) { window.scrollTo({ top: y, behavior: 'instant' }); await sleep(90); }
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); await sleep(200);
  window.scrollTo({ top: 0, behavior: 'instant' }); await sleep(250);
  return true;
})()`;

const CHECK = `(() => {
  const de = document.documentElement;
  const vw = de.clientWidth;
  const out = { title: document.title, lang: de.lang || '', overflowX: Math.max(0, de.scrollWidth - vw), offenders: [], brokenImages: [], missingAlt: 0,
    unnamed: [], smallText: 0, smallTargets: [], lowContrast: [], canvases: document.querySelectorAll('canvas').length, height: de.scrollHeight };
  const sel = (el) => {
    if (el.id) return '#' + el.id;
    let s = el.tagName.toLowerCase();
    const cls = [...el.classList].filter((c) => !/^(is-|has-|jx-u|jx-w)/.test(c)).slice(0, 2);
    if (cls.length) s += '.' + cls.join('.');
    const p = el.parentElement;
    return p && p !== document.body ? (p.id ? '#' + p.id : p.tagName.toLowerCase() + (p.classList[0] ? '.' + p.classList[0] : '')) + ' > ' + s : s;
  };
  const visible = (el) => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  if (out.overflowX > 1) {
    for (const el of document.body.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.right <= vw + 1 || !r.width) continue;
      let clipped = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox !== 'visible') { clipped = true; break; }
      }
      if (!clipped && getComputedStyle(el).position !== 'fixed') { out.offenders.push(sel(el) + '（右边缘 ' + Math.round(r.right) + 'px）'); if (out.offenders.length >= 8) break; }
    }
  }
  for (const img of document.images) {
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) out.brokenImages.push(img.getAttribute('src'));
    if (!img.hasAttribute('alt')) out.missingAlt++;
  }
  const nameOf = (el) => {
    const by = el.getAttribute('aria-labelledby');
    if (by) return by.split(/\\s+/).map((id) => (document.getElementById(id) || {}).textContent || '').join(' ').trim();
    return (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim() || [...el.querySelectorAll('img[alt],svg[aria-label]')].map((n) => n.getAttribute('alt') || n.getAttribute('aria-label')).join('').trim();
  };
  for (const el of document.querySelectorAll('button, a[href], [role="button"], [role="switch"], input:not([type="hidden"]), select, textarea')) {
    if (!visible(el)) continue;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
      const labelled = el.labels && el.labels.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title');
      if (!labelled) out.unnamed.push(sel(el) + '（输入框没有 label）');
    } else if (!nameOf(el)) out.unnamed.push(sel(el));
    if (vw < 768) {
      const r = el.getBoundingClientRect();
      const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline';
      if (!inline && (r.width < 32 || r.height < 32) && out.smallTargets.length < 8) out.smallTargets.push(sel(el) + '（' + Math.round(r.width) + '×' + Math.round(r.height) + '）');
    }
  }
  const cvs = document.createElement('canvas'); cvs.width = cvs.height = 1;
  const ctx = cvs.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = 'rgba(0,0,0,0)'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, under) => { const a = top[3]; return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1]; };
  const bgOf = (el) => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      if (n.tagName === 'CANVAS' || n.querySelector(':scope > canvas, :scope > video, :scope > img')) return null;
      const c = rgba(cs.backgroundColor);
      if (c[3] > 0) { layers.push(c); if (c[3] >= 0.99) break; }
    }
    let base = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base);
    return base;
  };
  let checked = 0;
  for (const el of document.body.querySelectorAll('*')) {
    if (checked > 1500 || out.lowContrast.length >= 12) break;
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('').trim();
    if (!text || !visible(el) || el.closest('[aria-hidden="true"]')) continue;
    const cs = getComputedStyle(el);
    if (parseFloat(cs.opacity) < 0.1) continue;
    checked++;
    const size = parseFloat(cs.fontSize);
    if (size < 12) out.smallText++;
    const color = rgba(cs.color);
    if (color[3] < 0.2) continue;   // 渐变字、镂空字：填充透明，静态测不了
    const bg = bgOf(el);
    if (!bg) continue;
    const fg = over(color, bg);
    const L1 = lum(fg), L2 = lum(bg);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const large = size >= 24 || (size >= 18.66 && parseInt(cs.fontWeight, 10) >= 700);
    if (ratio < (large ? 3 : 4.5)) out.lowContrast.push(sel(el) + '「' + text.slice(0, 12) + '」' + ratio.toFixed(2) + ':1');
  }
  return out;
})()`;

/* ── 主流程 ────────────────────────────────────────────────────────────── */
async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help || !o.target) { console.log(HELP); process.exit(o.help ? 0 : 2); }
  if (typeof WebSocket === 'undefined') { console.error('需要 Node 22 或更新版本（内置 WebSocket）。'); process.exit(2); }
  const chrome = findChrome(o.chrome);
  if (!chrome) { console.error('没找到 Chrome / Edge / Chromium。用 --chrome <路径> 指定，或设置环境变量 CHROME_PATH。'); process.exit(2); }

  let url = o.target;
  let server = null;
  if (!/^https?:\/\//i.test(url)) {
    const file = path.resolve(url);
    if (!existsSync(file)) { console.error('找不到页面文件：' + file); process.exit(2); }
    const cwd = process.cwd();
    const root = path.resolve(o.root || (file.startsWith(cwd + path.sep) ? cwd : path.dirname(path.dirname(path.dirname(file)))));
    if (!file.startsWith(root + path.sep)) { console.error('--root 必须包含页面文件：' + root); process.exit(2); }
    server = await serve(root);
    const rel = path.relative(root, file).split(path.sep).map(encodeURIComponent).join('/');
    url = `http://127.0.0.1:${server.port}/${rel}`;
  }

  await mkdir(o.out, { recursive: true });
  const base = (/^https?:/i.test(o.target) ? new URL(o.target).hostname : path.basename(o.target, path.extname(o.target))).replace(/[^\w\u4e00-\u9fa5-]+/g, '_') || 'page';
  const { proc, wsUrl, userDir } = await launch(chrome);
  const cdp = new CDP(wsUrl);
  await cdp.open();
  const report = { url, browser: path.basename(chrome), shots: [], problems: 0 };

  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => cdp.send(m, p, sessionId);
    await s('Page.enable'); await s('Runtime.enable'); await s('Log.enable'); await s('Network.enable', {});
    let log = null;
    const requests = new Map();
    cdp.on((m) => {
      if (m.sessionId !== sessionId || !log) return;
      const p = m.params || {};
      if (m.method === 'Runtime.exceptionThrown') {
        const d = p.exceptionDetails || {};
        log.errors.push(((d.exception && d.exception.description) || d.text || '未知异常').split('\n')[0] + (d.url ? `（${d.url.split('/').pop()}:${d.lineNumber + 1}）` : ''));
      } else if (m.method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning' || p.type === 'warn')) {
        const msg = (p.args || []).map((a) => a.value !== undefined ? String(a.value) : (a.description || '')).join(' ').slice(0, 300);
        (p.type === 'error' ? log.errors : log.warnings).push(msg);
      } else if (m.method === 'Log.entryAdded' && p.entry && p.entry.level === 'error' && p.entry.source !== 'network') {
        log.errors.push(p.entry.text.slice(0, 300));
      } else if (m.method === 'Network.requestWillBeSent') {
        requests.set(p.requestId, p.request.url);
      } else if (m.method === 'Network.responseReceived' && p.response.status >= 400) {
        if (/\/favicon\.ico(?:\?|$)/.test(p.response.url)) log.warnings.push('页面没有声明 favicon（浏览器自动请求 /favicon.ico 失败）');
        else log.failed.push(`${p.response.status} ${p.response.url}`);
      } else if (m.method === 'Network.loadingFailed' && !p.canceled && p.errorText !== 'net::ERR_ABORTED') {
        log.failed.push(`${p.errorText} ${requests.get(p.requestId) || ''}`);
      }
    });

    for (const scheme of o.schemes) {
      for (const width of o.widths) {
        const height = width < 768 ? Math.min(o.height, 800) : o.height;
        log = { errors: [], warnings: [], failed: [] };
        await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: o.dpr, mobile: width < 768 });
        await s('Emulation.setEmulatedMedia', { features: [
          { name: 'prefers-color-scheme', value: scheme },
          { name: 'prefers-reduced-motion', value: o.reduced ? 'reduce' : 'no-preference' }] });
        const loaded = cdp.waitFor('Page.loadEventFired', sessionId, 45000);
        await s('Page.navigate', { url });
        await loaded;
        const ev = (expression) => s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        await ev('document.fonts ? document.fonts.ready.then(() => true) : true');
        if (o.scroll && !o.selector) await ev(SCROLL_THROUGH);
        if (o.evalCode) await ev(`(async () => { ${o.evalCode} })()`);
        await new Promise((r) => setTimeout(r, o.wait));
        const check = (await ev(CHECK)).result.value || {};

        let clip;
        if (o.selector) {
          const r = (await ev(`(() => { const el = document.querySelector(${JSON.stringify(o.selector)}); if (!el) return null; el.scrollIntoView({ block: 'center', behavior: 'instant' }); const b = el.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, width: b.width, height: b.height }; })()`)).result.value;
          if (!r) throw new Error('找不到元素：' + o.selector);
          clip = { ...r, scale: 1 };
        } else if (o.full) {
          const m = await s('Page.getLayoutMetrics');
          const size = m.cssContentSize || m.contentSize;
          clip = { x: 0, y: 0, width, height: Math.min(Math.ceil(size.height), 16000), scale: 1 };
        }
        const shot = await s('Page.captureScreenshot', clip ? { format: 'png', captureBeyondViewport: true, clip } : { format: 'png' });
        const file = path.join(o.out, `${base}-${width}-${scheme}${o.reduced ? '-reduced' : ''}${o.full ? '-full' : ''}.png`);
        await writeFile(file, Buffer.from(shot.data, 'base64'));

        const issues = [];
        if (log.errors.length) issues.push(`JS 报错 ${log.errors.length} 条`);
        if (log.failed.length) issues.push(`资源失败 ${log.failed.length} 个`);
        if (check.overflowX > 1) issues.push(`横向溢出 ${check.overflowX}px`);
        if (check.brokenImages && check.brokenImages.length) issues.push(`图片挂了 ${check.brokenImages.length} 张`);
        if (check.unnamed && check.unnamed.length) issues.push(`无名控件 ${check.unnamed.length} 个`);
        report.problems += issues.length;
        report.shots.push({ width, height, scheme, file, issues, errors: log.errors, warnings: log.warnings, failed: log.failed, check });
      }
    }
  } finally {
    try { await cdp.send('Browser.close'); } catch { /* 忽略 */ }
    cdp.close();
    setTimeout(() => { try { proc.kill(); } catch { /* 忽略 */ } }, 1500).unref();
    if (server) server.close();
    setTimeout(() => rm(userDir, { recursive: true, force: true }).catch(() => {}), 1200).unref();
  }

  await writeFile(path.join(o.out, 'report.json'), JSON.stringify(report, null, 2));
  await writeFile(path.join(o.out, 'index.html'), contactSheet(report));

  if (o.json) { console.log(JSON.stringify(report, null, 2)); }
  else {
    console.log(`匠心 · 页面体检  ${o.target}`);
    for (const sh of report.shots) {
      const c = sh.check || {};
      console.log(`${sh.issues.length ? '✗' : '✓'} ${sh.width}×${sh.height} ${sh.scheme === 'dark' ? '深色' : '亮色'}  ${sh.file}${sh.issues.length ? '  → ' + sh.issues.join('，') : ''}`);
      for (const e of sh.errors.slice(0, 5)) console.log(`    JS 报错：${e}`);
      for (const f of sh.failed.slice(0, 5)) console.log(`    资源失败：${f}`);
      for (const x of (c.offenders || []).slice(0, 5)) console.log(`    溢出元素：${x}`);
      for (const u of (c.unnamed || []).slice(0, 5)) console.log(`    无名控件：${u}`);
      if (c.lowContrast && c.lowContrast.length) console.log(`    低对比文字（纯色底上测得）：${c.lowContrast.slice(0, 4).join('；')}`);
      if (c.smallTargets && c.smallTargets.length) console.log(`    点击目标偏小：${c.smallTargets.slice(0, 4).join('；')}`);
      if (c.smallText) console.log(`    小于 12px 的文字：${c.smallText} 处`);
      if (sh.warnings.length) console.log(`    控制台警告 ${sh.warnings.length} 条，例如：${sh.warnings[0].slice(0, 120)}`);
    }
    console.log(report.problems ? `发现 ${report.problems} 项问题。联系表：${path.join(o.out, 'index.html')}` : `全部通过。联系表：${path.join(o.out, 'index.html')}`);
  }
  process.exitCode = report.problems ? 1 : 0;
}

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function contactSheet(report) {
  const cards = report.shots.map((sh) => `
  <figure class="${sh.issues.length ? 'bad' : ''}">
    <a href="${esc(path.basename(sh.file))}"><img src="${esc(path.basename(sh.file))}" alt="${sh.width} 宽 ${sh.scheme} 截图" loading="lazy"></a>
    <figcaption><b>${sh.width}×${sh.height}</b> ${sh.scheme === 'dark' ? '深色' : '亮色'}${sh.issues.length ? `<em>${esc(sh.issues.join('，'))}</em>` : '<span>通过</span>'}</figcaption>
  </figure>`).join('');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>截图联系表</title><style>
:root{color-scheme:light dark;--bg:light-dark(#f6f7f9,#16181d);--fg:light-dark(#1b1e24,#e8eaee);--mut:light-dark(#5c6370,#9aa1ad);--line:light-dark(#0001,#fff1);--bad:light-dark(#b42318,#ff8a7a)}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
header{padding:24px 24px 8px}h1{margin:0;font-size:20px}p{margin:4px 0;color:var(--mut);word-break:break-all}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:20px;padding:16px 24px 48px;align-items:start}
figure{margin:0}img{display:block;width:100%;height:auto;border-radius:8px;box-shadow:0 0 0 1px var(--line),0 8px 24px -12px #0004}
figcaption{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:13px}figcaption span{color:var(--mut)}figcaption em{font-style:normal;color:var(--bad)}
</style></head><body><header><h1>截图联系表</h1><p>${esc(report.url)}</p><p>浏览器：${esc(report.browser)}，问题 ${report.problems} 项。详情见 report.json。</p></header><main>${cards}</main></body></html>`;
}

main().catch((e) => { console.error('运行失败：' + (e && e.message ? e.message : e)); process.exit(2); });
