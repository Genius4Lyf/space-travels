// Renderer, input, sound, particles and small helpers shared by every stage.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  return f;
}
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const touch = matchMedia('(pointer: coarse)').matches;

/* ---------- film look: lens flare, slight fringing, contrast, vignette, grain ---------- */
const FILM = {
  uniforms: { tDiffuse: { value: null }, sun: { value: new THREE.Vector2(0.5, 0.5) }, fv: { value: 0 }, t: { value: 0 }, asp: { value: 1 }, hurt: { value: 0 } },
  vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 sun;uniform float fv,t,asp,hurt;varying vec2 v;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float disc(vec2 p,float r){float l=length(p);return (1.-smoothstep(r*.72,r,l))*.6+(1.-smoothstep(r*.94,r,l))*smoothstep(r*.82,r*.94,l);}
  void main(){vec2 c=v-.5;float q=dot(c,c);vec2 o=c*q*(.006+hurt*.05);vec3 k=vec3(texture2D(tDiffuse,v-o).r,texture2D(tDiffuse,v).g,texture2D(tDiffuse,v+o).b);
  if(fv>.001){vec2 A=vec2(asp,1.),p=(v-sun)*A;float d=length(p),a=atan(p.y,p.x+1e-5);
    k+=fv*(vec3(.42,.62,1.)*exp(-abs(p.y)*70.)*exp(-abs(p.x)*1.5)*.5+vec3(1.,.84,.62)*exp(-d*4.2)*.3+vec3(1.,.93,.82)*exp(-d*13.)*(.5+.2*sin(a*9.)*sin(a*14.+1.)));
    vec2 e=vec2(.5)-sun;for(int i=0;i<6;i++){float f=float(i);vec2 g=(v-(sun+e*(.55+f*.37)))*A;float r=.018+.034*fract(f*.61+.2)+f*.006;k+=fv*disc(g,r)*(.5+.5*cos(vec3(0.,2.1,4.2)+f*1.9))*.05;}}
  k=clamp(k,0.,1.);k=mix(k,k*k*(3.-2.*k),.22);float l=dot(k,vec3(.3,.59,.11));k+=mix(vec3(-.004,.001,.012),vec3(.012,.004,-.012),smoothstep(.1,.8,l));
  k*=1.-q*.78;k=mix(k,vec3(l*1.1,l*.25,l*.18),hurt*q*1.6);k+=(h(v*vec2(1711.,911.)+fract(t*7.))-.5)*.026*(1.-l*.6);gl_FragColor=vec4(k,1.);}`
};
/* ---------- graphics ---------- */
export class Gfx {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxDpr = Math.min(devicePixelRatio || 1, touch ? 1.75 : 2);
    this.dpr = this.maxDpr;
    this.bloomOn = true;
    const pm = new THREE.PMREMGenerator(r);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: touch ? 2 : 4 });
    this.composer = new EffectComposer(r, rt);
    this.pass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.65, 0.95);
    // One bad pixel would blur into a black block, so clean the input to the glow.
    const hp = this.bloom.materialHighPassFilter; hp.fragmentShader = hp.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); if (!(texel.r < 1e3 && texel.g < 1e3 && texel.b < 1e3 && texel.r > -1. && texel.g > -1. && texel.b > -1.)) texel = vec4(0.,0.,0.,1.); texel = min(texel, vec4(14.));');
    this.composer.addPass(this.pass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.film = new ShaderPass(FILM); this.composer.addPass(this.film); this.fv = 0; this.hurt = 0; this.v3 = new THREE.Vector3(); this.quality = 'auto';
    this.slow = 0; this.shakeAmt = 0;
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  resize() { this.size(Math.max(1, innerWidth), Math.max(1, innerHeight)); }
  size(w, h) {
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(this.w, this.h, false);
    this.composer.setPixelRatio(this.dpr); this.composer.setSize(this.w, this.h);
  }
  // Widen the view on tall phones so the sides are not cut off.
  frame(cam, fov) {
    const asp = this.w / this.h;
    const k = asp < 1 ? Math.pow(1 / asp, 0.45) : 1;
    const f = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * k) * 180 / Math.PI;
    if (Math.abs(cam.aspect - asp) > 1e-4 || Math.abs(cam.fov - f) > 1e-3) { cam.aspect = asp; cam.fov = f; cam.updateProjectionMatrix(); }
  }
  setQuality(q) { this.quality = q; this.slow = 0; this.dpr = this.maxDpr * ({ low: 0.55, medium: 0.8 }[q] || 1); this.bloomOn = q !== 'low'; this.resize(); }
  // How much of the sun the lens can see: on screen, in front, and not behind a planet.
  sunlight(scene, cam, dt) {
    const u = scene.userData, f = this.film.uniforms; let want = 0;
    if (u.sun) {
      const p = this.v3.copy(u.sun).multiplyScalar(9000).add(cam.position), a = p.clone().sub(cam.position).normalize(), fw = cam.getWorldDirection(new THREE.Vector3()); p.project(cam);
      if (a.dot(fw) > 0.15) {
        want = Math.min(1, clamp(1.35 - Math.max(Math.abs(p.x), Math.abs(p.y))) * 1.6) * (u.flare ?? 1); f.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
        for (const o of u.occ || []) { if (!o.visible) continue; const c = o.getWorldPosition(new THREE.Vector3()).sub(cam.position), b = c.dot(a), R = o.userData.R * o.scale.x; if (b > 0) want *= smooth(R * 0.997, R * 1.012, Math.sqrt(Math.max(0, c.lengthSq() - b * b))); }
        want *= u.vis ?? 1;
      }
    }
    this.fv = damp(this.fv, want, 14, dt); f.fv.value = this.fv; this.hurt = damp(this.hurt, 0, 2.6, dt); f.hurt.value = this.hurt; f.t.value = (f.t.value + dt) % 10; f.asp.value = this.w / this.h;
  }
  shake(a) { if (this.still) return; if (!calm) this.shakeAmt = Math.max(this.shakeAmt, a); }
  render(scene, cam, dt) {
    // Drop resolution, then glow, when a device cannot keep up.
    if (this.quality !== 'auto') this.slow = 0; else if (dt > 0.026) this.slow += dt; else this.slow = Math.max(0, this.slow - dt * 0.7);
    if (this.slow > 1.6) {
      this.slow = 0;
      if (this.dpr > 0.75) { this.dpr = Math.max(0.7, this.dpr * 0.8); this.resize(); } else this.bloomOn = false;
    }
    this.draw(scene, cam, dt);
  }
  // Take a picture of any size, whatever the screen or the quality setting, and return it as a canvas.
  snap(scene, cam, w, h, setup) {
    const b = this.bloomOn, d = this.dpr, sh = this.shakeAmt, c = Object.assign(document.createElement('canvas'), { width: w, height: h }); this.bloomOn = true; this.shakeAmt = 0; this.dpr = 1; this.size(w, h); setup(); this.draw(scene, cam, 1); c.getContext('2d').drawImage(this.renderer.domElement, 0, 0, w, h);
    this.bloomOn = b; this.dpr = d; this.shakeAmt = sh; this.resize(); return c;
  }
  draw(scene, cam, dt) {
    let ox = 0, oy = 0;
    if (this.shakeAmt > 0.001) {
      ox = (Math.random() - 0.5) * this.shakeAmt; oy = (Math.random() - 0.5) * this.shakeAmt;
      cam.rotateX(oy * 0.03); cam.rotateY(ox * 0.03);
      this.shakeAmt *= Math.exp(-4 * dt);
    }
    if (this.bloomOn) { this.pass.scene = scene; this.pass.camera = cam; this.sunlight(scene, cam, Math.max(dt, 0.001)); this.composer.render(dt); }
    else this.renderer.render(scene, cam);
  }
}

/* ---------- textures ---------- */
const SRGB = ['earth', 'night', 'moon', 'mars', 'europa', 'titan', 'jupiter', 'coast', 'soil', 'puff', 'galaxy'];
export const T = {}, G = {};
export async function loadTextures(onStep) {
  const names = ['earth.jpg', 'night.jpg', 'water.jpg', 'clouds.jpg', 'moon.jpg', 'mars.jpg', 'europa.jpg', 'titan.jpg', 'jupiter.jpg', 'coast.jpg', 'soil.jpg', 'soil_n.jpg', 'ice_n.jpg', 'puff.png', 'galaxy.jpg', 'elev.jpg', 'noise.jpg', 'suit_b.jpg'], mdl = ['saturn', 'tower', 'lm', 'csm', 'iss', 'suit', 'vab'], all = names.length + mdl.length;
  let n = 0; const gl = new GLTFLoader(), models = Promise.all(mdl.map(k => fetch('mdl/' + k + '.json').then(r => { if (!r.ok) throw new Error('mdl/' + k + ' ' + r.status); return r.json(); }).then(j => gl.parseAsync(Uint8Array.from(atob(j.data), c => c.charCodeAt(0)).buffer, '')).then(g => { G[k] = g.scene; g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.geometry.userData.keep = true; } }); onStep(++n / all); })));
  await Promise.all(names.map(f => new THREE.TextureLoader().loadAsync('tex/' + f).then(t => {
    const k = f.split('.')[0];
    if (SRGB.includes(k)) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (/soil|ice_n|noise|suit_b/.test(k)) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (k === 'coast') t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    if (k === 'clouds') t.wrapS = THREE.RepeatWrapping;
    T[k] = t; onStep(++n / all);
  })));
  await models;
  T.glow = canvasTex(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.55)');
    r.addColorStop(0.5, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
}
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function glow(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(size); return s;
}

/* ---------- billboards: smoke, dust, sparks, clouds ---------- */
export class Puffs extends THREE.Mesh {
  constructor(n, { add = false, map = T.puff } = {}) {
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1);
    g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
    const at = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    const A = at('iPos', 3), B = at('iPar', 3), C = at('iCol', 3);
    super(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { m: { value: map } },
      vertexShader: `attribute vec3 iPos,iPar,iCol;varying vec2 u;varying vec4 c;
        void main(){u=uv;c=vec4(iCol,iPar.z);float s=sin(iPar.y),k=cos(iPar.y);
        vec4 v=modelViewMatrix*vec4(iPos,1.);v.xy+=mat2(k,s,-s,k)*position.xy*iPar.x;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `uniform sampler2D m;varying vec2 u;varying vec4 c;
        void main(){vec4 t=texture2D(m,u);gl_FragColor=vec4(t.rgb*c.rgb,t.a*c.a);if(gl_FragColor.a<.004)discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`
    }));
    this.frustumCulled = false; this.n = n; this.i = 0; this.A = A; this.B = B; this.C = C;
    this.p = Array.from({ length: n }, () => ({ life: 0 }));
  }
  emit(x, y, z, vx, vy, vz, size, grow, life, alpha, r, g, b, drag = 0, hold = false) {
    const k = this.i; this.i = (k + 1) % this.n;
    Object.assign(this.p[k], { vx, vy, vz, size, grow, life, max: life, alpha, drag, hold, spin: (Math.random() - 0.5) * 0.5 });
    this.A.setXYZ(k, x, y, z); this.B.setXYZ(k, size, Math.random() * 6.28, 0); this.C.setXYZ(k, r, g, b);
    this.C.needsUpdate = true;
  }
  update(dt, dy = 0) {
    const a = this.A.array, b = this.B.array;
    for (let i = 0; i < this.n; i++) {
      const q = this.p[i]; if (q.life <= 0) { b[i * 3] = 0; continue; }
      if (!q.hold) q.life -= dt;
      const d = Math.exp(-q.drag * dt); q.vx *= d; q.vy *= d; q.vz *= d;
      a[i * 3] += q.vx * dt; a[i * 3 + 1] += q.vy * dt + dy; a[i * 3 + 2] += q.vz * dt;
      q.size += q.grow * dt; const t = q.hold ? 0.5 : q.life / q.max;
      b[i * 3] = q.size; b[i * 3 + 1] += q.spin * dt;
      b[i * 3 + 2] = q.alpha * Math.min(1, (1 - t) * 8) * Math.min(1, t * 1.6);
    }
    this.A.needsUpdate = this.B.needsUpdate = true;
  }
}
/* ---------- streaks: wind and speed ---------- */
export class Streaks extends THREE.LineSegments {
  constructor(n, box, color, opacity) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    super(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    this.frustumCulled = false; this.n = n; this.box = box;
    this.q = Array.from({ length: n }, () => new THREE.Vector3((Math.random() - 0.5) * box.x, (Math.random() - 0.5) * box.y, (Math.random() - 0.5) * box.z));
  }
  update(c, v, len, dt) {
    const a = this.geometry.attributes.position.array, b = this.box;
    const wrap = (p, m, s) => { let d = p - m; d -= Math.round(d / s) * s; return m + d; };
    this.q.forEach((p, i) => {
      p.addScaledVector(v, dt); p.set(wrap(p.x, c.x, b.x), wrap(p.y, c.y, b.y), wrap(p.z, c.z, b.z));
      a.set([p.x, p.y, p.z, p.x - v.x * len, p.y - v.y * len, p.z - v.z * len], i * 6);
    });
    this.geometry.attributes.position.needsUpdate = true;
  }
}
export function freeScene(scene) {
  scene.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); if (o.isDirectionalLight && o.shadow.map) o.shadow.map.dispose(); });
}

/* ---------- input ---------- */
export function pads() { try { return [...navigator.getGamepads()].filter(g => g && g.connected); } catch { return []; } }
export class Input {
  constructor() {
    this.x = 0; this.y = 0; this.a = false; this.lx = 0; this.ly = 0; this.keys = {}; this.stick = { x: 0, y: 0 }; this.btn = false; this.on = false; this.taps = 0;
    const game = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft'];
    addEventListener('keydown', e => { if (!this.on || !game.includes(e.code)) return; e.preventDefault(); if (!this.keys[e.code] && e.code === 'Space') this.taps++; this.keys[e.code] = true; });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; this.btn = false; });
    const zone = document.getElementById('stick'), nub = document.getElementById('nub'), pad = document.getElementById('pad');
    let id = null, ox = 0, oy = 0;
    zone.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      id = e.pointerId; ox = e.clientX; oy = e.clientY; zone.setPointerCapture(id);
      pad.style.left = ox + 'px'; pad.style.top = oy + 'px'; pad.classList.add('live'); e.preventDefault();
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      let dx = (e.clientX - ox) / 52, dy = (e.clientY - oy) / 52; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      this.stick.x = dx; this.stick.y = -dy; nub.style.transform = `translate(${dx * 42}px,${dy * 42}px)`;
    });
    const end = e => { if (e.pointerId !== id) return; id = null; this.stick.x = this.stick.y = 0; nub.style.transform = ''; pad.classList.remove('live'); pad.style.left = pad.style.top = ''; };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    const act = document.getElementById('act');
    act.addEventListener('pointerdown', e => { e.preventDefault(); this.btn = true; this.taps++; act.setPointerCapture(e.pointerId); });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) act.addEventListener(k, () => { this.btn = false; });
    // Drag anywhere else to look around.
    const look = document.getElementById('look'); let lid = null, px = 0, py = 0;
    look.addEventListener('pointerdown', e => { lid = e.pointerId; px = e.clientX; py = e.clientY; look.setPointerCapture(lid); });
    look.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; this.lx += e.clientX - px; this.ly += e.clientY - py; px = e.clientX; py = e.clientY; });
    for (const k of ['pointerup', 'pointercancel']) look.addEventListener(k, () => { lid = null; });
  }
  poll() {
    const k = this.keys, d = (a, b) => (k[a] || k[b] ? 1 : 0);
    this.x = clamp(this.stick.x + d('ArrowRight', 'KeyD') - d('ArrowLeft', 'KeyA'), -1, 1);
    this.y = clamp(this.stick.y + d('ArrowUp', 'KeyW') - d('ArrowDown', 'KeyS'), -1, 1);
    this.a = this.btn || !!k.Space;
    if (this.invert) this.y = -this.y;
    const g = pads()[0];
    if (g) { const z = v => Math.abs(v || 0) < 0.14 ? 0 : v; this.x = clamp(this.x + z(g.axes[0]), -1, 1); this.y = clamp(this.y - z(g.axes[1]) * (this.invert ? -1 : 1), -1, 1); this.lx += z(g.axes[2]) * 9; this.ly += z(g.axes[3]) * 7; const b = g.buttons[0]?.pressed || g.buttons[7]?.pressed; if (b && !this.gb) this.taps++; this.gb = b; this.a = this.a || !!b; }
    if (this.bot) this.bot(this);
  }
  tap() { if (this.taps > 0) { this.taps = 0; return true; } return false; }
  drag() { const r = [this.lx, this.ly]; this.lx = this.ly = 0; return r; }
  clear() { this.taps = 0; this.lx = this.ly = 0; this.btn = false; this.keys = {}; }
}

/* ---------- sound and score, all synthesised ---------- */
const CH = [[45, 52, 57, 60, 64, 71], [41, 48, 57, 60, 64, 67], [48, 55, 60, 64, 67, 74], [43, 50, 59, 62, 67, 69]], hz = n => 440 * Math.pow(2, (n - 69) / 12);
export class Sound {
  constructor() { this.vm = 0.8; this.vs = 0.9; this.m = 0.2; this.mt = 0.2; this.step = 0; }
  start() {
    if (this.c) { if (this.c.state !== 'running') this.c.resume().catch(() => {}); return; }
    try {
      const c = this.c = new (window.AudioContext || window.webkitAudioContext)(), N = v => { const g = c.createGain(); g.gain.value = v; return g; };
      const cp = c.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; cp.connect(c.destination); this.out = N(this.vs * 0.8); this.mus = N(this.vm * 0.5); this.out.connect(cp); this.mus.connect(cp);
      const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.96 + (Math.random() * 2 - 1) * 0.12; d[i] = l * 2.2; } this.noise = b;
      // A large hall for the score and the radio
      const ir = c.createBuffer(2, c.sampleRate * 3.4, c.sampleRate); for (let k = 0; k < 2; k++) { const e = ir.getChannelData(k); for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / e.length, 2.7); }
      this.hall = c.createConvolver(); this.hall.buffer = ir; this.hall.connect(N(0.55)).connect(this.mus); this.hs = c.createConvolver(); this.hs.buffer = ir; this.hs.connect(N(0.16)).connect(this.out);
      const mk = (type, f) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const q = c.createBiquadFilter(); q.type = type; q.frequency.value = f; const g = N(0); s.connect(q).connect(g).connect(this.out); s.start(); return { q, g }; };
      this.eng = mk('lowpass', 300); this.sub = mk('lowpass', 70); this.air = mk('bandpass', 700); this.next = c.currentTime + 0.1;
    } catch { this.c = null; }
  }
  vol(m, s) { this.vm = m; this.vs = s; if (this.c) { const t = this.c.currentTime; this.mus.gain.setTargetAtTime(m * 0.5, t, 0.05); this.out.gain.setTargetAtTime(s * 0.8, t, 0.05); } }
  // Mood 0 is weightless calm; 1 is everything going wrong at once.
  mood(m) { this.mt = m; }
  tick(dt) {
    if (!this.c || this.c.state !== 'running') return; this.m += (this.mt - this.m) * Math.min(1, dt * 0.8); const c = this.c, S = 0.27; if (this.next < c.currentTime - 1) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.35) {
      const i = this.step++, t = this.next, ch = CH[Math.floor(i / 16) % 4], m = this.m; this.next += S;
      if (i % 16 === 0) ch.slice(0, 5).forEach((n, k) => this.pad(hz(n + (k ? 0 : -12)), t, S * 17.5, 0.05 + m * 0.03, 380 + m * 1500));
      if (m > 0.28) { const n = ch[[2, 4, 3, 5, 4, 3, 5, 2][i % 8]] + 12; this.pluck(hz(n), t, 0.05 * clamp((m - 0.28) * 2.4), 0.9); if (m > 0.6 && i % 2) this.pluck(hz(n + 12), t, 0.02, 0.4); }
      if (m > 0.45 && i % 4 === 0) this.thud(t, 0.34 * clamp((m - 0.45) * 2.6));
      if (m > 0.62 && i % 2 === 0) this.pad(hz(ch[0] - 12), t, S * 1.6, 0.1 * (m - 0.4), 320);
      if (m > 0.78) this.hat(t, i % 4 === 2 ? 0.05 : 0.022);
    }
  }
  pad(f, t, d, v, cut) { const c = this.c, g = c.createGain(), q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(cut * 0.5, t); q.frequency.linearRampToValueAtTime(cut, t + d * 0.45); q.frequency.linearRampToValueAtTime(cut * 0.45, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(1.6, d * 0.3)); g.gain.linearRampToValueAtTime(0, t + d + 0.7); q.connect(g); g.connect(this.mus); g.connect(this.hall); for (const x of [-5, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = x; o.connect(q); o.start(t); o.stop(t + d + 0.8); } }
  pluck(f, t, v, d) { if (v < 0.002) return; const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d); o.connect(g); g.connect(this.mus); g.connect(this.hall); o.start(t); o.stop(t + d); }
  thud(t, v) { if (v < 0.002) return; const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(36, t + 0.28); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); o.connect(g); g.connect(this.mus); g.connect(this.hall); o.start(t); o.stop(t + 0.52); }
  hat(t, v) { const c = this.c, s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; q.type = 'highpass'; q.frequency.value = 6500; g.gain.setValueAtTime(v * 6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06); s.connect(q).connect(g).connect(this.mus); s.start(t, Math.random() * 2); s.stop(t + 0.07); }
  level(n, v, f) { if (!this.c || n === 'pad') return; const e = this[n], t = this.c.currentTime; e.g.gain.setTargetAtTime(v, t, 0.08); if (f) e.q.frequency.setTargetAtTime(f, t, 0.1); if (n === 'eng') this.sub.g.gain.setTargetAtTime(v * 2.2, t, 0.1); }
  quiet() { this.level('eng', 0); this.level('air', 0); }
  beep(f = 660, d = 0.12, v = 0.12, type = 'sine', to) {
    if (!this.c) return; const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = type; o.frequency.value = f; if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(this.out); g.connect(this.hs); o.start(); o.stop(t + d + 0.02);
  }
  // The tones that opened and closed each Apollo radio call: 2525 Hz and 2475 Hz.
  radio(on) { this.beep(on ? 2525 : 2475, 0.2, 0.022); }
  move() { this.beep(1250, 0.045, 0.03, 'triangle'); }
  pick() { this.beep(420, 0.12, 0.09, 'triangle', 840); this.beep(1680, 0.3, 0.03); }
  good(n = 0) { const f = Math.pow(1.0595, [0, 2, 4, 7, 9, 12, 14, 16, 19][Math.min(n, 8)]); this.beep(520 * f, 0.3, 0.09); this.beep(1040 * f, 0.4, 0.035); }
  bad() { this.beep(170, 0.3, 0.13, 'square', 70); }
  boom(v = 0.8, f = 420) {
    if (!this.c) return; const c = this.c, s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; q.type = 'lowpass'; q.frequency.setValueAtTime(f, t); q.frequency.exponentialRampToValueAtTime(50, t + 1.2);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.6); s.connect(q).connect(g); g.connect(this.out); g.connect(this.hs); s.start(0, Math.random()); s.stop(t + 1.7);
    if (v > 0.3) { const o = c.createOscillator(), h = c.createGain(); o.frequency.setValueAtTime(80, t); o.frequency.exponentialRampToValueAtTime(26, t + 0.9); h.gain.setValueAtTime(v * 0.6, t); h.gain.exponentialRampToValueAtTime(0.001, t + 1); o.connect(h).connect(this.out); o.start(); o.stop(t + 1.02); }
  }
}
