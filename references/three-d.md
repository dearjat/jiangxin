# 3D 与 WebGL

## 目录
1. 什么时候该用 3D
2. 五个层级：选最低的那个
3. 3D 审美：构图、镜头、光、材质、色彩、后期、运动
4. Three.js 起手
5. 配方：釉面球、粒子星系、波浪地形、产品展台、滚动镜头、图片画廊
6. 着色器入门
7. CSS 3D 配方
8. React Three Fiber
9. 性能与降级
10. 禁忌

---

## 1. 什么时候该用 3D

**该用**：主体本身是立体的（产品、建筑、器物）；空间数据（地图、地球、星图）；品牌气质需要一个“物”来承载（首屏唯一的主角）；可玩的互动。
**不该用**：内容为主的页面；目标用户设备差、网络慢；只是当墙纸的装饰。

3D 一定是**签名时刻**，不是背景噪音。整页最多一个 3D 场景。

## 2. 五个层级：选最低的那个

| 层级 | 技术 | 代价 | 适合 |
|---|---|---|---|
| L1 | CSS 3D：perspective、rotate、translateZ | 几乎为零，文字清晰可选 | 卡片倾斜、翻转、立体轮播、层叠视差 |
| L2 | Canvas 2D | 低 | 粒子、星空、墨迹拖尾（见 effects.md） |
| L3 | 原生 WebGL 片元着色器 | 低到中 | 流动背景、渐变、噪声：`assets/js/shader-bg.js` |
| L4 | Three.js 场景 | 中到高（约 150KB gzip） | 物件、材质、灯光、粒子系统：`assets/templates/three-hero.html` |
| L5 | React Three Fiber + drei | 同 L4 | React 项目里的 3D |

能用 L1 做到的，不要上 L4。

## 3. 3D 审美

### 构图
- 一个主角物件；留出给文字的负空间。
- 物件占视口高度 40–60%；放在三分线上或居中舞台。
- 背景干净：纯色、柔和渐变或雾，不要杂乱的环境。

### 镜头
- 产品、物件：视场角 FOV 25–40（长焦感，变形小，显得贵）；场景、环境：45–60。
- 镜头略高于物体、略偏一个角度；不要默认的正面 `(0, 0, 5)`。
- 镜头可以有极慢的漂移，或随指针轻微视差（±0.3 单位）。

### 光
- **环境贴图是第一大升级**：`RoomEnvironment` + `PMREMGenerator`（零下载），或 HDR 文件。没有环境光照的物理材质是“灰塑料”。
- 主光（暖）+ 轮廓光（冷，从背后打亮边缘）+ 很弱的补光；不要只有一盏平均的环境光。
- 阴影：接触阴影或柔和的阴影平面，比硬阴影高级。

### 材质（MeshPhysicalMaterial 速查）

| 想要 | 参数 |
|---|---|
| 玻璃 | `transmission: 1, thickness: 0.5–2, roughness: 0–0.15, ior: 1.45–1.5`，`attenuationColor` 给一点色 |
| 釉面、陶瓷 | `roughness: 0.15–0.3, clearcoat: 1, clearcoatRoughness: 0.05–0.1` |
| 金属 | `metalness: 1, roughness: 0.2–0.4`（必须有环境贴图） |
| 车漆 | `metalness: 0.6, roughness: 0.35, clearcoat: 1` |
| 肥皂泡、油膜、镭射 | `iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessRange: [100, 800]` |
| 布、绒 | `sheen: 1, sheenColor, roughness: 0.8` |

别用：彩虹色的 `MeshNormalMaterial`、没有环境光的默认灰 `MeshStandardMaterial`、给受光物体用 `MeshBasicMaterial`。

### 色彩管理
```js
renderer.outputColorSpace = THREE.SRGBColorSpace;            // 默认值，别改
renderer.toneMapping = THREE.ACESFilmicToneMapping;          // 电影感对比；AgXToneMapping 高光更自然
renderer.toneMappingExposure = 1.0;                          // 0.9–1.2
colorTexture.colorSpace = THREE.SRGBColorSpace;              // 颜色贴图是 sRGB；法线、粗糙度贴图保持线性
```
自写 `ShaderMaterial` 时，片元着色器末尾加 `#include <tonemapping_fragment>` 和 `#include <colorspace_fragment>`，否则颜色会发灰或过暗。

### 背景与氛围
- 画布透明（`alpha: true`）叠在页面的 CSS 渐变上，或 `scene.background` 设成和页面底色完全一致——3D 和页面要融为一体，不能像嵌了一个黑框。
- 雾的颜色等于背景色：`scene.fog = new THREE.Fog(bg, near, far)`，远处自然消失，纵深立刻出来。

### 后期
- Bloom：强度 0.3–0.8、半径 0.4–0.8、阈值 0.7–0.9，只让高光和自发光发亮。
- 链尾加 `OutputPass`（处理色调映射和色彩空间）。
- 颗粒、暗角要很淡；色差 ≤ 0.002。
- 手机上关掉后期。

### 运动
- 待机：轻微漂浮（`sin`，幅度 0.05–0.1）+ 很慢的自转（0.1–0.3 弧度/秒），或者干脆不转。
- 跟手：物体随指针转 ±0.2 弧度，用阻尼插值（λ 3–6，比 UI 更慢更重）。
- 滚动：镜头沿路径移动或物体随滚动旋转（scrub），见配方 5。
- 不要高速旋转、不要镜头抖动、不要一切都在动。

### 文字与 3D
文字放在 HTML 层，叠在画布上——清晰、可选、可读屏。必要时在文字区加渐变遮罩保证对比。3D 文字只用于品牌主标题这种“物件化”的场合。

## 4. Three.js 起手

完整可用的模板：`assets/templates/three-hero.html`（环境光照、物理材质、顶点噪声形变、指针视差、离屏暂停、减弱动效、无 WebGL 降级）。最小骨架：
```html
<script type="importmap">
{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/" } }
</script>
<script type="module">
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.querySelector('#stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
camera.position.set(0, 0.4, 6);

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const t = clock.getElapsedTime();
  // …更新物体…
  renderer.render(scene, camera);
});
</script>
```
国内网络：jsdelivr 不通时把前缀换成 `https://unpkg.com/three@0.170.0/` 或 `https://registry.npmmirror.com/three/0.170.0/files/`；正式项目用 `npm i three`。

## 5. 配方

### ① 釉面 / 玻璃球（顶点噪声形变）
见模板。核心是在 `onBeforeCompile` 里把顶点沿法线推出噪声，并用有限差分重算法线，物理材质的高光才会跟着起伏。

### ② 粒子星系
```js
const N = 60000, ARMS = 4, R = 6;
const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
const inner = new THREE.Color('#ffd7a8'), outer = new THREE.Color('#5a6cff');
for (let i = 0; i < N; i++) {
  const r = Math.pow(Math.random(), 1.6) * R;
  const a = (i % ARMS) / ARMS * Math.PI * 2 + r * 0.9;
  const j = () => Math.pow(Math.random(), 3) * (Math.random() < 0.5 ? -1 : 1) * 0.35 * r;
  pos.set([Math.cos(a) * r + j(), j() * 0.3, Math.sin(a) * r + j()], i * 3);
  const c = inner.clone().lerp(outer, r / R);
  col.set([c.r, c.g, c.b], i * 3);
}
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, '#fff'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const galaxy = new THREE.Points(geo, new THREE.PointsMaterial({
  size: 0.035, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
scene.add(galaxy);
// 循环里：galaxy.rotation.y += dt * 0.05；手机上 N 减到 40%。
```

### ③ 波浪网格地形（复古未来）
```js
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40, 140, 140), new THREE.ShaderMaterial({
  wireframe: true, transparent: true,
  uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#ff4fd8') } },
  vertexShader: `uniform float uTime; varying float vH; varying float vD;
    void main(){ vec3 p = position;
      float h = (sin(p.x * .6 + uTime) + cos(p.y * .5 + uTime * .8)) * .35 * smoothstep(1.5, 8., abs(p.x));
      p.z += h; vH = h; vec4 mv = modelViewMatrix * vec4(p, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 uColor; varying float vH; varying float vD;
    void main(){ gl_FragColor = vec4(uColor * (.55 + vH), smoothstep(30., 6., vD));
      #include <colorspace_fragment>
    }`
}));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);   // 循环里 ground.material.uniforms.uTime.value = t；天空放一个渐变太阳（CSS 或着色器）
```

### ④ 产品展台（GLTF 模型）
```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/');
const { scene: model } = await new GLTFLoader().setDRACOLoader(draco).loadAsync('model.glb');
const box = new THREE.Box3().setFromObject(model);
model.position.sub(box.getCenter(new THREE.Vector3()));
model.scale.setScalar(2.2 / box.getSize(new THREE.Vector3()).length());
scene.add(model);

renderer.shadowMap.enabled = true;
const key = new THREE.DirectionalLight('#fff3e6', 2); key.position.set(3, 5, 2); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); scene.add(key);
model.traverse((o) => { if (o.isMesh) o.castShadow = true; });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShadowMaterial({ opacity: 0.16 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -1.1; floor.receiveShadow = true; scene.add(floor);

const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, enablePan: false, enableZoom: false, minPolarAngle: 0.9, maxPolarAngle: 1.45 });
// 循环里 controls.update()
```
模型先压缩（`npx gltf-transform optimize in.glb out.glb --compress draco --texture-compress webp`），首屏模型 ≤ 3MB。

### ⑤ 滚动驱动镜头
```js
const path = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0.5, 6), new THREE.Vector3(3, 1, 3), new THREE.Vector3(0, 2, -2), new THREE.Vector3(-3, 0.6, 2)]);
let p = 0, target = 0;
addEventListener('scroll', () => {
  const max = document.documentElement.scrollHeight - innerHeight;
  target = max > 0 ? scrollY / max : 0;
}, { passive: true });
// 循环里：
p += (target - p) * (1 - Math.exp(-6 * dt));
camera.position.copy(path.getPointAt(p));
camera.lookAt(0, 0, 0);
```
画布 `position: fixed` 当背景，HTML 内容正常滚动；每一段文字对应镜头路径上的一个停留点。

### ⑥ 图片平面画廊（滚动速度扭曲）
```js
const mat = new THREE.ShaderMaterial({
  uniforms: { uTex: { value: texture }, uVel: { value: 0 } },
  vertexShader: `uniform float uVel; varying vec2 vUv;
    void main(){ vUv = uv; vec3 p = position; p.y += sin(uv.x * 3.14159) * uVel * .6;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
  fragmentShader: `uniform sampler2D uTex; uniform float uVel; varying vec2 vUv;
    void main(){ vec2 o = vec2(0., uVel * .02);
      gl_FragColor = vec4(texture2D(uTex, vUv + o).r, texture2D(uTex, vUv).g, texture2D(uTex, vUv - o).b, 1.);
      #include <colorspace_fragment>
    }`
});
// 每帧：uVel 趋近于滚动速度（带阻尼），停下时平面回正。
```
只需要图片之间的转场（不需要完整 3D 场景）时，直接用 `assets/js/gl-transition.js`。

## 6. 着色器入门

- 片元着色器为每个像素算颜色；`uv` 是 0–1 坐标，`uTime` 时间，`uMouse` 指针。
- 常用工具：
```glsl
// 余弦调色板（Inigo Quilez）：t 从 0 到 1 得到一条和谐的渐变
vec3 palette(float t, vec3 a, vec3 b, vec3 c, vec3 d) { return a + b * cos(6.28318 * (c * t + d)); }
// 距离场
float sdCircle(vec2 p, float r) { return length(p) - r; }
float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
// 软边：smoothstep(0.01, 0.0, d) 得到抗锯齿的形状
```
- 噪声 + 分形布朗运动（fbm）+ 域扭曲 = 流体、云、大理石、釉面（`shader-bg.js` 的 `flow` 就是这样做的）。
- 输出前加一点随机颗粒，消除色带。
- 性能：循环次数是常量且尽量小；少用分支；全屏着色器渲染分辨率可以降到 0.5–0.75 倍再放大，肉眼几乎看不出。

## 7. CSS 3D 配方

- **倾斜卡片**：`data-tilt="10"` + `.fx-tilt`（kit.js），子元素 `style="--depth: 40"` 会浮起来；加 `.fx-holo` 得到镭射反光。
- **翻转卡片**：见 `transitions.md` 第 13 节。
- **立体轮播**：n 张卡片围成一圈，半径 `r = (卡片宽 / 2) / tan(π / n)`，每张 `transform: rotateY(i × 360/n deg) translateZ(r)`，转动外层容器。
- **层叠视差**：父级 `perspective: 1000px; transform-style: preserve-3d`，子层不同的 `translateZ`，随指针整体旋转 ±6°。
- **坑**：父元素上的 `overflow`（非 visible）、`filter`、`clip-path`、`mask` 会把 3D 压扁；`backface-visibility: hidden` 别忘了给翻转的两面。

## 8. React Three Fiber

```jsx
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Float, ContactShadows, MeshTransmissionMaterial } from '@react-three/drei';

function Gem() {
  const ref = useRef();
  useFrame((_, dt) => { ref.current.rotation.y += dt * 0.15; });
  return (
    <Float speed={1.2} rotationIntensity={0.4} floatIntensity={0.6}>
      <mesh ref={ref}>
        <icosahedronGeometry args={[1, 12]} />
        <MeshTransmissionMaterial thickness={0.6} roughness={0.08} chromaticAberration={0.04} />
      </mesh>
    </Float>
  );
}
export default function Hero() {
  return (
    <Canvas dpr={[1, 2]} camera={{ position: [0, 0.4, 5], fov: 35 }}>
      <Gem />
      <Environment preset="city" />
      <ContactShadows position={[0, -1.4, 0]} opacity={0.35} blur={2.5} />
    </Canvas>
  );
}
```
- drei 的 `Environment preset` 要从国外地址下载 HDR，国内可能失败：把 HDR 文件放进项目用 `files` 加载，或用 `<Environment><Lightformer …/></Environment>` 自己布光。
- 静态场景用 `frameloop="demand"`；`<PerformanceMonitor>` 掉帧时自动降 DPR。

## 9. 性能与降级

- 像素比封顶：`Math.min(devicePixelRatio, 2)`，重场景 1.5。
- 离开视口或切到后台就停止渲染（IntersectionObserver + `visibilitychange`），回来再继续。
- 绘制调用 < 100；大量相同物体用 `InstancedMesh`；静态几何合并。
- 贴图 ≤ 2048，优先 KTX2；模型用 Draco / meshopt 压缩。
- 实时阴影很贵：能烘焙就烘焙，或用接触阴影。
- 手机：粒子数 ×0.4、关后期、DPR 1–1.5。
- **保护首屏加载**：3D 库在首屏文字渲染之后再加载（动态 `import()`，或 `<script type="module">` 放在页尾），先显示一张静态海报图。
- **降级**：创建渲染器失败（try/catch）或不支持 WebGL 时，显示海报图或 CSS 渐变；减弱动效时只渲染一帧、不自转、不视差。
- 卸载时释放：`geometry.dispose()`、`material.dispose()`、`texture.dispose()`、`renderer.dispose()`。

## 10. 禁忌

- 默认的旋转立方体、圆环结、彩虹法线材质——一看就是教程截图。
- 没有环境光照的灰色物体；巨大视场角造成的鱼眼变形。
- 让文字看不清的 3D 背景；挡住滚动的画布（非交互的画布加 `pointer-events: none`）。
- 首页加载 20MB 模型；没有降级方案。
- 一页里两个以上的 3D 场景。
