// Stage 2. Deep space: rocks, fuel cells and solar storms.
import * as THREE from 'three';
import { T, clamp, lerp, smooth, damp, rng, glow, Puffs, Streaks, freeScene } from './core.js';
import { planet, stars, sunSprite, ship, rockGeo } from './models.js';

const TRIP = { moon: ['Hour', 72], mars: ['Day', 210], europa: ['Day', 1980], titan: ['Day', 2560] };
export class Cruise {
  constructor(ctx, m, up, done) {
    Object.assign(this, { ctx, m, up, done }); const s = this.scene = new THREE.Scene(), r = this.r = rng(m.seed + 77); this.camera = new THREE.PerspectiveCamera(58, 1, 0.3, 40000);
    this.sun = new THREE.Vector3(-0.84, 0.44, 0.2).normalize(); const d = new THREE.DirectionalLight(0xfff3e2, 3.4); d.position.copy(this.sun).multiplyScalar(60); s.add(d, new THREE.HemisphereLight(0x5b78a8, 0x1a1512, 0.45)); s.environment = ctx.gfx.env; s.environmentIntensity = 0.3; s.userData.sun = this.sun; s.userData.flare = 1;
    s.add(this.stars = stars()); this.ss = sunSprite(this.sun, 14000); s.add(this.ss);
    this.home = planet('earth', 800, this.sun, 96); this.home.position.set(700, -180, 2000); this.home.rotation.y = 1.4; s.add(this.home);
    this.dest = planet(m.dest, 1000, this.sun, 128); this.dest.rotation.set(0.15, 2.2, 0.1); s.add(this.dest);
    if (m.dest === 'europa') { this.jup = planet('jupiter', 2600, this.sun, 96); this.jup.position.set(-5200, 1300, -9500); s.add(this.jup); }
    s.userData.occ = [this.home, this.dest]; if (this.jup) s.userData.occ.push(this.jup);
    this.sh = ship(ctx.livery); this.sh.scale.setScalar(1.05); s.add(this.sh);
    const bub = this.bub = new THREE.Mesh(new THREE.SphereGeometry(4.4, 40, 28), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, t: { value: 0 } }, vertexShader: `varying vec3 n,e,q;void main(){q=position;vec4 v=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-v.xyz);gl_Position=projectionMatrix*v;}`, fragmentShader: `uniform float a,t;varying vec3 n,e,q;void main(){float f=pow(clamp(1.-abs(dot(n,e)),0.,1.),2.6);float h=.5+.5*sin(q.y*7.+t*5.)*sin(q.x*7.-t*3.);gl_FragColor=vec4(vec3(.4,.85,1.)*(f*1.8+h*.07)*a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); s.add(bub);
    this.geos = [1, 2, 3, 4].map(k => rockGeo(k * 13 + m.seed % 50, 3, 0.55)); this.mats = [0x8a8178, 0x6d655e, 0x9c8a76].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, map: T.soil, normalMap: T.soil_n }));
    this.speed = new Streaks(150, new THREE.Vector3(90, 60, 240), 0xbfd4ee, 0.4); s.add(this.speed);
    this.dust = new Puffs(220); this.fire = new Puffs(260, { add: true, map: T.glow }); s.add(this.dust, this.fire);
    this.objs = []; this.x = this.y = this.vx = this.vy = 0; this.t = -3.6; this.dur = 66; this.hull = 100; this.en = 70; this.cells = 0; this.total = 0; this.near = 0; this.stormHit = 0; this.end = 0; this.said = {}; this.next = 0.5; this.cellNext = 3; this.storms = m.diff > 5 ? [0.3, 0.58, 0.84] : [0.38, 0.76]; this.storm = null; this.cam = new THREE.Vector3(9, 3, -12);
    this.update(0.0001);
  }
  say(k, t, n = 4) { if (!this.said[k]) { this.said[k] = 1; this.ctx.hud.say(t, n); } }
  spawn(kind, x, y, sz) {
    let o; if (kind === 'rock') { o = new THREE.Mesh(this.geos[Math.floor(this.r() * 4)], this.mats[Math.floor(this.r() * 3)]); o.scale.set(sz * this.r.range(0.8, 1.2), sz, sz * this.r.range(0.8, 1.3)); o.rotation.set(this.r() * 6, this.r() * 6, 0); }
    else { o = new THREE.Group(); const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.1, 6, 16), new THREE.MeshStandardMaterial({ color: 0x0b2a33, emissive: 0x37d9ff, emissiveIntensity: 2.6 })), a = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.07, 8, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 2.2, 2.7) })); o.add(c, a, glow(0x37d9ff, 6, 0.5)); this.total++; }
    o.position.set(x, y, -560); this.scene.add(o); this.objs.push({ o, kind, r: sz, sx: this.r.range(-1, 1), sy: this.r.range(-1, 1), vx: kind === 'rock' && this.m.diff > 2 ? this.r.range(-1, 1) * this.m.diff * 0.35 : 0 });
  }
  hurt(n, why) { if (this.end) return; this.hull = Math.max(0, this.hull - n * this.up.armour); this.ctx.gfx.shake(2.4); this.ctx.snd.boom(0.7, 900); this.ctx.hud.flash(); this.ctx.gfx.hurt = 1; if (this.hull <= 0) { this.why = why; this.end = -0.001; this.ctx.snd.boom(1, 1500); for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, b = Math.random() * 6.28, v = Math.random() * 14; this.fire.emit(this.x, this.y, 0, Math.cos(a) * v, Math.sin(b) * v, Math.sin(a) * v, 2, 5, 1.6, 1, 2, 1, 0.5, 1); } this.sh.visible = false; } }
  update(dt) {
    const { hud, snd, input, gfx } = this.ctx, m = this.m, r = this.r; this.t += dt; const t = this.t, p = this.p = clamp(t / this.dur), live = t > 0 && !this.end;
    const sp = live || this.end > 0 ? lerp(78, 112 + m.diff * 5, smooth(0, 0.8, p)) : 40, W = 19, H = 11.5;
    if (t < 0) this.say('go', `Engines lit. Next stop, ${m.destName}.`, 3.4); if (t > 0) this.say('fly', 'Dodge the rocks. Collect blue fuel cells to charge the shield.', 5);
    // Flight
    const ag = this.up.agility, ix = live ? input.x : 0, iy = live ? input.y : 0; this.vx = damp(this.vx, ix * 25 * ag, 5.5, dt); this.vy = damp(this.vy, iy * 20 * ag, 5.5, dt); this.x = clamp(this.x + this.vx * dt, -W, W); this.y = clamp(this.y + this.vy * dt, -H, H);
    const bank = this.sh; bank.position.set(this.x, this.y, 0); bank.rotation.set(this.vy * 0.018, -this.vx * 0.014, -this.vx * 0.026, 'YXZ'); this.sh.fl.set(0.75 + smooth(0, 1, p) * 0.2, dt);
    const sh = live && input.a && this.en > 0; if (sh) this.en = Math.max(0, this.en - 24 * dt / this.up.tank); else if (live) this.en = Math.min(100, this.en + 1.2 * dt); this.sa = damp(this.sa || 0, sh ? 1 : 0, 12, dt); this.bub.position.copy(bank.position); this.bub.material.uniforms.a.value = this.sa; this.bub.material.uniforms.t.value = t; this.bub.visible = this.sa > 0.02; if (sh && !this.was) snd.beep(320, 0.3, 0.08, 'sine', 640); this.was = sh; hud.action(live ? 'Shield' : null, !!this.storm);
    // Traffic
    if (live && p < 0.94) {
      if (t > this.next && !(this.storm && this.storm.t > 2.2)) { this.next = t + Math.max(0.24, 0.82 - m.diff * 0.035 - p * 0.18) * r.range(0.6, 1.3); const aim = r() < 0.42; this.spawn('rock', aim ? this.x + r.range(-5, 5) : r.range(-W - 5, W + 5), aim ? this.y + r.range(-4, 4) : r.range(-H - 4, H + 4), r.range(1.2, 2.4 + m.diff * 0.12) * (r() < 0.12 ? 2 : 1)); }
      if (t > this.cellNext) { this.cellNext = t + r.range(3, 4.4); this.spawn('cell', r.range(-W + 3, W - 3), r.range(-H + 2, H - 2), 1); }
      const k = this.storms.findIndex(q => p > q); if (!this.storm && k >= 0) { this.storms.splice(k, 1); this.storm = { t: 0 }; hud.say(input.touch ? 'Solar storm incoming! Hold Shield when it hits.' : 'Solar storm incoming! Hold Space when it hits.', 5); }
    }
    if (this.storm) {
      const q = this.storm; q.t += dt; const n = Math.ceil(4 - q.t); if (n > 0 && n !== q.n) { q.n = n; hud.warn(`Solar storm in ${n}`, 0); snd.beep(740, 0.12, 0.1, 'square'); }
      if (q.t > 4 && q.t < 6.6) { if (!q.hit) { q.hit = 1; snd.boom(0.7, 1400); hud.warn('Shield up!', 0); } gfx.shake(0.5); hud.white(0.13 + Math.random() * 0.05, '#ff9a4a'); for (let i = 0; i < 5; i++) this.fire.emit(-60 + r() * 10, r.range(-24, 24), r.range(-60, 14), 130, -8, 50, 3 + Math.random() * 5, 2, 0.9, 0.5, 2.4, 1.1, 0.35); if (!sh) { q.b = (q.b || 0) + dt; if (q.b > 0.42) { q.b = 0; this.stormHit++; this.hurt(9, 'Radiation from the solar storm overwhelmed the ship.'); hud.say('Shield! Get the shield up!', 1.5); } } }
      if (q.t > 6.6) { hud.white(0); this.storm = null; hud.warn(null); if (!this.end) hud.say('Storm has passed. Nice flying.', 3); }
    }
    this.objs = this.objs.filter(q => {
      const o = q.o, z0 = o.position.z; o.position.z += sp * dt; o.position.x += q.vx * dt; o.rotation.x += q.sx * dt; o.rotation.y += q.sy * dt;
      if (z0 < 2 && o.position.z >= -2 && !q.d) {
        const dx = o.position.x - this.x, dy = o.position.y - this.y, d = Math.hypot(dx, dy);
        if (q.kind === 'cell') { if (d < 3.6) { q.d = 1; this.cells++; this.en = Math.min(100, this.en + 24); snd.good(this.cells); hud.pop('Fuel cell'); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; this.fire.emit(o.position.x, o.position.y, 0, Math.cos(a) * 9, Math.sin(a) * 9, 6, 1.6, 0, 0.6, 0.9, 0.5, 1.8, 2.2, 1); } this.scene.remove(o); return false; } }
        else if (live && d < q.r + 1.25) { q.d = 1; for (let i = 0; i < 22; i++) { const a = Math.random() * 6.28, v = 4 + Math.random() * 12; this.dust.emit(o.position.x, o.position.y, 0, Math.cos(a) * v, Math.sin(a) * v, 14, 1, 3, 1.1, 0.7, 0.5, 0.46, 0.42, 1); } this.scene.remove(o); if (sh) { snd.boom(0.4, 1500); gfx.shake(0.8); hud.pop('Blocked'); this.en = Math.max(0, this.en - 6); } else this.hurt(Math.min(34, 13 + q.r * 3), 'An asteroid strike breached the hull.'); return false; }
        else if (live && d < q.r + 3.2 && !q.n) { q.n = 1; this.near++; hud.pop('Close call'); snd.beep(900, 0.08, 0.05); }
      }
      if (o.position.z > 40) { this.scene.remove(o); return false; } return true;
    });
    // The world ahead grows; home falls behind
    const g = lerp(0.012, 1, Math.pow(p, 2.6)), Z = -5200; const e = this.end > 0 ? smooth(0, 4.5, this.end) : 0; this.dest.scale.setScalar(Math.max(0.05, g * lerp(1.7, 2.7, e))); this.dest.position.set(lerp(260, 700, g), lerp(240, -180, g), Z); this.dest.ball.rotation.y += dt * 0.01; this.dest.tick(dt); if (this.jup) this.jup.ball.rotation.y += dt * 0.01; this.home.position.z += dt * (60 + p * 900); this.home.tick(dt);
    this.speed.update(this.sh.position, new THREE.Vector3(0, 0, sp * (live ? 1 : 0.6)), 0.05, dt); this.dust.update(dt); this.fire.update(dt);
    if (!this.end && p >= 1) { this.end = 0.001; hud.big(`${m.destName} ahead`); hud.say('Arrival burn complete. Preparing the lander.', 4); snd.good(12); hud.white(0); }
    // Camera: swing from the side view with Earth behind to the chase view
    const C = this.camera, k = smooth(-3.6, 0.4, t), asp = gfx.w / gfx.h, bk = 15.5 + (asp < 1 ? 3.5 : 0); const ca = lerp(3.75, 0, k), A = new THREE.Vector3(Math.sin(ca) * 15, 2.6 + Math.sin(k * 3.14) * 2, Math.cos(ca) * 15), B = new THREE.Vector3(this.x * 0.72, this.y * 0.72 + 4.1, bk + e * -4); const pos = A.lerp(B, k * k * k); C.position.lerp(pos, t < 0.5 ? 1 : 1 - Math.exp(-9 * dt)); const f = new THREE.Vector3(0, 0, 0).lerp(new THREE.Vector3(this.x * 0.86, this.y * 0.86 + 1.2, -30), k * k * k); C.lookAt(f); C.rotateZ(this.vx * -0.0016); gfx.frame(C, 58 + (sp - 78) * 0.12);
    this.stars.position.copy(C.position); this.ss.position.copy(C.position).addScaledVector(this.sun, 14000);
    snd.level('eng', 0.17 + (sp - 78) * 0.001, 150); snd.level('air', this.storm && this.storm.t > 4 ? 0.3 : sh ? 0.06 : 0, this.storm ? 900 : 1500); snd.level('pad', 0.7);
    const T0 = TRIP[m.dest]; hud.read([[T0[0], Math.round(p * T0[1]).toLocaleString('en'), '/ ' + T0[1].toLocaleString('en')], ['Speed', (24 + p * 18).toFixed(1), 'km/s'], ['Fuel cells', this.cells, '']]); snd.mood(this.end || t < 0 ? 0.3 : this.storm ? 0.95 : 0.5 + p * 0.28); hud.bars([['Hull', this.hull / 100], ['Shield', this.en / 100, this.en < 25]]); hud.progress(p);
    if (this.end > 0) { this.end += dt; if (this.end > 4.6) this.finish(); } else if (this.end < 0) { this.end -= dt; if (this.end < -2.2) this.done({ ok: false, why: this.why }); }
  }
  get cine() { return this.t < 0 || this.end !== 0; }
  attract(dt) {
    this.at = (this.at || 0) + dt; const C = this.camera, g = this.ctx.gfx, a = 3.5 + this.at * 0.05, tall = g.w < g.h, d = tall ? 17 : 11.5; this.sh.position.set(0, Math.sin(this.at * 0.6) * 0.12, 0); this.sh.rotation.set(0, 0, Math.sin(this.at * 0.4) * 0.06); this.sh.fl.set(0.5, dt); this.speed.update(this.sh.position, new THREE.Vector3(0, 0, 26), 0.05, dt); this.home.tick(dt);
    C.position.set(Math.sin(a) * d, 1.6 + this.at * 0.06, Math.cos(a) * d); C.lookAt(tall ? 0 : Math.cos(a) * -3.4, tall ? -2.4 : 0, tall ? 0 : Math.sin(a) * 3.4); g.frame(C, 48); this.stars.position.copy(C.position); this.ss.position.copy(C.position).addScaledVector(this.sun, 14000);
  }
  finish() { const c = Math.round(clamp(this.cells / Math.max(1, this.total * 0.85)) * 1100), h = Math.round(this.hull * 7), s = Math.max(0, 500 - this.stormHit * 110), n = Math.min(200, this.near * 20); this.done({ ok: true, score: c + h + s + n, stat: { cells: this.cells, near: this.near, storm: this.stormHit ? 0 : 1 }, rows: [[`Fuel cells, ${this.cells} of ${this.total}`, c], ['Hull left', h], ['Solar storms', s], [`Close calls, ${this.near}`, n]] }); }
  dispose() { this.ctx.hud.white(0); freeScene(this.scene); this.geos.forEach(g => g.dispose()); }
}
