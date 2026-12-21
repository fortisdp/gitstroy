/* GitStroy 2.0 — сцена стройки: лоадер с краном, грузовик по скроллу,
   высотка достраивается скроллом, выбор этажа, счётчик дней, погрузчик.
   Стек как у Buragoz: three.js + GSAP/ScrollTrigger + Lenis, без сборщика. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/meshopt_decoder.module.js';

const gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
gsap.registerPlugin(ScrollTrigger);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const C = { blue: '#1d2bd8', accent: '#ff5a47', ink: '#0d1030', soft: '#f2f3f8' };

/* =========================================================
   ДАННЫЕ ОБЪЕКТА
   Положение фасада на картинке (доли ширины/высоты исходника).
   Когда придёт настоящий рендер, поменять только эти числа.
   ========================================================= */
// из floors.json Дани: 1664×2080, фасад 358–1305 px, этажи 208–1872 px (по 104 px)
const FACADE = { x0: 358 / 1664, x1: 1305 / 1664, top: 208 / 2080, bottom: 1872 / 2080, floors: 16 };
const STAGES = ['Каркас', 'Черновая', 'Чистовая', 'Готово'];

/* =========================================================
   ЗАГЛУШКИ КАРТИНОК (SVG), пока нет рендеров.
   Если в img/ лежит файл, грузится он; иначе подставляется заглушка.
   ========================================================= */
const svgURL = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
function mountains() {
  return `<path d="M0 760 L140 560 L230 640 L360 430 L470 560 L560 470 L700 300 L820 520 L900 450 L1000 600 V1200 H0Z" fill="#b9c3dc"/>
  <path d="M700 300 L760 410 L730 400 L700 440 L675 395 L650 410Z M360 430 L400 500 L370 490 L350 520 L330 480Z" fill="#fff" opacity=".9"/>
  <path d="M0 860 L180 720 L320 800 L480 690 L640 790 L800 700 L1000 820 V1200 H0Z" fill="#9aa6c6"/>`;
}
function towerSVG(done) {
  const { floors } = FACADE, x0 = 350, x1 = 650, top = 160, bot = 1080, fh = (bot - top) / floors;
  let g = '';
  for (let i = 0; i < floors; i++) {
    const y = top + i * fh;
    if (done) {
      g += `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="${fh}" fill="#eef1f8"/>`;
      for (let k = 0; k < 6; k++) g += `<rect x="${x0 + 14 + k * 47}" y="${y + 10}" width="36" height="${fh - 22}" rx="2" fill="${(i + k) % 5 ? '#4b6fc9' : '#8fb0ff'}"/>`;
      g += `<rect x="${x0 - 8}" y="${y + fh - 8}" width="${x1 - x0 + 16}" height="8" fill="#fff"/>`;
    } else {
      const raw = i < 5;
      g += `<rect x="${x0}" y="${y + fh - 10}" width="${x1 - x0}" height="10" fill="#8d8f98"/>`;
      for (let k = 0; k <= 6; k++) g += `<rect x="${x0 + k * 48}" y="${y}" width="8" height="${fh}" fill="#a3a5ae"/>`;
      if (!raw) g += `<rect x="${x0 + 8}" y="${y}" width="${x1 - x0 - 16}" height="${fh - 10}" fill="#6d7180" opacity=".35"/>`;
    }
  }
  const scaff = done ? '' : `<g stroke="#ff8a3d" stroke-width="3" opacity=".9">${Array.from({ length: 9 }, (_, i) => `<line x1="${x0 - 22}" y1="${top + i * 115}" x2="${x0 - 22}" y2="${top + i * 115 + 115}"/><line x1="${x0 - 22}" y1="${top + i * 115}" x2="${x0 - 2}" y2="${top + i * 115 + 115}"/>`).join('')}</g>
    <g stroke="${C.accent}" stroke-width="6" fill="none"><path d="M770 1080 V60 M770 60 H330 M770 60 L640 120 M770 60 L900 60 L900 110"/><path d="M420 60 V230"/></g>
    <rect x="404" y="230" width="32" height="18" fill="${C.ink}"/>`;
  const ground = done
    ? `<rect y="1080" width="1000" height="120" fill="#7fae6e"/><rect y="1110" width="1000" height="40" fill="#dfe2ea"/>${Array.from({ length: 7 }, (_, i) => `<circle cx="${70 + i * 145}" cy="1070" r="30" fill="#5d8f53"/>`).join('')}`
    : `<rect y="1080" width="1000" height="120" fill="#b49a7a"/><rect x="120" y="1095" width="120" height="40" fill="#c9cbd3"/><rect x="760" y="1100" width="160" height="30" fill="#8d8f98"/>`;
  return svgURL(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1200" viewBox="0 0 1000 1200">
  <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${done ? '#8fb3ff' : '#c9d4ec'}"/><stop offset="1" stop-color="#f1f4fb"/></linearGradient></defs>
  <rect width="1000" height="1200" fill="url(#s)"/>${mountains()}${g}${scaff}${ground}
  <text x="40" y="70" font-family="Manrope,Arial" font-weight="800" font-size="26" fill="${C.ink}" opacity=".45">ЗАГЛУШКА · ${done ? 'готовый дом' : 'стройка'}</text></svg>`);
}
function roomSVG(stage) {
  const wall = ['#9b9ca3', '#c8c4bc', '#ece9e3', '#f4efe8'][stage], floor = ['#7d7f86', '#a9a39a', '#cfc8bd', '#b98a5e'][stage];
  const extra = stage === 3 ? `<rect x="300" y="760" width="420" height="120" rx="20" fill="${C.blue}"/><rect x="320" y="700" width="380" height="80" rx="20" fill="#3346e6"/><rect x="1240" y="640" width="160" height="260" rx="8" fill="#e7dccb"/><circle cx="1320" cy="600" r="60" fill="#6b9c5e"/>`
    : stage === 0 ? `<g stroke="${C.accent}" stroke-width="8"><line x1="420" y1="300" x2="420" y2="960"/><line x1="520" y1="300" x2="520" y2="960"/><line x1="420" y1="420" x2="520" y2="420"/><line x1="420" y1="560" x2="520" y2="560"/><line x1="420" y1="700" x2="520" y2="700"/></g>` : '';
  return svgURL(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000">
  <rect width="1600" height="1000" fill="${wall}"/>
  <polygon points="0,1000 260,720 1340,720 1600,1000" fill="${floor}"/>
  <polygon points="0,0 260,180 1340,180 1600,0" fill="${stage ? '#f6f6f6' : '#8a8c93'}"/>
  <rect x="640" y="250" width="620" height="420" fill="#9ec0ff"/><path d="M640 670 L760 520 L840 580 L980 380 L1120 560 L1260 470 V670Z" fill="#7f95c9"/><path d="M980 380 L1020 440 L990 432 L965 455 L945 425Z" fill="#fff"/>
  <rect x="640" y="250" width="620" height="420" fill="none" stroke="${stage > 1 ? '#fff' : '#555'}" stroke-width="16"/>
  ${extra}
  <text x="60" y="90" font-family="Manrope,Arial" font-weight="800" font-size="40" fill="${C.ink}" opacity=".5">ЗАГЛУШКА · ${STAGES[stage]}</text></svg>`);
}
function withFallback(img, fb) {
  const set = () => { if (img.dataset.fb) return; img.dataset.fb = 1; img.src = fb; };
  img.addEventListener('error', set, { once: true });
  if (img.complete && !img.naturalWidth) set();
  return new Promise(r => { if (img.complete && img.naturalWidth) r(); else img.addEventListener('load', r); setTimeout(r, 6000); });
}

/* =========================================================
   3D: рендерер, свет, камера
   ========================================================= */
const canvas = $('#scene');
let NOGL = false;
try { const t = document.createElement('canvas'); NOGL = !(t.getContext('webgl2') || t.getContext('webgl')); } catch (e) { NOGL = true; }

let renderer, scene, camera, sun;
const VIEW_H = 10; // видимая высота мира на плоскости z=0
const CAM_Z = 26;
if (!NOGL) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(2 * Math.atan(VIEW_H / 2 / CAM_Z) * 180 / Math.PI, innerWidth / innerHeight, .1, 200);
  camera.position.set(0, 0, CAM_Z);
  try { scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; } catch (e) { console.warn(e); }
  scene.environmentIntensity = .8;
  scene.add(new THREE.HemisphereLight('#ffffff', '#c9cee0', .7));
  sun = new THREE.DirectionalLight('#ffffff', 2.2);
  sun.position.set(6, 12, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 1, far: 60 });
  sun.shadow.bias = -.0005;
  scene.add(sun, sun.target);
} else document.documentElement.classList.add('nogl');

const halfW = () => VIEW_H / 2 * innerWidth / innerHeight;
// экранные доли (0..1) → мировые координаты на z=0
const toWorld = (fx, fy) => [(fx - .5) * 2 * halfW(), (.5 - fy) * VIEW_H];

/* --- процедурные модели-заглушки (колёса отдельно, чтобы крутились) --- */
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .45, metalness: .1, ...o });
function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; return m;
}
function wheel(r, w) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 32), M('#15161c', { roughness: .9 }));
  tire.rotation.x = Math.PI / 2; tire.castShadow = true;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * .55, r * .55, w + .02, 16), M('#c9ccd6', { metalness: .6, roughness: .3 }));
  hub.rotation.x = Math.PI / 2;
  // спицы, чтобы было видно вращение
  for (let i = 0; i < 3; i++) { const s = box(r * 1.05, r * .16, w + .04, M(C.accent)); s.rotation.z = i * Math.PI / 3; g.add(s); }
  g.add(tire, hub); g.userData.r = r; return g;
}
function makeTruck() {
  const t = new THREE.Group(), wheels = [];
  const glass = M('#1b2340', { roughness: .1, metalness: .4 });
  t.add(box(6, .35, 1.6, M('#23263a'), 0, .9, 0));
  t.add(box(1.7, 2, 2.1, M(C.blue), 2.1, 2.05, 0));
  t.add(box(.06, .8, 1.7, glass, 2.96, 2.45, 0));
  t.add(box(1, .7, .06, glass, 2.15, 2.45, 1.06), box(1, .7, .06, glass, 2.15, 2.45, -1.06));
  t.add(box(.2, .3, 2.2, M(C.accent), 3.0, 1.15, 0));
  const bed = new THREE.Group();
  bed.add(box(3.9, 1.7, 2.2, M('#f4f5fa'), 0, .85, 0));
  bed.add(box(3.92, .22, 2.22, M(C.blue), 0, 1.3, 0));
  bed.add(box(3.92, .1, 2.22, M(C.accent), 0, .45, 0));
  bed.position.set(-.85, 1.1, 0); t.add(bed);
  for (const [x, z] of [[2.1, 1], [2.1, -1], [-.5, 1], [-.5, -1], [-1.8, 1], [-1.8, -1]]) {
    const w = wheel(.6, .45); w.position.set(x, .6, z); t.add(w); wheels.push(w);
  }
  t.userData = { wheels, len: 6.2, bed };
  return t;
}
function makeLoader() {
  const t = new THREE.Group(), wheels = [];
  const glass = M('#1b2340', { roughness: .1, metalness: .4 });
  t.add(box(3.8, 1.3, 1.9, M(C.accent), -.3, 1.55, 0));
  t.add(box(1.6, 1.6, 1.7, M('#f4f5fa'), -.5, 3.0, 0));
  t.add(box(1.4, 1.2, 1.72, glass, -.4, 3.05, 0));
  t.add(box(1.8, .15, 1.9, M(C.ink), -.5, 3.86, 0));
  t.add(box(1, .9, 1.7, M(C.ink), -2.3, 1.7, 0));
  const arm = new THREE.Group(); arm.position.set(1.0, 2.0, 0);
  arm.add(box(2.8, .32, .3, M(C.ink), 1.3, 0, .75), box(2.8, .32, .3, M(C.ink), 1.3, 0, -.75));
  const bucket = new THREE.Group(); bucket.position.set(2.8, 0, 0);
  bucket.add(box(.15, 1.1, 2.2, M('#3a3d4c'), .6, -.2, 0), box(.9, .12, 2.2, M('#3a3d4c'), .2, -.75, 0));
  arm.add(bucket); t.add(arm);
  for (const [x, z] of [[1.0, 1], [1.0, -1], [-1.7, 1], [-1.7, -1]]) {
    const w = wheel(.85, .6); w.position.set(x, .85, z); t.add(w); wheels.push(w);
  }
  t.userData = { wheels, len: 6.4, arm, bucket };
  return t;
}

/* --- загрузка GLB от Дани; если файла нет, остаётся заглушка --- */
const gltf = new GLTFLoader(); gltf.setMeshoptDecoder(MeshoptDecoder);
const MODEL_FIX = { truck: { ry: 0 }, loader: { ry: 0 } }; // поворот, если модель смотрит не вдоль +X
// в артефакте .glb лежат как assets: пути приходят из <meta name="gitstroy-models">, в репо грузятся models/*.glb
let MODEL_URLS = {}; try { MODEL_URLS = JSON.parse(document.querySelector('meta[name="gitstroy-models"]')?.content || '{}'); } catch (e) { }
function loadGLB(name, len, onProgress) {
  return new Promise(res => {
    gltf.load(MODEL_URLS[name] || `models/${name}.glb`, g => { try {
      const root = g.scene, wrap = new THREE.Group();
      root.rotation.y = MODEL_FIX[name].ry;
      root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
      wrap.add(root);
      const box3 = new THREE.Box3().setFromObject(wrap), size = box3.getSize(new THREE.Vector3()), c = box3.getCenter(new THREE.Vector3());
      const s = len / Math.max(size.x, size.z);
      root.scale.setScalar(s); root.position.set(-c.x * s, -box3.min.y * s, -c.z * s);
      // колёса Wheel_*_L/R: начало координат в центре оси, вращение вокруг локальной Z
      const wheels = [], named = n => { let o = null; root.traverse(x => { if (!o && x.name === n) o = x; }); return o; };
      root.traverse(o => { if (/^Wheel_[A-Za-z]+_[A-Za-z]+_[LR]$/.test(o.name)) wheels.push(o); });
      wrap.updateMatrixWorld(true);
      for (const w of wheels) w.userData.r = new THREE.Box3().setFromObject(w).getSize(new THREE.Vector3()).y / 2 || .6;
      const arm = named('LiftArms'), bucket = named('Bucket'), bed = named('DumpBed');
      wrap.userData = { wheels, len, glb: true, arm, bucket, bed, arm0: arm ? arm.rotation.z : 0, bucket0: bucket ? bucket.rotation.z : 0 };
      res(wrap);
    } catch (e) { report('glb ' + name, e); res(null); } }, e => onProgress && e.total && onProgress(e.loaded / e.total), e => { report('glb ' + name, e); res(null); });
  });
}

/* --- состояние сцены: таймлайны пишут сюда, кадр только читает --- */
const S = {
  truckX: -.4, truckVis: 1, truckRy: -.42, truckScale: 1,
  loadX: 1.4, loadVis: 0, arm: -.35, loadRy: .5,
};
let truck, loaderM;
const shadowMat = () => new THREE.ShadowMaterial({ opacity: .18 });
function addObject(obj) {
  const g = new THREE.Group(); g.add(obj);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), shadowMat()); sh.rotation.x = -Math.PI / 2; sh.receiveShadow = true; sh.position.y = .01;
  g.add(sh); scene.add(g); g.userData = obj.userData; g.userData.prevX = null; g.userData.body = obj; return g;
}

function addModel(name, m, make) {
  if (m) { try { return addObject(m); } catch (e) { report('model ' + name, e); } }
  return addObject(make());
}
const roadEl = $('.road'), heavyEl = $('#heavy');
function place(g, fx, fy, widthFrac, ry, vis) {
  g.visible = vis > .01;
  if (!g.visible) { g.userData.prevX = null; return; }
  const [x, y] = toWorld(fx, fy);
  const s = Math.min(widthFrac * 2 * halfW() / g.userData.len, 1.15);
  g.scale.setScalar(s);
  g.position.set(x, y, 0);
  g.userData.body.rotation.y = ry;
  // колёса: поворот = пройденный путь / радиус
  if (g.userData.prevX != null) {
    const dx = (x - g.userData.prevX) / s / Math.cos(ry);
    for (const w of g.userData.wheels) w.rotation.z -= dx / w.userData.r;
  }
  g.userData.prevX = x;
}
let mouseX = 0, mouseY = 0;
addEventListener('pointermove', e => { mouseX = e.clientX / innerWidth - .5; mouseY = e.clientY / innerHeight - .5; });
function frame(time) {
  if (!truck) return;
  const H = innerHeight;
  // грузовик стоит на дороге героя и уезжает вместе с ней
  const rr = roadEl.getBoundingClientRect();
  const roadY = (rr.top + rr.height * .62) / H;
  const narrow = innerWidth < 760;
  place(truck, S.truckX, roadY, narrow ? .62 : .34, S.truckRy, S.truckVis * (roadY > -.2 ? 1 : 0));
  // лёгкая «подвеска» на ходу
  truck.userData.body.position.y = Math.sin(time * 14) * .012;
  // погрузчик привязан к секции «Техника»
  const hr = heavyEl.getBoundingClientRect();
  const groundY = (hr.top + hr.height * .74) / H;
  place(loaderM, S.loadX, groundY, narrow ? .6 : .36, S.loadRy, S.loadVis * (hr.bottom > 0 && hr.top < H ? 1 : 0));
  const lu = loaderM.userData;
  if (lu.arm) lu.arm.rotation.z = (lu.arm0 || 0) + S.arm;
  if (lu.bucket) lu.bucket.rotation.z = (lu.bucket0 || 0) - S.arm * .8;
  camera.position.x += (mouseX * .8 - camera.position.x) * .05;
  camera.position.y += (-mouseY * .5 - camera.position.y) * .05;
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
}

/* =========================================================
   UI: разбивка слов, счётчики, бегущая строка, магнит
   ========================================================= */
function splitWords() {
  $$('.split').forEach(el => {
    el.innerHTML = el.innerHTML.split(/(<br>)/).map(part => part === '<br>' ? part :
      part.trim().split(/\s+/).map(w => `<span class="w"><span>${w}</span></span>`).join(' ')).join('');
  });
}
const fmt = n => Math.round(n).toLocaleString('ru-RU');
function counters() {
  $$('[data-count]').forEach(el => {
    if (el.closest('.hero')) return;
    const to = +el.dataset.count, o = { v: 0 };
    ScrollTrigger.create({ trigger: el, start: 'top 88%', once: true,
      onEnter: () => gsap.to(o, { v: to, duration: 1.8, ease: 'power3.out', onUpdate: () => el.textContent = fmt(o.v) }) });
  });
}
function heroCounters() {
  $$('.hero [data-count]').forEach(el => { const o = { v: 0 }; gsap.to(o, { v: +el.dataset.count, duration: 2, ease: 'power3.out', delay: .6, onUpdate: () => el.textContent = fmt(o.v) }); });
}
function ticker() {
  const el = $('#ticker');
  const loop = gsap.to(el, { xPercent: -50, duration: 26, ease: 'none', repeat: -1 });
  gsap.ticker.add(() => {
    const v = lenis ? Math.abs(lenis.velocity) : 0;
    loop.timeScale(gsap.utils.interpolate(loop.timeScale(), 1 + Math.min(v * .15, 5), .1));
    gsap.set(el, { skewX: -Math.min(v * .25, 8) });
  });
}
function magnets() {
  $$('.magnet').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * .3, y: (e.clientY - r.top - r.height / 2) * .4, duration: .4 }); });
    b.addEventListener('pointerleave', () => gsap.to(b, { x: 0, y: 0, duration: .7, ease: 'elastic.out(1,.4)' }));
  });
}

/* =========================================================
   ВЫСОТКА: достройка скроллом + этажи
   ========================================================= */
let towerP = 0;
const stage = $('#towerStage'), imgBuild = $('#imgBuild'), imgDone = $('#imgDone'), floorsEl = $('#floors');
function floorData(n) {
  const flats = n === 1 ? 0 : n === FACADE.floors ? 2 : 4 + (n % 3 === 0 ? 1 : 0);
  const done = towerP >= (n - .5) / FACADE.floors;
  const st = done ? 3 : towerP >= (n - 4) / FACADE.floors ? 2 : towerP >= (n - 8) / FACADE.floors ? 1 : 0;
  return { flats, st, text: n === 1 ? `Лобби и коммерция · ${STAGES[st].toLowerCase()}` : `${flats} квартиры · ${48 + n * 3} м² средняя · ${STAGES[st].toLowerCase()}` };
}
function buildFloors() {
  floorsEl.innerHTML = '';
  for (let n = FACADE.floors; n >= 1; n--) {
    const b = document.createElement('button');
    b.className = 'floor'; b.dataset.n = n; b.setAttribute('role', 'listitem'); b.setAttribute('aria-label', `Этаж ${n}`);
    b.addEventListener('pointerenter', () => showFloor(n));
    b.addEventListener('focus', () => showFloor(n));
    b.addEventListener('click', () => openFloor(n, b));
    floorsEl.appendChild(b);
  }
  layoutFloors();
}
// картинка в object-fit: cover → пересчитываем, где на экране фасад
function layoutFloors() {
  const img = imgBuild, iw = img.naturalWidth || 1000, ih = img.naturalHeight || 1200;
  const W = stage.clientWidth, H = stage.clientHeight, s = Math.max(W / iw, H / ih);
  const ox = (W - iw * s) / 2, oy = (H - ih * s) / 2;
  const L = ox + FACADE.x0 * iw * s, R = ox + FACADE.x1 * iw * s;
  const T = oy + FACADE.top * ih * s, B = oy + FACADE.bottom * ih * s, fh = (B - T) / FACADE.floors;
  floorsEl.style.setProperty('--fl', L + 'px'); floorsEl.style.setProperty('--fw', (R - L) + 'px');
  $$('.floor', floorsEl).forEach(b => { const n = +b.dataset.n; b.style.top = (B - n * fh) + 'px'; b.style.height = fh + 'px'; });
}
function showFloor(n) {
  const d = floorData(n);
  $$('.floor').forEach(b => b.classList.toggle('is-on', +b.dataset.n === n));
  $('#floorInfo .floorinfo__n').textContent = n;
  $('#floorInfo .floorinfo__t').textContent = d.text;
}
function towerScroll() {
  ScrollTrigger.create({
    trigger: '#tower', start: 'top top', end: '+=160%', pin: '.tower__pin', scrub: true,
    onUpdate: s => {
      towerP = s.progress;
      imgDone.style.clipPath = `inset(${(1 - s.progress) * 100}% 0 0 0)`;
      $('#readyNum').textContent = Math.round(s.progress * 100);
    },
  });
}

/* --- окно этажа: «влёт» из полосы этажа на весь экран --- */
const fv = $('#floorView');
let fvFrom = null, fvStage = 0;
function setStage(i) {
  fvStage = i;
  $$('#fvImgs img').forEach((im, k) => im.classList.toggle('on', k === i));
  $$('#fvTabs button').forEach((b, k) => b.setAttribute('aria-selected', k === i));
  $('#fvStage').textContent = STAGES[i];
  gsap.fromTo('#fvImgs img.on', { scale: 1.08 }, { scale: 1, duration: 1.4, ease: 'expo.out' });
}
function openFloor(n, btn) {
  const r = btn.getBoundingClientRect();
  fvFrom = { t: r.top, r: innerWidth - r.right, b: innerHeight - r.bottom, l: r.left };
  $('#fvFloor').textContent = `Этаж ${n} · ЖК «Алатау Вью»`;
  fv.hidden = false; lenis && lenis.stop();
  setStage(floorData(n).st);
  const v = { t: fvFrom.t, r: fvFrom.r, b: fvFrom.b, l: fvFrom.l };
  const apply = () => { fv.style.setProperty('--ct', v.t + 'px'); fv.style.setProperty('--cr', v.r + 'px'); fv.style.setProperty('--cb', v.b + 'px'); fv.style.setProperty('--cl', v.l + 'px'); };
  apply();
  gsap.timeline()
    .to(v, { t: 0, r: 0, b: 0, l: 0, duration: REDUCED ? .01 : 1.1, ease: 'expo.inOut', onUpdate: apply })
    .fromTo('#fvImgs', { scale: 1.5 }, { scale: 1, duration: REDUCED ? .01 : 1.6, ease: 'expo.out' }, 0)
    .from('.floorview__ui > *', { y: 30, opacity: 0, stagger: .08, duration: .7, ease: 'power3.out', clearProps: 'all' }, .6);
  setTimeout(() => $('#fvClose').focus(), 50);
}
function closeFloor() {
  const v = { t: 0, r: 0, b: 0, l: 0 };
  const apply = () => { fv.style.setProperty('--ct', v.t + 'px'); fv.style.setProperty('--cr', v.r + 'px'); fv.style.setProperty('--cb', v.b + 'px'); fv.style.setProperty('--cl', v.l + 'px'); };
  gsap.timeline({ onComplete: () => { fv.hidden = true; lenis && lenis.start(); } })
    .to(v, { ...fvFrom, duration: REDUCED ? .01 : .8, ease: 'expo.inOut', onUpdate: apply })
    .to('#fvImgs', { scale: 1.4, duration: .8, ease: 'expo.inOut' }, 0);
}
function floorView() {
  const box = $('#fvImgs'), tabs = $('#fvTabs'), loads = [];
  STAGES.forEach((name, i) => {
    const im = new Image(); im.alt = `Этаж на стадии «${name}»`; im.src = `img/floor-${i + 1}.webp`;
    box.appendChild(im); loads.push(withFallback(im, roomSVG(i)));
    const b = document.createElement('button'); b.textContent = name; b.setAttribute('role', 'tab');
    b.addEventListener('click', () => setStage(i)); tabs.appendChild(b);
  });
  $('#fvClose').addEventListener('click', closeFloor);
  addEventListener('keydown', e => { if (!fv.hidden && e.key === 'Escape') closeFloor(); });
  return Promise.all(loads);
}

/* =========================================================
   ХОД СТРОЙКИ: счётчик дней
   ========================================================= */
function daysScroll() {
  const lis = $$('#stages li');
  ScrollTrigger.create({
    trigger: '#days', start: 'top top', end: '+=200%', pin: '.days__pin', scrub: true,
    onUpdate: s => {
      $('#dayNum').textContent = 1 + Math.round(s.progress * 411);
      $('#dayBar').style.width = s.progress * 100 + '%';
      lis.forEach(li => li.classList.toggle('on', s.progress >= +li.dataset.at));
    },
  });
}

/* =========================================================
   СЦЕНАРИЙ 3D ПО СКРОЛЛУ
   ========================================================= */
function scrollScenes() {
  // грузовик уезжает вправо, пока листаем героя
  gsap.timeline({ scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 1 } })
    .to(S, { truckX: 1.45, ease: 'power2.in' }, 0)
    .to(S, { truckRy: -.15, ease: 'none' }, 0);
  // погрузчик въезжает на полосу, поднимает ковш, разворачивается
  gsap.timeline({ scrollTrigger: { trigger: '#heavy', start: 'top 85%', end: 'bottom top', scrub: 1 } })
    .set(S, { loadVis: 1 }, 0)
    .fromTo(S, { loadX: 1.35 }, { loadX: .67, ease: 'power3.out', duration: .45 }, 0)
    .fromTo(S, { arm: -.35 }, { arm: .55, ease: 'power2.inOut', duration: .3 }, .35)
    .fromTo(S, { loadRy: .5 }, { loadRy: -.6, ease: 'none', duration: .65 }, .35);
  // крупные заголовки
  $$('.heavy__title, .cta__title').forEach(t => gsap.from($$('.w > span', t), { yPercent: 110, rotate: 4, stagger: .08, duration: 1.1, ease: 'power4.out', scrollTrigger: { trigger: t, start: 'top 80%' } }));
  gsap.from('.card', { y: 60, opacity: 0, stagger: .1, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.cards', start: 'top 85%' } });
  gsap.from('.foot__big', { yPercent: 40, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.foot', start: 'top bottom', end: 'bottom bottom', scrub: true } });
  gsap.to('.heavy__stripe', { xPercent: -30, ease: 'none', scrollTrigger: { trigger: '#heavy', start: 'top bottom', end: 'bottom top', scrub: true } });
  ScrollTrigger.create({ start: 40, onToggle: s => $('.top').classList.toggle('is-solid', s.isActive) });
}

function bindUI() {
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const el = $(a.getAttribute('href')); if (!el) return; e.preventDefault();
    lenis ? lenis.scrollTo(el, { duration: 1.6 }) : el.scrollIntoView({ behavior: 'smooth' });
  }));
  $('#form').addEventListener('submit', e => {
    e.preventDefault();
    let ok = true;
    $$('#form input').forEach(i => { const bad = i.name === 'phone' ? i.value.replace(/\D/g, '').length < 10 : !i.value.trim(); i.classList.toggle('err', bad); if (bad) ok = false; });
    if (ok) { $('#formOk').hidden = false; e.target.reset(); }
  });
}

/* =========================================================
   СТАРТ: лоадер (крюк опускает логотип в такт процентам)
   ========================================================= */
// видимый отчёт об ошибках: в артефакте нет доступа к консоли, ошибку видно на экране
const errs = [];
function report(where, e) {
  console.error(where, e); errs.push(`${where}: ${e && (e.message || e)}`.slice(0, 220));
  let box = document.getElementById('errbox');
  if (!box) { box = document.createElement('div'); box.id = 'errbox'; box.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:999;max-width:520px;background:#fff;color:#c00;border:2px solid #c00;border-radius:8px;padding:8px 10px;font:12px/1.4 monospace;white-space:pre-wrap'; document.body.appendChild(box); }
  box.textContent = 'Ошибка (пришли скрин Claude):\n' + errs.join('\n');
}
addEventListener('error', e => report('error', e.error || e.message));
addEventListener('unhandledrejection', e => report('promise', e.reason));
const safe = (name, fn) => { try { return fn(); } catch (e) { report(name, e); } };

let lenis = null;
async function init() {
  window.__gsReady = true;
  const num = $('#loaderNum'), bar = $('#loaderBar'), cable = $('.loader__cable');
  const prog = { v: 0 }, parts = { models: 0, imgs: 0, fonts: 0 };
  const drop = () => innerHeight * .5 - 90 - 110;
  const draw = () => { num.textContent = Math.round(prog.v); bar.style.width = prog.v + '%'; cable.style.height = Math.max(0, drop() * prog.v / 100) + 'px'; };
  const push = () => gsap.to(prog, { v: Math.round((parts.models * .6 + parts.imgs * .25 + parts.fonts * .15) * 100), duration: 1.2, overwrite: true, onUpdate: draw });
  draw();
  gsap.to(prog, { v: 8, duration: .5, onUpdate: draw });

  splitWords();
  const fontsP = Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]).then(() => { parts.fonts = 1; push(); });
  const imgsP = Promise.all([withFallback(imgBuild, towerSVG(false)), withFallback(imgDone, towerSVG(true)), floorView()]).then(() => { parts.imgs = 1; push(); });
  let modelsP = Promise.resolve();
  if (!NOGL) {
    const pr = { t: 0, l: 0 }, upd = () => { parts.models = (pr.t + pr.l) / 2; push(); };
    modelsP = Promise.all([
      loadGLB('truck', 7.8, p => { pr.t = p; upd(); }).then(m => { pr.t = 1; upd(); truck = addModel('truck', m, makeTruck); }),
      loadGLB('loader', 7.4, p => { pr.l = p; upd(); }).then(m => { pr.l = 1; upd(); loaderM = addModel('loader', m, makeLoader); }),
    ]);
  } else parts.models = 1;
  await Promise.race([Promise.all([fontsP, imgsP, modelsP]), new Promise(r => setTimeout(r, 20000))]);
  parts.models = parts.imgs = parts.fonts = 1; push();

  safe('floors', buildFloors); safe('ui', bindUI); safe('magnets', magnets);
  if (!REDUCED && window.Lenis) safe('lenis', () => {
    lenis = new window.Lenis({ lerp: .085, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  });
  safe('ticker', ticker); safe('counters', counters); safe('tower', towerScroll); safe('days', daysScroll);
  if (!NOGL && truck && loaderM) safe('3d', () => { scrollScenes(); renderer.compile(scene, camera); gsap.ticker.add(t => { try { frame(t); } catch (e) { if (!frame.failed) { frame.failed = 1; report('frame', e); } } }); });
  else safe('nogl', scrollScenesNoGL);
  safe('refresh', () => ScrollTrigger.refresh());

  await new Promise(r => setTimeout(r, 750));
  // интро: крюк отцепляет логотип и уходит вверх, экран уезжает, грузовик въезжает
  const tl = gsap.timeline();
  tl.to('.loader__cable', { height: 0, duration: .7, ease: 'power3.in' })
    .to('.loader__logo', { y: 30, duration: .7, ease: 'power3.in' }, 0)
    .to('#loader', { yPercent: -100, duration: 1, ease: 'expo.inOut', onComplete: () => $('#loader').remove() }, .45)
    .fromTo(S, { truckX: -.35 }, { truckX: innerWidth < 760 ? .5 : .72, duration: REDUCED ? .01 : 2.4, ease: 'expo.out' }, .7)
    .from('.hero .split .w > span', { yPercent: 115, rotate: 4, duration: 1.2, ease: 'power4.out', stagger: .08 }, .9)
    .from('.hero .eyebrow, .hero__lead, .hero__cta, .hero__stats, .top', { y: 24, opacity: 0, duration: 1, ease: 'power3.out', stagger: .07, clearProps: 'opacity,transform' }, 1.1)
    .add(heroCounters, 1.1);
}
function scrollScenesNoGL() {
  $$('.heavy__title, .cta__title').forEach(t => gsap.from($$('.w > span', t), { yPercent: 110, stagger: .08, duration: 1.1, ease: 'power4.out', scrollTrigger: { trigger: t, start: 'top 80%' } }));
  ScrollTrigger.create({ start: 40, onToggle: s => $('.top').classList.toggle('is-solid', s.isActive) });
}

let rT;
addEventListener('resize', () => {
  if (renderer) { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); }
  layoutFloors();
  clearTimeout(rT); rT = setTimeout(() => ScrollTrigger.refresh(), 250);
});
imgBuild.addEventListener('load', () => floorsEl.children.length && layoutFloors());

init().catch(e => { report('init', e); const l = $('#loader'); if (l) l.remove(); });
