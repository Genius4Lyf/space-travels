// Everything you can see that is not terrain: planets, stars, spacecraft, astronaut.
import * as THREE from 'three';
import { T, G, canvasTex, glow, rng, clamp, smooth } from './core.js';

export const LIVERIES = [
  { id: 'flight', name: 'Flight test', body: '#eef0f2', a: '#ff5b2e', b: '#1b2430', need: 0 },
  { id: 'tide', name: 'High tide', body: '#eaf4f6', a: '#0f7f9c', b: '#12313d', need: 3 },
  { id: 'savanna', name: 'Savanna', body: '#f4ead6', a: '#2f7d4f', b: '#3a2a1c', need: 7 },
  { id: 'eclipse', name: 'Eclipse', body: '#23262b', a: '#f1efe9', b: '#c9392c', need: 14 },
  { id: 'chrome', name: 'Bare metal', body: '#c9ced4', a: '#7a828c', b: '#20242a', need: 30, metal: 0.95 }
];
const std = (color, roughness = 0.5, metalness = 0.1, x = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...x });
const M = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const cyl = (a, b, h, s = 32, open = false) => new THREE.CylinderGeometry(a, b, h, s, 1, open);
function strut(a, b, r, mat) { const d = b.clone().sub(a), m = M(cyl(r, r, d.length(), 8), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; }

/* ---------- planets ---------- */
export function planet(name, radius, sunDir, seg = 96) {
  const earth = name === 'earth';
  const air = { earth: [0.32, 0.6, 1.0, 1], mars: [0.95, 0.6, 0.4, 0.35], titan: [1.0, 0.68, 0.3, 0.8], jupiter: [0.9, 0.75, 0.6, 0.12] }[name];
  const g = new THREE.Group();
  const u = { map: { value: T[name] }, night: { value: T.night }, water: { value: T.water }, clouds: { value: T.clouds }, sun: { value: sunDir }, air: { value: new THREE.Vector4(...(air || [0, 0, 0, 0])) }, t: { value: 0 }, gain: { value: { moon: 1.5, europa: 1.15 }[name] || 1.45 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, defines: earth ? { EARTH: 1 } : {},
    vertexShader: `varying vec2 v;varying vec3 n,w;void main(){v=uv;n=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `uniform sampler2D map,night,water,clouds;uniform vec3 sun;uniform vec4 air;uniform float t,gain;varying vec2 v;varying vec3 n,w;
    void main(){vec3 N=normalize(n),V=normalize(cameraPosition-w);float d=dot(N,sun);vec3 c=texture2D(map,v).rgb*gain;
    vec3 o=c*(max(d,0.)*1.25+.006);
    #ifdef EARTH
      float day=smoothstep(-.1,.22,d);vec2 cu=vec2(v.x+t*.0012,v.y);float cl=texture2D(clouds,cu).r;
      float sh=texture2D(clouds,cu+vec2(.0022,.0012)).r;o*=1.-sh*.45;
      vec3 H=normalize(sun+V);o+=vec3(1.,.93,.8)*pow(clamp(dot(N,H),0.,1.),70.)*texture2D(water,v).r*.75*day;
      vec3 ni=max(texture2D(night,v).rgb,0.);float ct=clamp(ni.r*1.3-ni.b*.72-.012,0.,1.);o+=vec3(1.,.72,.38)*ct*3.4*(1.-day)*(1.-cl*.8);
      o=mix(o,vec3(1.,.99,.97)*(max(d,0.)*1.25+.01),cl*.92);
      o+=vec3(.9,.35,.12)*exp(-(d-.03)*(d-.03)*204.)*.09;
    #endif
    float f=pow(clamp(1.-dot(N,V),0.,1.),3.);o=mix(o,air.rgb*(smoothstep(-.2,.5,d)*1.1),f*air.a*.62);
    gl_FragColor=vec4(o,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, seg, seg / 2), mat); g.add(ball);
  if (air && air[3] > 0.3) {
    const k = earth ? 1.022 : 1.03;
    const halo = new THREE.Mesh(new THREE.SphereGeometry(radius * k, seg, seg / 2), new THREE.ShaderMaterial({
      uniforms: { sun: u.sun, air: u.air, R: { value: radius }, K: { value: k } }, transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: `varying vec3 w,c;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;c=modelMatrix[3].xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: `uniform vec3 sun;uniform vec4 air;uniform float R,K;varying vec3 w,c;
      void main(){vec3 r=normalize(w-cameraPosition),q=c-cameraPosition;float b=dot(q,r);vec3 p=cameraPosition+r*b;float h=(length(p-c)/R-1.)/(K-1.);
      vec3 N=normalize(p-c);float s=smoothstep(-.25,.35,dot(N,sun));float a=pow(clamp(1.-h,0.,1.),2.4)*s;
      gl_FragColor=vec4(mix(air.rgb,vec3(.75,.9,1.),pow(clamp(1.-h,0.,1.),6.)*.5)*a*1.5*air.a,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
    })); g.add(halo);
  }
  g.userData.R = radius; g.ball = ball; g.tick = dt => { u.t.value += dt; };
  return g;
}
export function stars(n = 5000, radius = 15000) {
  const r = rng(4), p = [], c = [], s = [], v = new THREE.Vector3(), ax = new THREE.Vector3(0.45, 0.8, 0.4).normalize();
  for (let i = 0; i < n; i++) {
    do v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
    v.normalize(); const band = i > n * 0.4; if (band) { const d = v.dot(ax); v.addScaledVector(ax, -d * (0.82 + r() * 0.17)).normalize(); }
    v.multiplyScalar(radius); p.push(v.x, v.y, v.z);
    const m = Math.pow(r(), 7), t = r(), b = (band ? 0.16 : 0.32) + m * 1.6; c.push(b * (0.8 + t * 0.35), b * 0.95, b * (1.25 - t * 0.4)); s.push(1.1 + m * 2.6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('col', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('sz', new THREE.Float32BufferAttribute(s, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { o: { value: 1 }, hz: { value: new THREE.Vector4(0, 1, 0, -2) }, k: { value: Math.min(devicePixelRatio || 1, 2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 col;attribute float sz;uniform float k;uniform vec4 hz;varying vec3 c;void main(){c=col;gl_PointSize=sz*k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);if(dot(normalize(mat3(modelMatrix)*position),hz.xyz)<hz.w)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader: `uniform float o;varying vec3 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c*smoothstep(.5,.1,d)*o,1.);}`
  }));
  m.frustumCulled = false; m.renderOrder = -9;
  const mw = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.02, 48, 32), new THREE.MeshBasicMaterial({ map: T.galaxy, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, color: 0x9a9a9a }));
  mw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax); mw.renderOrder = -10; m.add(mw); m.mw = mw; m.onBeforeRender = () => { mw.material.opacity = m.material.uniforms.o.value; }; return m;
}
export function sunSprite(dir, dist, size = 1) {
  const g = new THREE.Group(); g.add(glow(0xfff1d8, 3200 * size, 0.55), glow(0xffffff, 900 * size, 1)); g.position.copy(dir).multiplyScalar(dist); return g;
}
/* Sky dome: colour at top, colour at horizon, sun haze. */
export function sky(top, hor, sunDir, haze = 0.6) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, transparent: true, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(hor) }, sun: { value: sunDir }, haze: { value: haze }, o: { value: 1 }, dip: { value: 0 } },
    vertexShader: `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform vec3 top,hor,sun;uniform float haze,o,dip;varying vec3 d;void main(){vec3 n=normalize(d);float h=clamp(n.y+dip,0.,1.);
    float k=pow(1.-h,3.2);vec3 c=mix(top,hor,k);float s=max(dot(n,sun),0.);c=mix(c,vec3(1.05,.76,.45),pow(s,3.)*k*.62*haze);c+=vec3(1.,.84,.6)*(pow(s,9.)*.2+pow(s,260.)*2.4)*haze;gl_FragColor=vec4(c,o);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`
  }));
  m.renderOrder = -10; m.frustumCulled = false; return m;
}

/* ---------- engine flame: points down -y from the origin ---------- */
export function flame(r, len, hot = 0xffc27a, tip = 0xff5a1c) {
  const geo = new THREE.CylinderGeometry(r, r * 0.25, 1, 20, 14, true); geo.translate(0, -0.5, 0);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, p: { value: 1 }, a: { value: new THREE.Color(hot) }, b: { value: new THREE.Color(tip) } },
    vertexShader: `uniform float t,p;varying float y;varying vec3 n,e;void main(){y=clamp(-position.y,0.,1.);vec3 q=position;float w=1.+sin(y*22.-t*46.)*.07*y+y*(1.-y)*1.4;q.xz*=w;
      vec4 v=modelViewMatrix*vec4(q,1.);n=normalize(normalMatrix*vec3(normal.x,0.,normal.z));e=normalize(-v.xyz);gl_Position=projectionMatrix*v;}`,
    fragmentShader: `uniform float t,p;uniform vec3 a,b;varying float y;varying vec3 n,e;void main(){float y1=clamp(y,0.,1.);float f=pow(clamp(abs(dot(normalize(n+vec3(1e-5)),e)),0.,1.),1.6);
      float k=pow(1.-y1,1.4)*(.86+.14*sin(y*40.-t*60.));vec3 c=mix(b,a,pow(1.-y1,2.));c=mix(c,vec3(1.),pow(1.-y1,7.)*.8);gl_FragColor=vec4(c*2.6,k*f*p);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
  }));
  m.frustumCulled = false; m.scale.set(1, len, 1); m.len = len;
  const s = glow(hot, r * 9, 0.7); m.spark = s;
  m.set = (p, dt) => { m.visible = p > 0.02; m.material.uniforms.p.value = Math.min(1, p * 1.2); m.material.uniforms.t.value += dt; m.scale.y = len * (0.35 + 0.65 * p) * (0.94 + Math.random() * 0.12); s.material.opacity = p * 0.75; s.visible = m.visible; };
  return m;
}
const bell = (r, mat) => { const p = []; for (let i = 0; i <= 10; i++) { const t = i / 10; p.push(new THREE.Vector2(r * (0.32 + 0.68 * Math.pow(t, 0.6)), -t * r * 1.7)); } const m = M(new THREE.LatheGeometry(p, 24), mat); m.material.side = THREE.DoubleSide; return m; };

/* ---------- copies of NASA's public models, with our own finishes ---------- */
function model(key, mats) { const g = G[key].clone(true), made = {}; g.traverse(o => { if (o.isMesh) { const n = o.material.name; made[n] = made[n] || mats[n]?.(o.material) || o.material.clone(); o.material = made[n]; o.castShadow = o.receiveShadow = true; } }); g.mats = made; return g; }
let SKIN; function skin() {
  if (SKIN) return SKIN; const R = rng(8), W = 2048;
  // Panel seams, ribs, rivets, streaks and soot, wrapped once around the vehicle
  const map = canvasTex(W, W, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, W, W); for (let i = 0; i < 900; i++) { const x = R() * W, y = R() * W, h = 30 + R() * 260, a = R() * 0.05; g.fillStyle = R() > 0.5 ? `rgba(70,62,54,${a})` : `rgba(120,130,140,${a})`; g.fillRect(x, y, 1 + R() * 9, h); } for (let r = 0; r < 26; r++) for (let c = 0; c < 16; c++) { g.fillStyle = `rgba(40,44,52,${R() * 0.055})`; g.fillRect(c * W / 16, r * W / 26, W / 16, W / 26); } g.strokeStyle = 'rgba(30,34,40,.34)'; g.lineWidth = 1.5; for (let r = 0; r <= 26; r++) { const y = r * W / 26 + 0.5; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } for (let c = 0; c < 16; c++) { g.beginPath(); g.moveTo(c * W / 16, 0); g.lineTo(c * W / 16, W); g.stroke(); } const s = g.createLinearGradient(0, W * 0.8, 0, W); s.addColorStop(0, 'rgba(24,20,18,0)'); s.addColorStop(1, 'rgba(24,20,18,.5)'); g.fillStyle = s; g.fillRect(0, W * 0.8, W, W * 0.2); });
  const bump = canvasTex(W, W, g => { g.fillStyle = '#808080'; g.fillRect(0, 0, W, W); for (const [y0, y1] of [[0.55, 0.71], [0.77, 0.93], [0.32, 0.39]]) for (let i = 0; i < 180; i++) { g.fillStyle = '#b8b8b8'; g.fillRect(i * W / 180, y0 * W, W / 420, (y1 - y0) * W); } g.fillStyle = '#5a5a5a'; for (let r = 0; r <= 26; r++) g.fillRect(0, r * W / 26 - 1, W, 3); g.fillStyle = '#c4c4c4'; for (let r = 0; r <= 26; r++) for (let i = 0; i < 256; i++) g.fillRect(i * 8, r * W / 26 + 5, 2, 2); });
  bump.colorSpace = THREE.NoColorSpace; for (const t of [map, bump]) t.wrapS = THREE.RepeatWrapping; return SKIN = { map, bump };
}
/* Launch vehicle, 26 units tall, base at y=0. 1 unit is about 4 metres. */
export function rocket(L) {
  const { map, bump } = skin(), me = L.metal || 0.08, ro = L.metal ? 0.27 : 0.46, coat = (c, r, m) => new THREE.MeshStandardMaterial({ color: c, map, bumpMap: bump, bumpScale: 1.1, roughness: r, metalness: m, envMapIntensity: 1.15 });
  const src = model('saturn', { white: () => coat(L.body, ro, me), black: () => coat(L.b, 0.5, 0.05), metal: () => coat(0xaab0b6, 0.3, 0.85), bell: () => new THREE.MeshStandardMaterial({ color: 0x6d645b, roughness: 0.36, metalness: 0.92 }) });
  const g = new THREE.Group(), s1 = src.getObjectByName('s1'), s2 = src.getObjectByName('s2'), tw = src.getObjectByName('les'); s2.add(tw); g.add(s1, s2);
  const steel = std(0x8c939b, 0.35, 0.9), acc = std(L.a, 0.45, 0.15);
  s1.add(M(cyl(1.262, 1.262, 0.34, 64, true), acc, 0, 9.05, 0)); s2.add(M(cyl(0.905, 0.905, 0.26, 64, true), acc, 0, 18.6, 0));
  const word = canvasTex(256, 1024, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = L.a; c.font = '700 118px Saira Condensed, Arial Narrow, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; [...'DOWNRANGE'].forEach((q, i) => c.fillText(q, w / 2, (i + 0.5) * h / 9)); });
  for (const a of [0, Math.PI]) for (const [r, y, h, p] of [[1.268, 13.7, 3.1, s2], [1.268, 6.7, 3.1, s1]]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12, 1, true, a - 0.31, 0.62), new THREE.MeshStandardMaterial({ map: word, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 })); d.position.y = y; p.add(d); }
  for (let i = 0; i < 5; i++) { const a = i / 4 * 6.283 + 0.785, r = i === 4 ? 0 : 0.66, b = bell(0.36, steel); b.position.set(Math.cos(a) * r, 11.35, Math.sin(a) * r); s2.add(b); }
  // Frost on the liquid oxygen tanks
  const fm = new THREE.MeshStandardMaterial({ color: 0xffffff, map: (() => { const t = T.puff.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 2); t.needsUpdate = true; return t; })(), transparent: true, opacity: 0, roughness: 1, depthWrite: false }); for (const [r, y, h, p] of [[1.275, 7.4, 2.7, s1], [1.275, 13.4, 2.6, s2], [0.912, 19.5, 1.5, s2]]) { const f = new THREE.Mesh(cyl(r, r, h, 64, true), fm); f.position.y = y; p.add(f); }
  const f1 = flame(1.35, 19, 0xffd08a, 0xff6a22), f2 = flame(0.85, 9, 0xbfd8ff, 0x5a7dff); f1.position.y = 0.2; f1.spark.position.y = -0.8; f2.position.y = 10.7; f2.spark.position.y = 10.4; f1.spark.scale.setScalar(15);
  s1.add(f1, f1.spark); s2.add(f2, f2.spark); f1.set(0, 0); f2.set(0, 0);
  Object.assign(g, { s1, s2, f1, f2, tower: tw, frost: fm }); return g;
}
/* Mobile launcher. The rocket stands at x=0, z=0 with its base at DECK. */
export const DECK = 4.3;
export function launcher() {
  const g = model('tower', {}); g.mats.steel.color.setHex(0xc9c0b6); const p = new THREE.Group(), arm = g.getObjectByName('arm'); p.position.set(3.3, 0, 1.28); g.add(p); p.add(arm); g.arm = p; return g;
}
export const vab = () => model('vab', {});
export const station = () => model('iss', {});

/* ---------- interplanetary ship, nose towards -z ---------- */
export function ship(L) {
  const g = new THREE.Group(), me = L.metal || 0.2, white = std(L.body, 0.4, me), dark = std(0x22262c, 0.5, 0.5), steel = std(0x9aa1a9, 0.3, 0.9), acc = std(L.a, 0.45, 0.2), foil = std(0xc79a4a, 0.32, 0.95);
  const coat = c => m => { const k = m.clone(); k.color.set(c); return k; }, hull = model('csm', { body: m => { const k = m.clone(); k.color.set(L.body); if (L.metal) { k.metalness = L.metal; k.roughness = 0.28; } return k; }, cone: coat(0xc4c8ce) }); g.add(hull);
  { const r = M(cyl(1.085, 1.085, 0.22, 48, true), acc); r.rotation.x = Math.PI / 2; r.position.z = -0.75; g.add(r); const q = M(cyl(1.085, 1.085, 0.1, 48, true), dark); q.rotation.x = Math.PI / 2; q.position.z = 0.95; g.add(q); for (let i = 0; i < 6; i++) { const a = i * 1.047, x = M(new THREE.BoxGeometry(0.03, 0.03, 2.1), dark); x.position.set(Math.cos(a) * 1.078, Math.sin(a) * 1.078, 0.02); g.add(x); } }
  const cells = canvasTex(512, 256, (c, w, h) => { c.fillStyle = '#0c1b3c'; c.fillRect(0, 0, w, h); for (let x = 0; x < 16; x++) for (let y = 0; y < 8; y++) { c.fillStyle = `hsl(220 ${50 + (x * 7 + y * 3) % 20}% ${20 + (x * 5 + y * 11) % 9}%)`; c.fillRect(x * 32 + 2, y * 32 + 2, 28, 28); } c.fillStyle = '#c9ced6'; c.fillRect(0, h / 2 - 2, w, 4); });
  const pm = new THREE.MeshStandardMaterial({ map: cells, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { g.add(M(new THREE.BoxGeometry(1, 0.08, 0.08), steel, s * 1.5, 0, 0.2)); for (let i = 0; i < 2; i++) { const p = M(new THREE.BoxGeometry(1.7, 0.04, 1.3), pm, s * (2.85 + i * 1.78), 0, 0.2); g.add(p); } }
  const dish = M(new THREE.SphereGeometry(0.5, 24, 10, 0, 6.283, 0, 0.9), std(0xe8eaec, 0.5, 0.1, { side: THREE.DoubleSide }), 0, 1.6, 0.9); dish.rotation.x = 2.5; g.add(dish, strut(new THREE.Vector3(0, 1, 0.9), new THREE.Vector3(0, 1.95, 0.6), 0.04, steel));
  const f = flame(0.5, 4.2, 0xcfe4ff, 0x4d8dff); f.rotation.x = -Math.PI / 2; f.position.z = 2.35; f.spark.position.z = 2.6; g.add(f, f.spark);
  g.fl = f; return g;
}

/* ---------- lander, feet at y=0 ---------- */
export function lander(L) {
  const foil = m => { const k = m.clone(), t = T.soil_n.clone(); t.repeat.set(3, 3); t.needsUpdate = true; k.normalMap = t; k.normalScale = new THREE.Vector2(1.1, 1.1); return k; }, g = model('lm', { gold: foil, foil, up: m => { const k = foil(m); k.normalScale.set(0.35, 0.35); if (L.metal) k.metalness = 0.9; return k; } });
  const f = flame(0.6, 5.5, 0xd8e8ff, 0x7c9cff); f.position.y = 1.15; f.spark.position.y = 0.9; g.add(f, f.spark); g.fl = f; f.set(0, 0); return g;
}

/* ---------- astronaut: NASA's Z-2 suit, given a simple skeleton so it can walk. 1.94 units, faces -z ---------- */
let SUIT; function suitGeo() {
  if (SUIT) return SUIT; const out = []; G.suit.traverse(o => { if (o.isMesh) { const g = o.geometry, p = g.attributes.position, n = p.count, I = new Uint16Array(n * 4), W = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), side = clamp(0.5 + x * 14), leg = 1 - smooth(0.74, 0.96, y), hand = Math.abs(x) > 0.24 && y > 0.72 ? 0 : 1, l = leg * hand, k = 1 - smooth(0.42, 0.56, y); // bones: 0 body, 1 left thigh, 2 left shin, 3 right thigh, 4 right shin
      const s = side > 0.5 ? 3 : 1, a = Math.abs(side - 0.5) * 2 * l + (y < 0.7 ? l * (1 - Math.abs(side - 0.5) * 2) : 0); I.set([0, s, s + 1, 0], i * 4); W.set([1 - a, a * (1 - k), a * k, 0], i * 4); }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); out.push([g, o.material]); } }); return SUIT = out;
}
export function astronaut(L) {
  const g = new THREE.Group(), body = new THREE.Group(), B = (x, y, p) => { const b = new THREE.Bone(); b.position.set(x, y, 0); p?.add(b); return b; }, root = B(0, 0), tl = B(-0.13, 0.92, root), sl = B(0, -0.43, tl), tr = B(0.13, 0.92, root), sr = B(0, -0.43, tr), bones = [root, tl, sl, tr, sr]; g.add(body); body.add(root); root.updateMatrixWorld(true); const sk = new THREE.Skeleton(bones);
  for (const [geo, mt] of suitGeo()) { const m = mt.clone(); if (mt.name === 'visor') { Object.assign(m, { metalness: 1, roughness: 0.05 }); m.color.set(0xe0a24a); g.visor = m; } else { m.bumpMap = T.suit_b; m.bumpScale = 1.6; m.color.set(0xd6d4ce); } const s = new THREE.SkinnedMesh(geo, m); s.castShadow = s.receiveShadow = true; s.frustumCulled = false; body.add(s); s.bind(sk, new THREE.Matrix4()); }
  { const acc = std(L.a, 0.7, 0), b = M(new THREE.BoxGeometry(0.3, 0.05, 0.02), acc, 0, 1.5, 0.43); body.add(b); for (const s of [-1, 1]) body.add(M(new THREE.SphereGeometry(0.022, 10, 8), std(0xffffff, 0.3, 0, { emissive: 0xeaf6ff, emissiveIntensity: 2.4 }), s * 0.2, 1.8, -0.2)); }
  g.body = body; const J = () => { const j = new THREE.Object3D(); j.k = new THREE.Object3D(); return j; }; g.al = J(); g.ar = J();
  g.jet = [-1, 1].map(s => { const f = flame(0.07, 0.8, 0xffffff, 0xbfe2ff); f.position.set(s * 0.2, 1, 0.36); f.spark.scale.setScalar(0.5); f.spark.position.copy(f.position); body.add(f, f.spark); f.set(0, 0); return f; });
  g.walk = (ph, amt, air) => { const s = Math.sin(ph) * amt; tl.rotation.x = s * 0.55 + air * 0.3; tr.rotation.x = -s * 0.55 + air * 0.08; sl.rotation.x = -Math.max(0, -Math.cos(ph)) * amt * 0.8 - air * 0.55; sr.rotation.x = -Math.max(0, Math.cos(ph)) * amt * 0.8 - air * 0.35; body.position.y = Math.abs(Math.cos(ph)) * 0.05 * amt; body.rotation.x = -amt * 0.12; body.rotation.z = Math.sin(ph) * amt * 0.045; };
  g.walk(0, 0, 0); return g;
}
export function rockGeo(seed, detail = 2, rough = 0.35) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), r = rng(seed), k = Array.from({ length: 7 }, () => [new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).multiplyScalar(2.6), r() * 6.28, r.range(0.4, 1)]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let d = 0; k.forEach(([a, b, c], j) => { d += Math.sin(v.dot(a) * (1 + j * 0.3) + b) * c / (1 + j * 0.5); }); v.multiplyScalar(1 + d * rough * 0.32); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
