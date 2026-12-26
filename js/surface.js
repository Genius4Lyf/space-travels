// The ground, sky and weather of each world. Landing and moonwalk share the same place.
import * as THREE from 'three';
import { T, clamp, lerp, smooth, rng, glow, Puffs, Streaks, touch } from './core.js';
import { planet, stars, sunSprite, sky, rockGeo } from './models.js';
import { galaxy } from './wonders.js';

export const WORLDS = {
  moon: { name: 'the Moon', short: 'Moon', g: 1.62, ground: 0x8f8d89, far: 0x000000, sun: [-0.72, 0.3, 0.32], sunI: 3.5, sunC: 0xfff6ea, amb: [0x9fb4d8, 0x26231f, 0.22], dust: [0.62, 0.6, 0.58], wind: 0 },
  mars: { name: 'Mars', short: 'Mars', g: 3.71, ground: 0xb5663c, top: 0x8a5a40, hor: 0xe0ae84, fog: 0.0011, sun: [-0.66, 0.36, 0.3], sunI: 2.9, sunC: 0xffe2c4, amb: [0xe2b490, 0x6a3a22, 0.75], dust: [0.86, 0.55, 0.36], wind: 2.2 },
  europa: { name: 'Europa', short: 'Europa', g: 1.31, ground: 0xb9c6d0, far: 0x000000, sun: [-0.7, 0.34, 0.24], sunI: 3, sunC: 0xf4f7ff, amb: [0xd8b48c, 0x3a4a5c, 0.42], dust: [0.86, 0.94, 1], wind: 0, ice: 1 },
  titan: { name: 'Titan', short: 'Titan', g: 1.35, ground: 0x7a5326, top: 0xa8691f, hor: 0xe09a3c, fog: 0.0034, sun: [-0.5, 0.6, 0.3], sunI: 1.5, sunC: 0xffc678, amb: [0xf0a850, 0x5a3814, 1.25], dust: [0.8, 0.56, 0.28], wind: 2.6 },
  // Beyond the gate: a world with two suns, high above the Andromeda galaxy
  halcyon: { name: 'Halcyon', short: 'Halcyon', g: 2.4, ground: 0x5d5a86, far: 0x000000, sun: [-0.62, 0.24, 0.42], sunI: 3.4, sunC: 0xffa56a, amb: [0x8f98f0, 0x3a2c52, 1.05], dust: [0.62, 0.6, 0.95], wind: 0, two: [-0.86, 0.13, -0.1] }
};
export function surface(ctx, m, { close = false } = {}) {
  const W = WORLDS[m.dest], s = new THREE.Scene(), r = rng(m.seed + 500), sun = new THREE.Vector3(...W.sun).normalize(), hard = m.hard;
  const N = Array.from({ length: 4096 }, (_, i) => rng(i * 7 + m.seed)()), h2 = (x, z) => N[((x * 57 + z * 131) % 4096 + 4096) % 4096];
  const noise = (x, z) => { const a = Math.floor(x), b = Math.floor(z); let u = x - a, v = z - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(h2(a, b), h2(a + 1, b), u), lerp(h2(a, b + 1), h2(a + 1, b + 1), u), v) * 2 - 1; };
  const fb = (x, z, o) => { let q = 0, a = 1; for (let i = 0; i < o; i++) { q += noise(x + i * 13.7, z + i * 7.1) * a; x *= 2.03; z *= 2.03; a *= 0.48; } return q; };
  const cr = []; const nc = { moon: 85, mars: 34, europa: 5, titan: 0, halcyon: 16 }[m.dest];
  for (let i = 0; i < nc; i++) { const R = 5 * Math.pow(18, Math.pow(r(), 2.3)), a = r() * 6.28, d = 34 + R * 1.5 + r() * 480; cr.push([Math.cos(a) * d, Math.sin(a) * d, R]); }
  const height = (x, z) => {
    const d = Math.hypot(x, z), flat = smooth(14, 70, d), far = smooth(230, 560, d); let y = 0;
    if (m.dest === 'titan') y = (Math.sin(x * 0.045 + noise(x * 0.012, z * 0.012) * 3.4) * 2.8 + fb(x * 0.02, z * 0.02, 3) * 1.8) * flat + far * (18 + fb(x * 0.006, z * 0.006, 4) * 46);
    else if (m.dest === 'europa') { const q = fb(x * 0.013, z * 0.013, 3); y = (Math.pow(1 - Math.abs(noise(x * 0.017 + q * 0.7, z * 0.011)), 7) * 7 + fb(x * 0.05, z * 0.05, 3) * 0.9) * flat + far * (14 + Math.abs(fb(x * 0.009, z * 0.009, 4)) * 62); }
    else y = fb(x * 0.016, z * 0.016, 5) * (m.dest === 'mars' ? 4.6 : 3.4) * flat + far * (m.dest === 'mars' ? 12 + Math.pow(clamp(fb(x * 0.006, z * 0.006, 3) * 0.9 + 0.35), 0.6) * 78 : 16 + fb(x * 0.007, z * 0.007, 4) * 52);
    for (const c of cr) { const k = Math.hypot(x - c[0], z - c[1]) / c[2]; if (k < 1.7) y += c[2] * ((k < 1 ? (k * k - 1) * 0.24 : 0) + Math.exp(-(((k - 1) / 0.24) ** 2)) * 0.09); }
    return y;
  };
  const S = 1300, seg = touch ? 200 : 260, g = new THREE.PlaneGeometry(2, 2, seg, seg); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3), base = new THREE.Color(W.ground), c = new THREE.Color();
  const warp = u => Math.sign(u) * (Math.abs(u) * 0.22 + Math.pow(Math.abs(u), 2.4) * 0.78) * S;
  for (let i = 0; i < p.count; i++) { const x = warp(p.getX(i)), z = warp(p.getZ(i)); p.setXYZ(i, x, height(x, z), z); uv.setXY(i, x / 34, z / 34); const n = fb(x * 0.009 + 50, z * 0.009, 4); c.copy(base).multiplyScalar(clamp(1 + n * 0.32, 0.55, 1.5)); if (m.dest === 'europa') c.lerp(new THREE.Color(0x8a5a3c), clamp(Math.pow(1 - Math.abs(noise(x * 0.017 + fb(x * 0.013, z * 0.013, 3) * 0.7, z * 0.011)), 9) * 0.75)); c.toArray(col, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: T.soil, normalMap: W.ice ? T.ice_n : T.soil_n, roughness: W.ice ? 0.42 : 0.97, metalness: 0, normalScale: new THREE.Vector2(0.85, 0.85) });
  mat.onBeforeCompile = q => {
    q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', 'float sa=texture2D(map,vMapUv).r,sb=texture2D(map,vMapUv*6.3+.37).r,sc=texture2D(map,vMapUv*.19+.6).r;diffuseColor.rgb*=sa*sb*sc*2.15;')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', '(texture2D(normalMap,vNormalMapUv).xyz+texture2D(normalMap,vNormalMapUv*6.3+.37).xyz)-1.0'));
  };
  const land = new THREE.Mesh(g, mat); land.receiveShadow = true; s.add(land);
  // Light and sky
  const dl = new THREE.DirectionalLight(W.sunC, W.sunI * (hard && W.top ? 0.6 : 1)); dl.castShadow = true; dl.shadow.mapSize.setScalar(touch ? 1024 : 2048); const e = close ? 34 : 46; Object.assign(dl.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 420 }); dl.shadow.bias = -0.0005; dl.shadow.normalBias = 0.06; s.add(dl, dl.target, new THREE.HemisphereLight(...W.amb)); s.environment = ctx.gfx.env; s.environmentIntensity = W.top ? 0.3 : 0.14;
  s.userData.sun = sun; s.userData.flare = W.top ? (hard ? 0.15 : 0.5) : 1; s.userData.occ = [];
  const follow = []; if (W.top) { const f = W.fog * (hard ? 3.2 : 1); s.fog = new THREE.FogExp2(W.hor, f); const k = sky(W.top, W.hor, sun, m.dest === 'mars' ? (hard ? 0.35 : 0.8) : 0.25); if (hard) k.material.uniforms.top.value.lerp(new THREE.Color(W.hor), 0.6); s.add(k); follow.push([k, 0]); }
  else { const st = stars(); st.material.uniforms.o.value = 0.85; s.add(st); follow.push([st, 0]); const q = sunSprite(sun, 1, 0.8); s.add(q); follow.push([q, 14000]); s.userData.st = st; s.userData.ss = [q];
    if (m.dest === 'moon') { const q2 = planet('earth', 620, sun, 80); const d = new THREE.Vector3(0.3, 0.25, -1).normalize(); q2.rotation.y = 0.6; s.add(q2); follow.push([q2, 9500, d]); s.userData.earth = s.userData.sky = q2; }
    else if (W.two) {
      const b = new THREE.Vector3(...W.two).normalize(), q3 = sunSprite(b, 1, 0.55); q3.children.forEach(c => c.material.color.set(0x8fb4ff)); q.children.forEach(c => c.material.color.set(0xffa566)); s.add(q3); follow.push([q3, 14000, b]); s.userData.ss.push(q3); s.userData.two = b;
      const g = galaxy(ctx.gfx.renderer, 15000, 1.25), d = new THREE.Vector3(0.2, 0.38, -1).normalize(); g.rotation.set(-0.62, 0.32, 0.5); g.userData.far = 11000; s.userData.sky = g; s.add(g); follow.push([g, 11000, d]);
      const m2 = planet('europa', 420, sun, 64); m2.children[0].material.uniforms.gain.value = 1.3; s.add(m2); follow.push([m2, 9000, new THREE.Vector3(-0.72, 0.3, -1).normalize()]); }
    else { const q2 = planet('jupiter', 2300, sun, 96); const d = new THREE.Vector3(0.42, 0.34, -1).normalize(); q2.rotation.z = 0.12; q2.userData.far = 10500; s.userData.sky = q2; s.add(q2); follow.push([q2, 10500, d]); } }
  // Rocks. The big ones are solid.
  const solid = [], nr = { moon: 420, mars: 620, europa: 260, titan: 500, halcyon: 240 }[m.dest], geo = rockGeo(m.seed % 97 + 3, 2, W.ice ? 0.9 : 0.6), rm = new THREE.MeshStandardMaterial({ color: base.clone().multiplyScalar(W.ice ? 1.15 : 0.8), roughness: W.ice ? 0.3 : 0.95, map: T.soil, normalMap: T.soil_n }), im = new THREE.InstancedMesh(geo, rm, nr), o = new THREE.Object3D();
  for (let i = 0; i < nr; i++) { const a = r() * 6.28, d = 18 + Math.pow(r(), 1.4) * 226, x = Math.cos(a) * d, z = Math.sin(a) * d; const k = 0.12 * Math.pow(m.dest === 'titan' ? 9 : 22, Math.pow(r(), 2.6)); o.position.set(x, height(x, z) + k * 0.15, z); o.scale.set(k, k * r.range(0.55, 0.95), k * r.range(0.7, 1.2)); o.rotation.set(r() * 0.5, r() * 6, r() * 0.5); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (k > 0.75) solid.push([x, z, k]); } im.castShadow = im.receiveShadow = true; im.frustumCulled = false; s.add(im); s.userData.rocks = im;
  // Weather
  const dust = new Puffs(touch ? 260 : 420), air = W.wind ? new Streaks(hard ? 110 : 45, new THREE.Vector3(70, 34, 70), m.dest === 'titan' ? 0xffcf8a : 0xffe0c4, hard ? 0.34 : 0.16) : null; s.add(dust); if (air) s.add(air); const wa = r() * 6.28, wv = new THREE.Vector3();
  const api = { scene: s, W, sun, dl, height, solid, dust, r, wind: wv, normal: (x, z) => new THREE.Vector3(height(x - 0.6, z) - height(x + 0.6, z), 1.2, height(x, z - 0.6) - height(x, z + 0.6)).normalize(), t: 0,
    update(dt, cam, focus) {
      this.t += dt; const t = this.t; follow.forEach(([q, d, dir]) => { q.position.copy(cam.position).addScaledVector(dir || sun, d); if (q.tick) q.tick(dt); });
      dl.target.position.copy(focus); dl.position.copy(focus).addScaledVector(sun, 190);
      if (W.wind) { const k = W.wind * (hard ? 1.9 : 0.8) * (0.45 + 0.55 * Math.max(0, Math.sin(t * 0.5) + Math.sin(t * 0.23 + 2) * 0.6)); wv.set(Math.cos(wa + Math.sin(t * 0.09) * 0.7), 0, Math.sin(wa + Math.sin(t * 0.09) * 0.7)).multiplyScalar(k); air.update(focus, wv.clone().multiplyScalar(8).add(new THREE.Vector3(0.01, m.dest === 'titan' && hard ? -26 : 0, 0)), 0.06, dt);
        if (hard && Math.random() < dt * 22 && m.dest === 'mars') { const a = Math.random() * 6.28, R = 16 + Math.random() * 40, x = focus.x + Math.cos(a) * R, z = focus.z + Math.sin(a) * R; dust.emit(x, height(x, z) + 2 + Math.random() * 9, z, wv.x * 6, 0.4, wv.z * 6, 16, 5, 3, 0.16, ...W.dust, 0); } }
      dust.update(dt);
    } };
  return api;
}
export function beam(color, h = 60, r = 0.5) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16, 1, true).translate(0, h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, a: { value: 1 } }, vertexShader: `varying float y;void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `uniform vec3 c;uniform float a;varying float y;void main(){gl_FragColor=vec4(c,pow(clamp(1.-y,0.,1.),2.2)*.55*a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); return m; }
export function pad(s) {
  const g = new THREE.Group(), lamps = []; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, x = Math.cos(a) * 11, z = Math.sin(a) * 11, y = s.height(x, z), b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.4, 10), new THREE.MeshStandardMaterial({ color: 0x333, emissive: 0xff5b2e, emissiveIntensity: 3 })); b.position.set(x, y + 0.2, z); const l = glow(0xff6a3a, 3, 0.9); l.position.set(x, y + 0.5, z); g.add(b, l); lamps.push(l); }
  const h = new THREE.Mesh(new THREE.RingGeometry(9.6, 10, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65, fog: false })); h.position.y = s.height(0, 0) + 0.14; g.add(h);
  const h3 = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.9, 48).rotateX(-Math.PI / 2), h.material); h3.position.y = h.position.y; g.add(h3); g.tick = t => lamps.forEach((l, i) => { l.material.opacity = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 4 - i * 0.52), 3); }); return g;
}
