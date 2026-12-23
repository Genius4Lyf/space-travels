// Stage 3. Set the lander down gently, on target, with fuel to spare.
import * as THREE from 'three';
import { clamp, lerp, smooth, damp, freeScene, touch } from './core.js';
import { lander } from './models.js';
import { surface, beam, pad } from './surface.js';

export class Landing {
  constructor(ctx, m, up, done) {
    Object.assign(this, { ctx, m, up, done }); this.s = surface(ctx, m); this.scene = this.s.scene; this.camera = new THREE.PerspectiveCamera(52, 1, 0.4, 40000); const r = this.s.r;
    this.o = lander(ctx.livery); this.scene.add(this.o); this.pad = pad(this.s); this.scene.add(this.pad); this.beam = beam(0xff7a4a, 170, 1.1); this.beam.position.y = this.s.height(0, 0); this.scene.add(this.beam);
    const a = r.range(-0.9, 0.9), d = 60 + m.diff * 5; this.p = new THREE.Vector3(Math.sin(a) * d, 190, Math.cos(a) * d * 0.9 + 12); this.v = new THREE.Vector3(-Math.sin(a) * 4, -7, -5); this.tx = this.tz = 0; this.thr = 0; this.fuel = 100; this.t = 0; this.state = 0; this.said = {}; this.hull = 100;
    this.mark = new THREE.Group(); const mm = new THREE.MeshBasicMaterial({ color: 0x8ff0ff, transparent: true, opacity: 0.9, depthTest: false, fog: false }); this.mm = mm; this.mark.add(new THREE.Mesh(new THREE.RingGeometry(3.3, 3.7, 40).rotateX(-Math.PI / 2), mm)); for (let i = 0; i < 4; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 2).rotateX(-Math.PI / 2), mm); q.position.set(Math.sin(i * 1.571) * 4.6, 0, Math.cos(i * 1.571) * 4.6); q.rotation.y = i * 1.571; this.mark.add(q); } this.mark.renderOrder = 5; this.scene.add(this.mark);
    this.lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]); this.drop = new THREE.Line(this.lg, new THREE.LineBasicMaterial({ color: 0x8ff0ff, transparent: true, opacity: 0.3, fog: false })); this.drop.frustumCulled = false; this.scene.add(this.drop);
    this.light = new THREE.PointLight(0xcfe0ff, 0, 60, 1.8); this.scene.add(this.light); this.cam = null; this.update(0.0001);
  }
  say(k, t, n = 4) { if (!this.said[k]) { this.said[k] = 1; this.ctx.hud.say(t, n); } }
  update(dt) {
    const { hud, snd, input, gfx } = this.ctx, { p, v, s, m } = this, W = s.W; this.t += dt; const live = this.state === 0;
    const gh = s.height(p.x, p.z), alt = p.y - gh, on = live && input.a && this.fuel > 0, Amax = W.g + 4.1; this.thr = damp(this.thr, on ? 1 : 0, 9, dt); if (on) this.fuel = Math.max(0, this.fuel - 3.05 * dt / this.up.tank);
    if (live) {
      this.say('go', touch ? 'Lander free. Hold Thrust to brake, use the stick to drift to the pad.' : 'Lander free. Hold Space to brake, use the arrow keys to drift to the pad.', 6); if (this.t > 7) this.say('b', 'Touch down slower than 3 metres per second.', 4); if (alt < 45) this.say('c', 'Kicking up some dust. Easy now.', 3); if (this.fuel < 25) this.say('f', 'Fuel at 25 percent. Get it down.', 3);
      if (m.dest === 'europa' && m.hard) this.geyser(dt, alt);
      const ag = this.up.agility, tm = 0.4; this.tx = damp(this.tx, input.x * tm, 4 * ag, dt); this.tz = damp(this.tz, -input.y * tm, 4 * ag, dt);
      const T = this.thr * Amax; v.x += (Math.sin(this.tx) * T + input.x * 2.1 * ag + s.wind.x * 0.55) * dt; v.z += (Math.sin(this.tz) * T - input.y * 2.1 * ag + s.wind.z * 0.55) * dt; v.y += (T * Math.cos(this.tx) * Math.cos(this.tz) - W.g) * dt;
      const dr = Math.exp(-0.13 * dt); v.x *= dr; v.z *= dr; if (p.y > 230 && v.y > 0) v.y *= Math.exp(-2 * dt); p.addScaledVector(v, dt);
      const R = Math.hypot(p.x, p.z); if (R > 210) { this.say('far', 'You are drifting off site. Turn back.', 3); v.x -= p.x / R * 5 * dt; v.z -= p.z / R * 5 * dt; }
      if (p.y <= s.height(p.x, p.z) + 0.05) this.touch();
    } else { this.tx = damp(this.tx, 0, 6, dt); this.tz = damp(this.tz, 0, 6, dt); }
    this.o.position.copy(p); this.o.rotation.set(this.tz * 0.9, 0, -this.tx * 0.9); if (this.state === 1) { const n = this.n; this.o.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), smooth(0, 0.6, this.t - this.t1)); }
    this.o.fl.set(this.thr, dt); this.light.position.set(p.x, p.y + 0.6, p.z); this.light.intensity = this.thr * 260;
    if (this.thr > 0.2 && alt < 34) { const n = (34 - alt) / 34 * 3.4 * this.thr; for (let i = 0; i < n; i++) if (Math.random() < 0.75) { const a = Math.random() * 6.28, q = 9 + Math.random() * 20; const x = p.x + Math.cos(a) * 2, z = p.z + Math.sin(a) * 2; s.dust.emit(x, s.height(x, z) + 0.4, z, Math.cos(a) * q, 0.6 + Math.random() * 2, Math.sin(a) * q, 1.8, 4.5, 1.5 + Math.random(), 0.34, ...W.dust, W.top ? 0.9 : 0.25); } }
    const vis = live && alt > 2; this.mark.visible = this.drop.visible = vis; this.mark.position.set(p.x, gh + 0.35, p.z); const over = Math.hypot(p.x, p.z) < 9.5; this.mm.color.setHex(over ? 0x9dffb0 : 0x8ff0ff); const sc = 1 + alt * 0.006; this.mark.scale.setScalar(sc); this.lg.setFromPoints([p, this.mark.position]); this.pad.tick(this.t); this.beam.material.uniforms.a.value = smooth(6, 60, alt) * 0.9 + 0.05; this.beam.visible = live;
    // Camera
    const asp = gfx.w / gfx.h, D = (asp < 1 ? 1.3 : 1), hi = smooth(20, 160, alt), C = this.camera; let want, look;
    if (live || this.state === 2) { want = new THREE.Vector3(p.x * 0.96, p.y + lerp(7.5, 34, hi) * D, p.z + lerp(27, 36, hi) * D); look = new THREE.Vector3(lerp(p.x, 0, 0.12), p.y - lerp(-2.8, 16, hi), lerp(p.z, 0, 0.12) - lerp(2, 12, hi)); }
    else { const k = (this.t - this.t1) * 0.14 + 0.4; want = new THREE.Vector3(p.x + Math.sin(k) * 21 * D, p.y + 4.6, p.z + Math.cos(k) * 21 * D); look = new THREE.Vector3(p.x, p.y + 4.2, p.z); }
    const g2 = s.height(want.x, want.z) + 1.6; if (want.y < g2) want.y = g2; if (!this.cam) { this.cam = want.clone(); this.lk = look.clone(); } this.cam.lerp(want, 1 - Math.exp(-5 * dt)); this.lk.lerp(look, 1 - Math.exp(-7 * dt)); C.position.copy(this.cam); C.lookAt(this.lk); gfx.frame(C, 52); s.update(dt, C, p);
    if (this.thr > 0.4) gfx.shake(0.16 + smooth(30, 0, alt) * 0.2);
    const vh = Math.hypot(v.x, v.z), bad = -v.y > 3 && alt < 60; snd.level('eng', this.thr * 0.5, 260); snd.level('air', W.wind ? s.wind.length() * 0.05 : 0, 480); snd.level('pad', 0.35);
    snd.mood(live ? clamp(0.75 - alt / 330, 0.3, 0.75) : 0.3); hud.read([['Descent', live ? Math.max(0, -v.y).toFixed(1) : '0.0', 'm/s', bad], ['Height', live ? Math.max(0, Math.round(alt)) : 0, 'm'], ['Sideways', live ? vh.toFixed(1) : '0.0', 'm/s', vh > 2.4 && alt < 60]]); hud.bars([['Fuel', this.fuel / 100, this.fuel < 25], ['Target', clamp(1 - Math.hypot(p.x, p.z) / 90)]]); hud.progress(clamp(1 - alt / 190)); hud.action(live ? 'Thrust' : null, live && -v.y > 4 + alt * 0.12);
    if (live && alt < 60 && -v.y > 3 + alt * 0.16) { if ((this.al = (this.al || 0) - dt) <= 0) { this.al = 0.35; snd.beep(620, 0.1, 0.07, 'square'); } }
    if (this.state && this.t - this.t1 > (this.state === 1 ? 5 : 2.6)) { if (this.state === 1) this.finish(); else this.done({ ok: false, why: this.why }); }
  }
  geyser(dt, alt) { const s = this.s; this.gt = (this.gt ?? 4) - dt; if (this.gt < 0 && alt < 95) { this.gt = s.r.range(4.6, 6.6); this.gz = { x: this.p.x + this.v.x * 1.6 + s.r.range(-13, 13), z: this.p.z + this.v.z * 1.6 + s.r.range(-13, 13), t: 0 }; this.ctx.hud.warn('Geyser below. Move clear', this.gz.x > this.p.x ? -1 : 1); this.ctx.snd.beep(240, 0.5, 0.08); } const g = this.gz; if (!g) return; g.t += dt; const y = s.height(g.x, g.z); if (g.t < 1.5) { if (Math.random() < 0.5) s.dust.emit(g.x, y, g.z, 0, 6, 0, 2, 3, 1, 0.5, 1.2, 1.4, 1.6, 0); } else if (g.t < 3.1) { for (let i = 0; i < 3; i++) s.dust.emit(g.x + Math.random() * 2, y, g.z + Math.random() * 2, (Math.random() - 0.5) * 9, 65 + Math.random() * 40, (Math.random() - 0.5) * 9, 4, 7, 1.8, 0.5, 1.2, 1.35, 1.5, 0.2); const dx = this.p.x - g.x, dz = this.p.z - g.z, d = Math.hypot(dx, dz); if (d < 9) { this.v.y += 6.5 * dt; this.v.x += dx / (d + 0.1) * 15 * dt; this.v.z += dz / (d + 0.1) * 15 * dt; this.ctx.gfx.shake(1); } } }
  touch() {
    const { v, p, s } = this, vy = -v.y, vh = Math.hypot(v.x, v.z), n = this.n = s.normal(p.x, p.z), { hud, snd, gfx } = this.ctx; p.y = s.height(p.x, p.z); this.t1 = this.t; this.vy = vy; this.vh = vh; const lim = this.up.armour < 1 ? 5.8 + (1 - this.up.armour) * 3 : 5.8;
    if (vy > lim || vh > 5 || n.y < 0.83) { this.state = 2; this.why = vy > lim ? `You hit the ground at ${vy.toFixed(1)} m/s. Brake earlier.` : vh > 5 ? `You were sliding sideways at ${vh.toFixed(1)} m/s and tipped over.` : 'The slope was too steep and the lander tipped over.'; this.o.visible = false; snd.boom(1, 1200); gfx.shake(4); hud.flash(); gfx.hurt = 1; for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, q = Math.random() * 22; s.dust.emit(p.x, p.y + 2, p.z, Math.cos(a) * q, Math.random() * 16, Math.sin(a) * q, 4, 7, 2.4, 0.7, ...(i % 3 ? s.W.dust : [2.2, 1, 0.4]), 0.9); } hud.big('Lander lost'); }
    else { this.state = 1; const soft = vy < 3 && vh < 2.2; snd.boom(soft ? 0.35 : 0.8, 300); gfx.shake(soft ? 0.8 : 2.2); if (soft) snd.good(12); hud.big(vy < 1.5 ? 'Perfect touchdown' : soft ? 'Touchdown' : 'Hard landing'); hud.say(`Contact light. Engine stop. Welcome to ${s.W.name}.`, 5); }
    v.set(0, 0, 0);
  }
  get cine() { return this.t < 2.2 || this.state !== 0; }
  attract(dt) {
    this.at = (this.at || 0) + dt; const C = this.camera, g = this.ctx.gfx, p = this.p, a = 0.75 + this.at * 0.05, tall = g.w < g.h, d = tall ? 25 : 18; this.o.fl.set(0.25, dt); this.mark.visible = this.drop.visible = this.beam.visible = false;
    C.position.set(p.x + Math.sin(a) * d, p.y + 7, p.z + Math.cos(a) * d); C.lookAt(p.x - (tall ? 0 : Math.cos(a) * 5), p.y + (tall ? -1.5 : 2), p.z + (tall ? 0 : Math.sin(a) * 5)); g.frame(C, 46); this.s.update(dt, C, p);
  }
  finish() { const d = Math.hypot(this.p.x, this.p.z), a = Math.round(900 * clamp(1 - (this.vy - 1) / 4.8)), b = Math.round(900 * clamp(1 - Math.max(0, d - 2.5) / 42)), c = Math.round(500 * clamp(this.fuel / 55)), e = Math.round(200 * clamp(1 - this.vh / 4)); this.ctx.site = { x: this.p.x, z: this.p.z }; this.done({ ok: true, score: a + b + c + e, stat: { pad: d, soft: this.vy, fuel: this.fuel }, rows: [[`Touchdown at ${this.vy.toFixed(1)} m/s`, a], [`${d.toFixed(0)} m from the pad centre`, b], ['Fuel left', c], ['Steady hands', e]] }); }
  dispose() { freeScene(this.scene); }
}
