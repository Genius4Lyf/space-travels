// Everything you can see that is not terrain: planets, stars, spacecraft, astronaut.
import * as THREE from 'three';
import { T, canvasTex, glow, rng } from './core.js';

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
      o+=vec3(.9,.35,.12)*exp(-pow((d-.03)/.07,2.))*.09;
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
    uniforms: { o: { value: 1 }, k: { value: Math.min(devicePixelRatio || 1, 2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 col;attribute float sz;uniform float k;varying vec3 c;void main(){c=col;gl_PointSize=sz*k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float o;varying vec3 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c*smoothstep(.5,.1,d)*o,1.);}`
  }));
  m.frustumCulled = false; m.renderOrder = -9;
  const mw = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.02, 48, 32), new THREE.MeshBasicMaterial({ map: T.galaxy, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, color: 0x9a9a9a }));
  mw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax); mw.renderOrder = -10; m.add(mw); m.onBeforeRender = () => { mw.material.opacity = m.material.uniforms.o.value; }; return m;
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

/* ---------- launch vehicle, about 26 units tall, base at y=0 ---------- */
export function rocket(L) {
  const skin = (h, name) => canvasTex(1024, 1024, (g, w) => {
    g.fillStyle = L.body; g.fillRect(0, 0, w, w);
    g.strokeStyle = 'rgba(0,0,0,.13)'; g.lineWidth = 2; for (let i = 0; i <= h; i++) { g.beginPath(); g.moveTo(0, i * w / h); g.lineTo(w, i * w / h); g.stroke(); }
    for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, w); g.stroke(); }
    if (name) {
      g.fillStyle = L.b; g.fillRect(0, 0, w, w * 0.055); g.fillStyle = L.a; g.fillRect(0, w * 0.07, w, w * 0.035); g.fillRect(0, w * 0.84, w, w * 0.08);
      for (const x of [0.25, 0.75]) { g.save(); g.translate(x * w, w * 0.48); g.rotate(-Math.PI / 2); g.scale(0.62, 1); g.fillStyle = L.b; g.font = '700 150px Saira Condensed, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DOWNRANGE', 0, 0); g.restore(); }
      const s = g.createLinearGradient(0, w * 0.6, 0, w); s.addColorStop(0, 'rgba(20,18,16,0)'); s.addColorStop(1, 'rgba(20,18,16,.34)'); g.fillStyle = s; g.fillRect(0, w * 0.6, w, w * 0.4);
    } else { g.fillStyle = L.a; g.fillRect(0, w * 0.86, w, w * 0.1); }
  });
  const me = L.metal || 0.12, ro = L.metal ? 0.28 : 0.42;
  const A = new THREE.MeshStandardMaterial({ map: skin(10, 1), roughness: ro, metalness: me }), B = new THREE.MeshStandardMaterial({ map: skin(4, 0), roughness: ro, metalness: me });
  const dark = std(0x23272d, 0.55, 0.5), steel = std(0x8c939b, 0.35, 0.9), acc = std(L.a, 0.45, 0.2);
  const g = new THREE.Group(), s1 = new THREE.Group(), s2 = new THREE.Group(); g.add(s1, s2);
  s1.add(M(cyl(1.15, 1.15, 13, 40), A, 0, 8.3, 0), M(cyl(1.18, 1.22, 1.4, 40), dark, 0, 1.6, 0), M(cyl(1.15, 1.15, 1.3, 40), dark, 0, 15.4, 0));
  for (let i = 0; i < 9; i++) { const a = i / 8 * 6.283, r = i === 8 ? 0 : 0.78; const b = bell(0.33, steel); b.position.set(Math.cos(a) * r, 1, Math.sin(a) * r); s1.add(b); }
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Group(); p.rotation.y = i * Math.PI / 2 + Math.PI / 4;
    p.add(M(new THREE.BoxGeometry(1, 0.9, 0.12), dark, 1.6, 14.6, 0)); const leg = M(new THREE.BoxGeometry(0.22, 5.6, 0.62), dark, 1.22, 3.9, 0); p.add(leg);
    const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(1.5, -0.9); fin.lineTo(1.5, 0.2); fin.lineTo(0, 2.4); const f = M(new THREE.ExtrudeGeometry(fin, { depth: 0.1, bevelEnabled: false }), acc, 1.12, 1.5, -0.05); p.add(f); s1.add(p);
  }
  const b2 = bell(0.62, steel); b2.position.y = 16.4; s2.add(b2);
  s2.add(M(cyl(1.15, 1.15, 4.6, 40), B, 0, 18.4, 0), M(cyl(0.98, 1.15, 0.8, 40), dark, 0, 21.1, 0));
  // Crew capsule and escape tower
  s2.add(M(cyl(0.42, 0.98, 2.1, 40), std(L.body, ro, me), 0, 22.55, 0)); const win = std(0x0b1016, 0.08, 0.6);
  for (let i = 0; i < 4; i++) { const w = M(new THREE.CircleGeometry(0.17, 20), win), a = i * Math.PI / 2 + 0.3; w.position.set(Math.sin(a) * 0.78, 22.45, Math.cos(a) * 0.78); w.rotation.set(-0.26, a, 0, 'YXZ'); s2.add(w); }
  const tw = new THREE.Group(); tw.add(M(cyl(0.1, 0.16, 2.6, 12), acc, 0, 24.9, 0), M(new THREE.ConeGeometry(0.1, 0.5, 12), dark, 0, 26.4, 0)); s2.add(tw);
  const f1 = flame(1.0, 15), f2 = flame(0.6, 9, 0xbfd8ff, 0x5a7dff); f1.position.y = 0.5; f1.spark.position.y = -0.3; f2.position.y = 15.4; f2.spark.position.y = 15; f1.spark.scale.setScalar(13);
  s1.add(f1, f1.spark); s2.add(f2, f2.spark); f2.set(0, 0);
  Object.assign(g, { s1, s2, f1, f2, tower: tw }); return g;
}

/* ---------- interplanetary ship, nose towards -z ---------- */
export function ship(L) {
  const g = new THREE.Group(), me = L.metal || 0.2, white = std(L.body, 0.4, me), dark = std(0x22262c, 0.5, 0.5), steel = std(0x9aa1a9, 0.3, 0.9), acc = std(L.a, 0.45, 0.2), foil = std(0xc79a4a, 0.32, 0.95);
  const rot = (m, z) => { m.rotation.x = -Math.PI / 2; m.position.z = z; return m; };
  g.add(rot(M(cyl(0.35, 0.95, 1.5, 32), white), -2.5), rot(M(cyl(0.95, 0.95, 0.35, 32), acc), -1.6), rot(M(cyl(0.95, 0.95, 2.3, 32), white), -0.3), rot(M(cyl(0.98, 0.98, 0.5, 32), foil), 1), rot(M(cyl(0.95, 0.5, 0.5, 32), dark), 1.5));
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, t = M(new THREE.SphereGeometry(0.3, 16, 12), steel); t.position.set(Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0.55); g.add(t); }
  const b = bell(0.6, steel); b.rotation.x = -Math.PI / 2; b.position.z = 1.6; g.add(b);
  const cells = canvasTex(512, 256, (c, w, h) => { c.fillStyle = '#0c1b3c'; c.fillRect(0, 0, w, h); for (let x = 0; x < 16; x++) for (let y = 0; y < 8; y++) { c.fillStyle = `hsl(220 ${50 + (x * 7 + y * 3) % 20}% ${20 + (x * 5 + y * 11) % 9}%)`; c.fillRect(x * 32 + 2, y * 32 + 2, 28, 28); } c.fillStyle = '#c9ced6'; c.fillRect(0, h / 2 - 2, w, 4); });
  const pm = new THREE.MeshStandardMaterial({ map: cells, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { g.add(M(new THREE.BoxGeometry(1, 0.08, 0.08), steel, s * 1.4, 0, 0.2)); for (let i = 0; i < 2; i++) { const p = M(new THREE.BoxGeometry(1.7, 0.04, 1.3), pm, s * (2.75 + i * 1.78), 0, 0.2); g.add(p); } }
  for (let i = 0; i < 2; i++) { const w = M(new THREE.CircleGeometry(0.17, 20), std(0x0a1016, 0.1, 0.5, { emissive: 0xffd9a0, emissiveIntensity: 0.6 })); w.position.set(i ? 0.24 : -0.24, 0.68, -2.45); w.rotation.x = -1.18; g.add(w); }
  const dish = M(new THREE.SphereGeometry(0.5, 24, 10, 0, 6.283, 0, 0.9), std(0xe8eaec, 0.5, 0.1, { side: THREE.DoubleSide }), 0, 1.35, 0.9); dish.rotation.x = 2.5; g.add(dish, strut(new THREE.Vector3(0, 0.9, 0.9), new THREE.Vector3(0, 1.75, 0.6), 0.04, steel));
  const f = flame(0.5, 4.2, 0xcfe4ff, 0x4d8dff); f.rotation.x = -Math.PI / 2; f.position.z = 2.5; f.spark.position.z = 2.7; g.add(f, f.spark);
  g.fl = f; return g;
}

/* ---------- lander, feet at y=0 ---------- */
export function lander(L) {
  const g = new THREE.Group(), me = L.metal || 0.15, white = std(L.body, 0.5, me), foil = std(0xc8963e, 0.38, 0.92, { flatShading: true }), dark = std(0x23272d, 0.55, 0.4), steel = std(0x9aa1a9, 0.35, 0.85), acc = std(L.a, 0.45, 0.2);
  g.add(M(cyl(2.1, 2.1, 1.5, 8), foil, 0, 2.6, 0), M(cyl(2.14, 2.14, 0.12, 8), dark, 0, 3.4, 0), M(cyl(1.15, 1.55, 1.9, 24), white, 0, 4.4, 0), M(cyl(0.55, 1.15, 0.7, 24), white, 0, 5.7, 0), M(cyl(1.57, 1.6, 0.22, 24), acc, 0, 3.65, 0), M(cyl(0.5, 0.5, 0.2, 20), dark, 0, 6.12, 0));
  const win = std(0x0b1016, 0.08, 0.6, { emissive: 0xffd9a0, emissiveIntensity: 0.35 });
  for (const s of [-1, 1]) { const w = M(new THREE.CircleGeometry(0.34, 3), win, s * 0.5, 4.75, 1.36); w.rotation.set(-0.2, s * 0.35, s > 0 ? 0.5 : 2.6); g.add(w); }
  g.add(M(new THREE.BoxGeometry(0.8, 1.05, 0.1), dark, 0, 3.95, 1.52));
  for (let i = 0; i < 4; i++) { const p = new THREE.Group(); p.rotation.y = i * Math.PI / 2; const v = (x, y, z = 0) => new THREE.Vector3(x, y, z); p.add(strut(v(1.9, 3.1), v(3.6, 0.2), 0.09, steel), strut(v(1.7, 2, 0.8), v(3.1, 0.95), 0.06, steel), strut(v(1.7, 2, -0.8), v(3.1, 0.95), 0.06, steel), M(cyl(0.55, 0.62, 0.14, 20), foil, 3.65, 0.08, 0)); const q = M(new THREE.BoxGeometry(0.35, 0.35, 0.35), dark, 1.5, 4.7, 0); p.add(q); if (i === 3) for (let k = 0; k < 7; k++) p.add(M(new THREE.BoxGeometry(0.05, 0.05, 0.7), steel, 2.25 + k * 0.2, 2.8 - k * 0.37, 0)); g.add(p); }
  const b = bell(0.75, steel); b.position.y = 1.95; g.add(b);
  const dish = M(new THREE.SphereGeometry(0.55, 24, 10, 0, 6.283, 0, 0.9), std(0xe8eaec, 0.5, 0.1, { side: THREE.DoubleSide }), -1, 6.4, -0.6); dish.rotation.set(0.8, 0, 2.6); g.add(dish, strut(new THREE.Vector3(-0.7, 5.5, -0.5), new THREE.Vector3(-1.1, 6.7, -0.65), 0.04, steel));
  const f = flame(0.6, 5.5, 0xd8e8ff, 0x7c9cff); f.position.y = 0.8; f.spark.position.y = 0.6; g.add(f, f.spark); g.fl = f; f.set(0, 0); return g;
}

/* ---------- astronaut, 1.9 units, faces -z ---------- */
export function astronaut(L) {
  const g = new THREE.Group(), fab = (() => { const t = T.soil_n.clone(); t.repeat.set(2.2, 2.2); t.needsUpdate = true; return t; })(), suit = std(0xc4c2bc, 0.85, 0, { normalMap: fab, normalScale: new THREE.Vector2(0.32, 0.32) }), grey = std(0x8d9197, 0.7, 0.1), acc = std(L.a, 0.7, 0), dark = std(0x2a2e34, 0.7, 0.1), visor = std(0xd9a441, 0.06, 1);
  const cap = (r, h) => new THREE.CapsuleGeometry(r, h, 6, 14), body = new THREE.Group(); body.position.y = 0.92; g.add(body);
  body.add(M(cap(0.25, 0.28), suit, 0, 0.27, 0), M(new THREE.BoxGeometry(0.34, 0.2, 0.12), grey, 0, 0.32, -0.24), M(new THREE.BoxGeometry(0.06, 0.05, 0.03), acc, -0.08, 0.35, -0.31), M(new THREE.BoxGeometry(0.06, 0.05, 0.03), std(0x3fa7c9, 0.5), 0.05, 0.35, -0.31), M(new THREE.BoxGeometry(0.54, 0.68, 0.26), suit, 0, 0.36, 0.33), M(new THREE.BoxGeometry(0.56, 0.08, 0.28), acc, 0, 0.6, 0.33), M(cyl(0.2, 0.22, 0.07, 24), grey, 0, 0.62, 0));
  const head = new THREE.Group(); head.position.y = 0.82; body.add(head); head.add(M(new THREE.SphereGeometry(0.24, 28, 20), suit)); const vs = M(new THREE.SphereGeometry(0.215, 28, 20), visor, 0, 0, -0.06); vs.scale.set(1, 0.86, 1); head.add(vs);
  { // Helmet rim and lamps, chest display, air hoses, belt
    const rim = M(new THREE.TorusGeometry(0.2, 0.022, 10, 40), grey, 0, 0, -0.135); rim.scale.y = 0.88; head.add(rim);
    const hose = s => M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.12, 0.28, -0.29), new THREE.Vector3(s * 0.24, 0.16, -0.36), new THREE.Vector3(s * 0.32, 0.22, -0.12), new THREE.Vector3(s * 0.25, 0.32, 0.22)]), 20, 0.022, 8), dark);
    body.add(hose(-1), hose(1), M(new THREE.BoxGeometry(0.17, 0.08, 0.02), std(0x07131a, 0.2, 0, { emissive: 0x5fd8ff, emissiveIntensity: 0.9 }), 0, 0.29, -0.305), M(new THREE.TorusGeometry(0.255, 0.03, 8, 32).rotateX(Math.PI / 2), grey, 0, 0.02, 0));
    for (const s of [-1, 1]) head.add(M(cyl(0.03, 0.035, 0.05, 12).rotateX(Math.PI / 2), std(0xffffff, 0.3, 0, { emissive: 0xeaf6ff, emissiveIntensity: 2 }), s * 0.2, 0.17, -0.12)); g.visor = visor; }
  for (const s of [-1, 1]) head.add(M(new THREE.BoxGeometry(0.05, 0.09, 0.1), dark, s * 0.24, 0.07, -0.04));
  const limb = (x, y, r, a, b, foot) => { const j = new THREE.Group(); j.position.set(x, y, 0); j.add(M(cap(r, a), suit, 0, -a / 2 - r * 0.4, 0)); const k = new THREE.Group(); k.position.y = -a - r; j.add(k); k.add(M(cap(r * 0.9, b), suit, 0, -b / 2 - r * 0.3, 0)); if (foot) k.add(M(new THREE.BoxGeometry(0.17, 0.13, 0.32), grey, 0, -b - r * 0.75, -0.05), M(cyl(r * 1.02, r * 1.02, 0.05, 16), acc, 0, -b * 0.35, 0)); else k.add(M(new THREE.SphereGeometry(0.085, 12, 10), dark, 0, -b - r * 1.1, 0)); body.add(j); j.k = k; return j; };
  g.al = limb(-0.33, 0.48, 0.095, 0.2, 0.2); g.ar = limb(0.33, 0.48, 0.095, 0.2, 0.2); g.ll = limb(-0.14, -0.02, 0.12, 0.24, 0.24, 1); g.lr = limb(0.14, -0.02, 0.12, 0.24, 0.24, 1);
  g.body = body; g.al.rotation.z = -0.18; g.ar.rotation.z = 0.18;
  g.jet = [-1, 1].map(s => { const f = flame(0.07, 0.8, 0xffffff, 0xbfe2ff); f.position.set(s * 0.2, 0.05, 0.36); f.spark.scale.setScalar(0.5); f.spark.position.copy(f.position); body.add(f, f.spark); f.set(0, 0); return f; });
  g.walk = (ph, amt, air) => { const s = Math.sin(ph) * amt; g.ll.rotation.x = s * 0.7 + air * 0.35; g.lr.rotation.x = -s * 0.7 + air * 0.1; g.ll.k.rotation.x = -Math.max(0, -Math.cos(ph)) * amt * 0.9 - air * 0.6; g.lr.k.rotation.x = -Math.max(0, Math.cos(ph)) * amt * 0.9 - air * 0.4; g.al.rotation.x = -s * 0.5 + 0.25 + air * 0.5; g.ar.rotation.x = s * 0.5 + 0.25 + air * 0.5; g.al.k.rotation.x = g.ar.k.rotation.x = 0.5; body.position.y = 0.92 + Math.abs(Math.cos(ph)) * 0.05 * amt; body.rotation.x = -amt * 0.14; };
  g.walk(0, 0, 0); return g;
}
export function rockGeo(seed, detail = 2, rough = 0.35) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), r = rng(seed), k = Array.from({ length: 7 }, () => [new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).multiplyScalar(2.6), r() * 6.28, r.range(0.4, 1)]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let d = 0; k.forEach(([a, b, c], j) => { d += Math.sin(v.dot(a) * (1 + j * 0.3) + b) * c / (1 + j * 0.5); }); v.multiplyScalar(1 + d * rough * 0.32); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
