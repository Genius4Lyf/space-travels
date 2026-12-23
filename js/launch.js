// Stage 1. Ride the rocket from the pad to orbit.
import * as THREE from 'three';
import { T, clamp, lerp, smooth, damp, rng, glow, Puffs, Streaks, freeScene, touch } from './core.js';
import { planet, stars, sunSprite, sky, rocket } from './models.js';

export class Launch {
  constructor(ctx, m, up, done) {
    Object.assign(this, { ctx, m, up, done });
    const s = this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(50, 1, 0.5, 40000);
    const night = this.night = m.wx === 'night', storm = this.storm = m.wx === 'storm', r = this.r = rng(m.seed);
    this.sun = night ? new THREE.Vector3(-0.35, 0.5, 0.8).normalize() : new THREE.Vector3(0.7, storm ? 0.6 : 0.25, -0.34).normalize();
    this.spaceSun = new THREE.Vector3(0.74, 0.3, 0.16).normalize();
    const d = this.dl = new THREE.DirectionalLight(night ? 0x9db8e8 : 0xffe9cf, night ? 0.55 : storm ? 1.1 : 3.4);
    d.castShadow = true; d.shadow.mapSize.setScalar(touch ? 1024 : 2048); Object.assign(d.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 500 }); d.shadow.bias = -0.0006; d.shadow.normalBias = 0.1; s.add(d, d.target);
    this.hemi = new THREE.HemisphereLight(night ? 0x34466e : 0xa9ccf0, night ? 0x10130f : 0x5f6446, night ? 0.5 : storm ? 1 : 1.35); s.add(this.hemi);
    s.environment = ctx.gfx.env; s.environmentIntensity = night ? 0.12 : 0.55; s.userData.sun = this.sun; s.userData.flare = night ? 0 : storm ? 0.12 : 0.85;
    const top = night ? 0x02040c : storm ? 0x39434e : 0x2467b4, hor = night ? 0x121b33 : storm ? 0x8d979e : 0xc4dced;
    this.sky = sky(top, hor, this.sun, night ? 0 : storm ? 0.1 : 1); s.add(this.sky);
    this.stars = stars(); this.stars.material.uniforms.o.value = night ? 0.8 : 0; s.add(this.stars);
    s.fog = new THREE.FogExp2(hor, night ? 0.00012 : storm ? 0.00042 : 0.00016);
    this.buildGround(night);

    this.earth = planet('earth', 9000, this.spaceSun, 160); this.earth.visible = false; this.earth.ball.rotation.set(0, 0, 0); this.earth.rotation.set(1.02, 2.9, 0, 'XYZ'); s.add(this.earth); s.userData.occ = [this.earth];
    this.ss = sunSprite(this.spaceSun, 14000, 1); this.ss.visible = false; s.add(this.ss);
    this.rk = rocket(ctx.livery); this.rk.position.y = 2.6; s.add(this.rk);
    this.fl = new THREE.PointLight(0xffb066, 0, 260, 1.6); s.add(this.fl);

    // Vapour cone that forms as the rocket squeezes the air near Max Q
    this.vc = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 6.2, 5.2, 48, 12, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { a: { value: 0 }, t: { value: 0 }, m: { value: T.puff } }, vertexShader: `varying vec2 u;varying vec3 n,e;void main(){u=uv;vec4 v=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-v.xyz);gl_Position=projectionMatrix*v;}`, fragmentShader: `uniform float a,t;uniform sampler2D m;varying vec2 u;varying vec3 n,e;void main(){float q=texture2D(m,vec2(fract(u.x*3.),u.y*.5+.25)).a*.5+texture2D(m,fract(vec2(u.x*5.+.3,u.y+t*2.))).a*.5;float f=1.-clamp(abs(dot(n,e)),0.,1.);gl_FragColor=vec4(vec3(1.),a*(.28+.72*f)*smoothstep(0.,.55,u.y)*(1.-smoothstep(.8,1.,u.y))*(.45+q));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); this.vc.position.y = 14; this.rk.add(this.vc);
    this.smoke = new Puffs(touch ? 320 : 620); this.fire = new Puffs(160, { add: true, map: T.glow }); this.ice = new Puffs(120, { map: T.glow }); s.add(this.smoke, this.fire, this.ice);
    const cl = this.clouds = new Puffs(150), q = storm ? 0.42 : night ? 0.16 : 1, n = storm ? 150 : m.wx === 'clear' || night ? 80 : 120;
    for (let i = 0; i < n; i++) { const a = r() * 6.28, R = Math.sqrt(r()) * 1900; cl.emit(Math.cos(a) * R, r.range(640, 860), Math.sin(a) * R - 200, 0, 0, 0, r.range(240, 560), 0, 1, storm ? 0.85 : 0.6, q, q, q * 1.04, 0, true); }
    s.add(cl); this.wind = new Streaks(70, new THREE.Vector3(190, 130, 120), 0xffffff, storm ? 0.3 : 0.2); s.add(this.wind);

    // Flight path: a line of rings that wanders with the seed.
    this.rings = []; const gap = 62, count = 40, amp = 13 + m.diff * 1.5; let x = 0;
    for (let i = 0; i < count; i++) {
      const y = 150 + i * gap; x = clamp(x + r.range(-1, 1) * amp, -46, 46); const R = Math.max(5.6, 9.6 - m.diff * 0.2 - i * 0.05);
      const o = new THREE.Mesh(new THREE.TorusGeometry(R, 0.22, 8, 56), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false })); o.rotation.x = Math.PI / 2; o.position.set(x, y, 0); s.add(o); this.rings.push({ o, x, y, R, hit: null });
    }
    this.lineG = new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 30, 0), ...this.rings.map(q => new THREE.Vector3(q.x, q.y, 0))]).getPoints(320));
    this.line = new THREE.Line(this.lineG, new THREE.LineDashedMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, dashSize: 3, gapSize: 3, fog: false })); this.line.computeLineDistances(); s.add(this.line);
    this.top = 150 + gap * (count - 1) + 60;

    this.t = -6; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.tilt = 0; this.thr = 0; this.hull = 100; this.stress = 0; this.got = 0; this.run = 0; this.maxQBad = 0; this.staged = 0; this.stageQ = 0; this.gust = 0; this.gustT = 0; this.nextGust = 5; this.bolts = []; this.nextBolt = 6; this.said = {}; this.cloudY = 750; this.sep = null; this.end = 0; this.count = 7;
    this.place(0.001);
  }
  buildGround(night) {
    const g = this.ground = new THREE.Group(); this.scene.add(g);
    const c = T.coast.clone(); c.repeat.set(5, 5); c.offset.set(-2, -2); c.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map: c, roughness: 0.95, metalness: 0 });
    this.wt = { value: 0 }; mat.onBeforeCompile = s => { s.uniforms.det = { value: T.soil }; s.uniforms.wv = { value: T.ice_n }; s.uniforms.wt = this.wt; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D det,wv;uniform float wt;float wtr;').replace('#include <map_fragment>', '#include <map_fragment>\nwtr=smoothstep(.012,.06,diffuseColor.b-diffuseColor.r);{float a=texture2D(det,vMapUv*190.).r,b=texture2D(det,vMapUv*37.).r;diffuseColor.rgb*=mix(1.,a*b*2.7,.75*(1.-wtr));}').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.22,wtr);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{vec2 w=texture2D(wv,vMapUv*150.+wt*.012).xy+texture2D(wv,vMapUv*410.-wt*.02).xy-1.;normal=normalize(normal+(viewMatrix*vec4(w.x,0.,w.y,0.)).xyz*.34*wtr);}'); };
    const p = new THREE.Mesh(new THREE.PlaneGeometry(25000, 25000), mat); p.rotation.x = -Math.PI / 2; p.receiveShadow = true; g.add(p);
    const con = new THREE.MeshStandardMaterial({ color: 0xa9a59c, roughness: 0.92, map: T.soil }), steel = new THREE.MeshStandardMaterial({ color: 0x9da3a8, roughness: 0.5, metalness: 0.6 }), red = new THREE.MeshStandardMaterial({ color: 0xb5432c, roughness: 0.6 }), dk = new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.8 });
    const A = (geo, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; g.add(o); return o; }, B = (w, h, d) => new THREE.BoxGeometry(w, h, d), C = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 48);
    A(C(46, 48, 0.8), con, 0, 0.3, 0); A(C(10, 13, 2), con, 0, 1.2, 0); A(C(3.4, 3.4, 0.5), dk, 0, 2.3, 0); A(B(12, 0.5, 60), dk, 0, 0.5, 34); A(B(9, 0.3, 300), con, -60, 0.2, 60, 0.9);
    // Service tower
    const tx = -8.5; for (const a of [-1, 1]) for (const b of [-1, 1]) A(B(0.42, 34, 0.42), red, tx + a * 2, 18, b * 2);
    for (let i = 0; i < 9; i++) { A(B(4.6, 0.22, 4.6), steel, tx, 3 + i * 3.8, 0); if (i < 8) for (const b of [-1, 1]) { const q = A(B(0.2, 5.3, 0.2), red, tx, 5 + i * 3.8, b * 2); q.rotation.z = (i % 2 ? 1 : -1) * 0.8; } }
    this.arms = [21.5, 25].map(y => A(B(5.6, 0.7, 1), steel, -4.6, y, 0)); A(B(1.6, 1.8, 1.6), new THREE.MeshStandardMaterial({ color: 0xf0f0ee, roughness: 0.5 }), -1.95, 25.2, 0).scale.set(0.01, 0.01, 0.01);
    for (const [x, z] of [[-30, -26], [32, -24], [0, 38]]) { A(C(0.25, 0.8, 58), steel, x, 29, z); A(C(0.1, 0.1, 8), steel, x, 61, z); const l = glow(0xff3322, 5, 0.9); l.position.set(x, 65, z); g.add(l); }
    const wt = A(new THREE.SphereGeometry(5, 32, 20), new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.4 }), 40, 27, 18); wt.scale.y = 0.8; for (let i = 0; i < 5; i++) A(C(0.35, 0.35, 25), steel, 40 + Math.cos(i * 1.257) * 3.4, 12.5, 18 + Math.sin(i * 1.257) * 3.4);
    for (let i = 0; i < 3; i++) A(new THREE.SphereGeometry(6, 32, 20), new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.35 }), -64 + i * 15, 7, -62); A(B(60, 46, 44), new THREE.MeshStandardMaterial({ color: 0xd9d9d4, roughness: 0.8 }), -420, 23, -360, 0.4); A(B(12, 34, 45), dk, -406, 17, -354, 0.4);
    const r = rng(9), t = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), 700), o = new THREE.Object3D(), col = new THREE.Color();
    for (let i = 0; i < 700; i++) { const a = r() * 6.28, R = 62 + Math.pow(r(), 1.5) * 330; const X = Math.cos(a) * R, Z = Math.sin(a) * R, front = Z > 0 && Math.abs(X) < Z * 1.2 && R < 240; o.position.set(X, front ? -20 : 0.6, Z); const k = r.range(1, 3.4); o.scale.set(k, k * r.range(0.5, 1), k); o.rotation.y = r() * 6; o.updateMatrix(); t.setMatrixAt(i, o.matrix); t.setColorAt(i, col.setHSL(r.range(0.2, 0.29), r.range(0.25, 0.42), r.range(0.1, 0.2))); } t.castShadow = t.receiveShadow = true; g.add(t);
    if (night) for (const [x, z] of [[26, 30], [-28, 30], [30, -20], [-26, -18]]) { const l = new THREE.SpotLight(0xe6efff, 5200, 120, 0.34, 0.6, 2); l.position.set(x, 3, z); l.target.position.set(0, 16, 0); g.add(l, l.target); const b = glow(0xe6efff, 7, 0.9); b.position.set(x, 3, z); g.add(b); }
  }
  say(k, t, n = 4) { if (this.said[k]) return; this.said[k] = 1; this.ctx.hud.say(t, n); }
  hurt(n, why) { if (this.end) return; this.hull = Math.max(0, this.hull - n * this.up.armour); this.ctx.gfx.shake(1.6); this.ctx.snd.bad(); this.ctx.hud.flash(); this.ctx.gfx.hurt = 1; if (this.hull <= 0) { this.why = why; this.fail(); } }
  fail() { this.end = -0.001; this.ctx.snd.boom(1, 900); this.ctx.gfx.shake(4); for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, b = Math.random() * 3 - 1.5, v = Math.random() * 34; this.fire.emit(this.x, this.y + 12, 0, Math.cos(a) * v, Math.sin(b) * v + this.vy * 0.4, Math.sin(a) * v, 8, 14, 1 + Math.random(), 0.9, 2.4, 1.1, 0.4, 1); this.smoke.emit(this.x, this.y + 12, 0, Math.cos(a) * v * 0.6, Math.sin(b) * v * 0.6, Math.sin(a) * v * 0.6, 7, 12, 3, 0.7, 0.2, 0.19, 0.18, 0.8); } this.rk.visible = false; }
  update(dt) {
    const { hud, snd, input } = this.ctx, m = this.m; this.t += dt; const t = this.t, p = this.p = clamp(this.y / this.top);
    if (t < 0) {
      const n = Math.ceil(-t); if (n !== this.count && n <= 5) { this.count = n; hud.big(String(n)); snd.beep(n === 1 ? 880 : 440, 0.18, 0.14); }
      this.thr = t > -2 ? (t + 2) / 2 * 0.7 : 0; this.arms.forEach(a => { a.position.x = lerp(-4.6, -9, smooth(-4, -1.5, t)); });
      if (t > -5.6) this.say('cd', 'Final poll complete. You are go for launch.', 4); if (t > -2) { this.say('ig', 'Ignition sequence start.', 2); this.ctx.gfx.shake(0.5); }
      input.tap();
    } else if (this.end >= 0) {
      if (!this.said.lift) { this.said.lift = 1; hud.big('Lift-off'); hud.say('Lift-off! Steer left and right to stay inside the rings.', 5); snd.boom(1, 700); this.ctx.gfx.shake(2.4); }
      const inQ = p > 0.27 && p < 0.4, ease = inQ && input.a; this.thr = damp(this.thr, ease ? 0.55 : 1, 5, dt);
      let vt = Math.min(58, 6 + t * 4.4) * (ease ? 0.72 : 1);
      if (this.staged === 1) { vt *= 0.62; }
      this.vy = damp(this.vy, vt, 1.6, dt); this.y += this.vy * dt;
      // Steering against the wind
      const air = clamp(1.15 - p * 1.7, 0, 1), want = input.x * 0.42;
      this.tilt = damp(this.tilt, want, 5 * this.up.agility, dt);
      if (air > 0 && t > this.nextGust) { const L = this.r() > 0.5 ? 1 : -1, wx = { clear: 5, night: 6, crosswind: 14, storm: 11 }[m.wx]; this.gustV = L * (wx + m.diff * 0.7) * this.r.range(0.7, 1.15); this.gustT = this.r.range(1.6, 2.8); this.nextGust = t + this.gustT + this.r.range(1.4, m.wx === 'crosswind' ? 2.2 : 4); if (Math.abs(this.gustV) > 5) hud.warn(`Gust ${Math.round(Math.abs(this.gustV) * 2.4)} knots`, L); }
      this.gustT -= dt; this.gust = damp(this.gust, this.gustT > 0 ? this.gustV * air : 0, 2.4, dt);
      this.vx += (Math.sin(this.tilt) * 78 * this.up.agility + this.gust - this.vx * 1.05) * dt; this.x += this.vx * dt;
      // Max Q
      if (inQ) { this.say('q', touch ? 'Max Q. Hold Ease to protect the hull.' : 'Max Q. Hold Space to ease the engines and protect the hull.', 5); hud.action('Ease', true); this.stress = clamp(this.stress + (ease ? -0.7 : 0.42) * dt); if (!ease) this.maxQBad += dt; if (this.stress > 0.55) { this.ctx.gfx.shake(0.7); if (this.stress >= 1) { this.stress = 0.6; this.hurt(14, 'The airframe broke up at Max Q.'); hud.say('Too much pressure. Ease the engines!', 2); } } }
      else { this.stress = damp(this.stress, 0, 2, dt); if (p >= 0.4) this.say('q2', 'Through Max Q. Go at throttle up.', 3); }
      // Staging: tap when the marker crosses the bright band
      if (p > 0.47 && this.staged === 0) { this.staged = 1; this.st = 0; input.tap(); snd.beep(300, 0.4, 0.1); this.rk.f1.set(0, dt); hud.say(touch ? 'Main engine cut-off. Tap Stage in the bright band.' : 'Main engine cut-off. Press Space in the bright band.', 4); }
      if (this.staged === 1) {
        this.st += dt; const v = this.st < 0.5 ? 0 : ((this.st - 0.5) * 0.62); hud.timing(v % 1, 0.62, 0.8); hud.action('Stage', true);
        if ((this.st > 0.5 && input.tap()) || v >= 2) { const k = v % 1, ok = v < 2 && k > 0.62 && k < 0.8; this.stageQ = v >= 2 ? 0 : ok ? 1 : clamp(1 - Math.abs(k - 0.71) * 2, 0.1, 0.7); this.staged = 2; hud.timing(null); hud.big(ok ? 'Clean separation' : v >= 2 ? 'Automatic staging' : 'Rough separation'); ok ? snd.good(10) : snd.boom(0.5); if (!ok) this.hurt(6, 'Staging failed.'); this.separate(); }
      }
      if (!inQ && this.staged !== 1) { hud.action(null); input.tap(); }
      if (this.staged === 2 && p > 0.6 && this.rk.tower.visible) { this.dropTower(); hud.say('Escape tower away. Look down when you can.', 4); }
      // Lightning
      if (this.storm && p < 0.38 && t > this.nextBolt) { this.nextBolt = t + this.r.range(3.1, 4.6) - m.diff * 0.06; this.addBolt(clamp(this.x + this.vx * 0.6 + this.r.range(-9, 9), -52, 52)); }
      // Rings
      for (const q of this.rings) {
        const dy = q.y - (this.y + 20);
        if (q.hit === null) { q.o.material.opacity = smooth(230, 60, dy) * 0.95; if (dy < 0) { q.hit = Math.abs(q.x - this.x) < q.R; if (q.hit) { this.got++; this.run++; this.best = Math.max(this.best || 0, this.run); snd.good(this.run); q.o.material.color.setHex(0x8ff0ff).multiplyScalar(2); hud.pop(this.run > 2 ? `+${this.run}` : '+1'); } else { this.run = 0; q.o.material.color.setHex(0xff5b2e); snd.beep(200, 0.12, 0.06); const far = Math.abs(q.x - this.x); if (far > 42) { hud.say('You are leaving the flight corridor. Steer back!', 2); this.hurt(7, 'Range safety ended the flight. You left the corridor.'); } } } }
        else { q.o.material.opacity = Math.max(0, q.o.material.opacity - dt * 1.7); if (q.hit) q.o.scale.addScalar(dt * 1.4); }
      }
      if (p > 0.9) this.say('near', 'Looking good. Stand by for engine cut-off.', 4);
      if (this.y >= this.top && !this.end) { this.end = 0.001; hud.big('Orbit'); hud.say('Engine cut-off. Welcome to space.', 5); snd.good(12); this.line.visible = false; }
    }
    if (this.end > 0) { this.end += dt; this.thr = damp(this.thr, 0, 6, dt); this.y += this.vy * dt; this.vy = damp(this.vy, 9, 1, dt); this.x += this.vx * dt; this.vx = damp(this.vx, 0, 1, dt); this.tilt = damp(this.tilt, 0, 2, dt); hud.action(null); if (this.end > 5.5) return this.finish(); }
    if (this.end < 0) { this.end -= dt; this.thr = 0; hud.action(null); hud.timing(null); if (this.end < -2.4) return this.done({ ok: false, why: this.why }); }
    this.place(dt);
    // Readouts
    const km = p < 0.02 ? p * 40 : Math.pow(p, 1.7) * 408; hud.read([['Speed', Math.round(clamp(Math.pow(p, 1.25)) * 27600 + Math.min(this.vy, 40) * 6 * (1 - p)).toLocaleString('en'), 'km/h'], ['Altitude', km < 10 ? km.toFixed(1) : Math.round(km), 'km'], ['Rings', this.got, '/ ' + this.rings.length]]); snd.mood(this.end ? 0.35 : p > 0.7 ? 0.5 : 0.55 + (p > 0.27 && p < 0.55 ? 0.35 : 0) + (this.storm ? 0.12 : 0));
    hud.bars([['Hull', this.hull / 100], ['Pressure', this.stress, this.stress > 0.5]]); hud.progress(p);
  }
  separate() { const s1 = this.rk.s1; this.scene.attach(s1); this.sep = { o: s1, vy: this.vy * 0.55, r: (Math.random() - 0.5) * 0.3 }; this.rk.f1.visible = this.rk.f1.spark.visible = false; for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28; this.smoke.emit(this.x, this.y + 17, 0, Math.cos(a) * 14, this.vy * 0.8, Math.sin(a) * 14, 2, 6, 1.3, 0.35, 1, 1, 1, 1); } }
  dropTower() { const o = this.rk.tower; this.rk.tower = { visible: false }; this.scene.attach(o); this.tw = { o, vx: 18, vy: this.vy + 40, r: 1.6 }; this.ctx.snd.boom(0.35, 1200); }
  addBolt(x) { const c = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 420, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false })); c.position.set(x, this.y + 80, 0); this.scene.add(c); this.bolts.push({ x, t: 0, c }); this.ctx.hud.warn('Lightning. Clear the column', x > this.x ? -1 : 1); this.ctx.snd.beep(1100, 0.3, 0.05, 'triangle'); }
  strike(b) {
    const g = [], y = this.y; for (let k = 0; k < 3; k++) { let px = b.x + (k ? (Math.random() - 0.5) * 10 : 0), pz = 0; for (let i = 0; i < 26; i++) { const nx = b.x + (Math.random() - 0.5) * 9, nz = (Math.random() - 0.5) * 9; g.push(px, y + 250 - i * 17, pz, nx, y + 250 - (i + 1) * 17, nz); px = nx; pz = nz; } }
    b.l = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(g, 3)), new THREE.LineBasicMaterial({ color: new THREE.Color(5, 6, 9), transparent: true, fog: false })); b.l.frustumCulled = false; this.scene.add(b.l); this.flashT = 1; this.ctx.snd.boom(1, 2400); this.ctx.gfx.shake(1.2);
    if (Math.abs(b.x - this.x) < 8.2) { this.hurt(24, 'A lightning strike took out the rocket.'); this.ctx.hud.say('We are hit! Shake it off and find the rings.', 3); }
  }
  place(dt) {
    const { rk, y, x, sky: S } = this, C = this.camera, gfx = this.ctx.gfx, night = this.night, asp = gfx.w / gfx.h, base = 2.6;
    rk.position.set(x, y + base, 0); rk.rotation.z = -this.tilt * 0.62;
    const first = this.staged < 2; if (first) rk.f1.set(this.staged === 1 || this.end < 0 ? 0 : this.thr, dt); else rk.f2.set(this.end ? this.thr : 1, dt);
    const lit = this.end < 0 ? 0 : first ? (this.staged === 1 ? 0 : this.thr) : this.thr * 0.35, fade = clamp(1 - y / 1300);
    this.fl.position.set(x, y + (first ? -3 : 12), 2); this.fl.intensity = lit * 5200 * (0.85 + Math.random() * 0.3) * (night ? 1.5 : 1);
    // Thin air lets the plume spread wide
    rk.f1.scale.x = rk.f1.scale.z = 1 + smooth(500, 1900, y) * 2.1; rk.f2.scale.x = rk.f2.scale.z = 1 + smooth(1100, 2300, y) * 1.1;
    this.wt.value += dt; const pq = this.p || 0, va = this.vc.material.uniforms; va.a.value = this.end < 0 ? 0 : smooth(0.24, 0.28, pq) * smooth(0.42, 0.37, pq) * (0.55 + 0.45 * Math.sin(this.t * 13) * Math.sin(this.t * 7.3)) * 0.85; va.t.value = this.t % 50; this.vc.visible = va.a.value > 0.01;
    if (this.t < 0 && Math.random() < dt * 26) this.smoke.emit(x + 1.2, y + base + (Math.random() < 0.5 ? 9.2 : 18.4), (Math.random() - 0.5) * 1.6, 2.4 + Math.random() * 2, -0.7, Math.random(), 0.7, 2.1, 2.2, 0.32, 1, 1, 1, 0.6);
    if (this.t > 0 && this.t < 5 && Math.random() < dt * 60) this.ice.emit(x + (Math.random() - 0.5) * 2.6, y + base + 3 + Math.random() * 16, 1 + Math.random(), (Math.random() - 0.5) * 4, -5, Math.random() * 3, 0.16 + Math.random() * 0.26, 0, 2, 0.95, 1, 1, 1, 0); this.ice.update(dt);
    // Exhaust
    if (lit > 0.05 && this.staged !== 1) {
      const low = y < 60 || this.t < 0, n = low ? 5 : 2, w = night ? 0.42 : this.storm ? 0.62 : 1;
      this.em = (this.em || 0) + dt * 60; while (this.em > 1) { this.em--; for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28; if (low) { const v = 16 + Math.random() * 34; this.smoke.emit(x + Math.cos(a) * 4, 2 + Math.random() * 3, Math.sin(a) * 4, Math.cos(a) * v, 1.5 + Math.random() * 6, Math.sin(a) * v + 8, 6, 9, 4 + Math.random() * 3, 0.55 * lit, w * (night ? 1.3 : 1), w * (night ? 1.05 : 0.97), w * 0.93, 0.7); }
        else if (first && fade > 0) this.smoke.emit(x + (Math.random() - 0.5) * 2, y - 9 - i * 3, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 5 + this.gust * 0.5, -10, (Math.random() - 0.5) * 5, 3.4, 5.5, 3.4, 0.4 * fade, w, w * 0.98, w * 0.95, 0.4); } }
    }
    this.smoke.update(dt); this.fire.update(dt);
    // Stage fragments
    if (this.sep) { const q = this.sep; q.vy -= 6 * dt; q.o.position.y += q.vy * dt; q.o.rotation.x += q.r * dt; q.o.rotation.z += q.r * 0.6 * dt; if (q.o.position.y < y - 400) q.o.visible = false; }
    if (this.tw) { const q = this.tw; q.vy -= 14 * dt; q.o.position.x += q.vx * dt; q.o.position.y += q.vy * dt; q.o.rotation.z -= q.r * dt; if (q.o.position.y < y - 300) q.o.visible = false; }
    // Lightning
    this.flashT = Math.max(0, (this.flashT || 0) - dt * 4); this.bolts = this.bolts.filter(b => { b.t += dt; b.c.position.y = y + 60; b.c.material.opacity = b.t < 1.35 ? 0.05 + 0.16 * (b.t / 1.35) * (0.6 + 0.4 * Math.sin(b.t * 30)) : 0; if (b.t > 1.35 && !b.l && this.end >= 0) this.strike(b); if (b.l) b.l.material.opacity = Math.random() * clamp(1.9 - b.t); if (b.t > 2) { this.scene.remove(b.c, b.l || b.c); return false; } return true; });
    // Air thins out: sky to black, ground to globe
    const thin = smooth(520, 1700, y), inCloud = Math.exp(-(((y + 10 - this.cloudY) / 95) ** 2)); this.ctx.hud.white(inCloud * (night ? 0.55 : 0.93), night ? '#0d1424' : this.storm ? '#aab2b8' : '#ffffff');
    const above = y > this.cloudY; this.ground.visible = !above; this.clouds.visible = y < this.cloudY + 260; this.earth.visible = above; this.ss.visible = y > 1100;
    S.material.uniforms.o.value = 1 - thin; S.visible = thin < 1; S.material.uniforms.dip.value = above ? 0.2 : 0; if (above && this.storm && !this.cleared) { this.cleared = 1; S.material.uniforms.top.value.set(0x2467b4); S.material.uniforms.hor.value.set(0xc4dced); this.ctx.hud.say('Above the weather. Beautiful.', 3); this.wind.material.opacity = 0.16; }
    this.stars.material.uniforms.o.value = Math.max(night ? 0.8 : 0, thin); this.scene.fog.density *= above ? 0 : 1; this.scene.environmentIntensity = lerp(this.storm && above ? 0.4 : this.scene.environmentIntensity, 0.22, thin * 0.05);
    const L = above ? this.spaceSun : this.sun; this.scene.userData.sun = L; if (above) this.scene.userData.flare = 0.9; this.dl.intensity = (above ? 3.4 : night ? 0.55 : this.storm ? 1.1 : 3.1) + this.flashT * 6; if (above) { this.dl.color.setHex(0xfff4e6); this.hemi.color.setHex(0x4a78b8); this.hemi.intensity = 0.55; }
    this.dl.target.position.set(x, y + 14, 0); this.dl.position.copy(this.dl.target.position).addScaledVector(L, 200);
    // Camera
    const D = 92 * Math.max(1, Math.pow(1 / asp, 0.42) * 0.92), pre = smooth(-6, 7, this.t), orb = this.end > 0 ? smooth(0, 5, this.end) : 0, a = lerp(0.55, 0.1, pre) + Math.sin(this.t * 0.05) * 0.1 * (1 - orb) + orb * 0.75, dist = lerp(D * 0.62, D, pre) * (1 - orb * 0.45), hi = lerp(4, lerp(14, 34, smooth(500, 1500, y)), pre) * (1 - orb * 0.2);
    this.cx = damp(this.cx ?? x, x, 4, Math.max(dt, 0.001)); C.position.set(this.cx * 0.94 + Math.sin(a) * dist, Math.max(3, y + hi), Math.cos(a) * dist); C.lookAt(this.cx * 0.97, y + lerp(16, 21, pre) - orb * 2, 0); gfx.frame(C, 50);
    S.position.copy(C.position); this.stars.position.copy(C.position); this.ss.position.copy(C.position).addScaledVector(this.spaceSun, 14000);
    const h = lerp(120, 1500, smooth(this.cloudY, this.top, y)); this.earth.position.set(C.position.x * 0.9, C.position.y - h - 9000, -1500 - (y - 700) * 0.4); this.earth.ball.rotation.y += dt * 0.004; this.earth.tick(dt);
    const ws = clamp(1 - y / 1500); this.wind.visible = this.t > 0 && ws > 0.05; this.wind.update(rk.position, new THREE.Vector3(this.gust * 9 + 0.01, -this.vy, 0), 0.055, dt);
    const snd = this.ctx.snd; snd.level('eng', lit * lerp(0.9, 0.22, smooth(400, 1900, y)), lerp(420, 130, smooth(300, 2000, y))); snd.level('air', Math.abs(this.gust) * 0.012 * ws, 500 + Math.abs(this.gust) * 30); snd.level('pad', smooth(1300, 2300, y) * 0.5); if (lit && this.t < 6 && this.t > -1) gfx.shake(0.55);
  }
  get cine() { return this.t < -2.6 || this.end !== 0; }
  attract(dt) { this.at = (this.at || 0) + dt; const C = this.camera, a = 0.95 - this.at * 0.045, tall = this.ctx.gfx.w < this.ctx.gfx.h, d = tall ? 62 : 44; this.t = -6; this.place(dt); C.position.set(Math.sin(a) * d, 3.2 + this.at * 0.25, Math.cos(a) * d); C.lookAt(tall ? 0 : -9, 14, 0); this.ctx.gfx.frame(C, 44); this.sky.position.copy(C.position); this.stars.position.copy(C.position); }
  finish() {
    const rr = this.got / this.rings.length, a = Math.round(rr * 1500), h = Math.round(this.hull * 4), s = Math.round(this.stageQ * 300), q = Math.round(300 * clamp(1 - this.maxQBad / 1.6));
    this.done({ ok: true, score: a + h + s + q, stat: { rings: this.got, run: this.best || 0, clean: this.stageQ === 1 ? 1 : 0 }, rows: [[`Rings, ${this.got} of ${this.rings.length}`, a], ['Hull left', h], ['Stage separation', s], ['Max Q handling', q]] });
  }
  dispose() { this.ctx.hud.white(0); freeScene(this.scene); }
}
