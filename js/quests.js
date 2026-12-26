// The story walks. Each one runs on top of the moonwalk in eva.js: it says where to go, what the button does, and takes the camera for its big moment.
import * as THREE from 'three';
import { clamp, lerp, smooth, damp, glow, touch, canvasTex } from './core.js';
import { lander, rockGeo } from './models.js';
import { beam } from './surface.js';
import { relic, Walker, sing, phrase, HUES } from './wonders.js';
import { Flag, drape, flagName } from './flags.js';
import { board } from './field.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), AIM = 0.36, dir = a => [Math.sin(a), -Math.cos(a)], KEY = touch ? 'the button' : 'Space';
class Quest {
  constructor(e, dur) { this.e = e; this.ctx = e.ctx; this.dur = dur * e.up.suit; this.p = 0; this.i = 0; this.c = 0; this.wait = 0; this.said = {}; this.once = {}; this.near = null; this.label = 'Signal'; this.fx = []; }
  get who() { return this.ctx.who?.() || flagName(Flag.code); }
  say(k, t, n = 5) { if (!this.said[k]) { this.said[k] = 1; this.ctx.hud.say(t, n); } }
  at(k, t, fn) { if (this.c >= t && !this.once[k]) { this.once[k] = 1; fn(); } }
  // Clear, fairly level ground near a bearing and a distance from the lander
  spot(a, d, r = 5) { const { s } = this.e; let best = null, bs = 1e9; for (let i = 0; i < 60; i++) { const A = a + (i % 7 - 3) * 0.05, D = d + Math.floor(i / 7) * 1.4, [x, z] = dir(A).map(q => q * D), hit = s.solid.some(q => Math.hypot(x - q[0], z - q[1]) < q[2] * 1.2 + r), y = s.height(x, z), sl = Math.abs(s.height(x + r, z) - y) + Math.abs(s.height(x - r, z) - y) + Math.abs(s.height(x, z + r) - y) + Math.abs(s.height(x, z - r) - y), k = sl + (hit ? 50 : 0) + i * 0.02; if (k < bs) { bs = k; best = V(x, y, z); } } return best; }
  far(q) { return Math.hypot(q.x - this.e.p.x, q.z - this.e.p.z); }
  breathe(dt) { const { e } = this, { hud, snd } = this.ctx; e.o2 -= 100 / this.dur * dt; if (e.o2 < 25) this.say('o2', 'Oxygen at 25 percent. Hurry.', 3); if (e.o2 <= 0) this.lose('Your oxygen ran out.', 'Out of oxygen'); }
  lose(why, big) { const { e } = this; if (e.state) return; e.state = 2; e.t1 = e.t; e.why = why; this.act = null; this.hold = false; this.ctx.hud.timing(null); this.ctx.hud.big(big); this.ctx.snd.bad(); }
  // Hold the button at a place until it is done
  work(dt, secs, word) { this.hold = true; this.act = word; if (this.ctx.input.a) { this.wait += dt / secs; this.e.act = word === 'Wipe' || word === 'Dig' ? 'low' : 'offer'; this.e.effort = 1; return true; } this.wait = Math.max(0, this.wait - dt * 0.3); return false; }
  free() { if (this.hold) this.latch = true; this.hold = false; this.act = null; this.wait = 0; this.ctx.input.tap(); }
  shoot(C, w, l, fov = 50) { const { s } = this.e; w.y = Math.max(w.y, s.height(w.x, w.z) + 0.35); C.position.copy(w); C.lookAt(l); this.ctx.gfx.frame(C, fov); }
  clear() { const { e } = this; e.hz.forEach(h => { if (h.o) e.scene.remove(h.o); if (h.b) e.scene.remove(h.b); }); e.hz = []; this.hz = false; }
  stand() { const { e } = this; e.v.x = e.v.z = 0; e.act ||= 'awe'; }
  dust(p, n, v, up, size = 1) { const { s } = this.e; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = v * (0.4 + Math.random()); s.dust.emit(p.x + Math.cos(a), p.y + 0.3, p.z + Math.sin(a), Math.cos(a) * q, up * Math.random(), Math.sin(a) * q, size, size * 1.8, 1.4 + Math.random(), 0.5, ...s.W.dust, 0.6); } }
  dim(k) { // How much of the ordinary light is left
    const { s } = this.e, u = s.scene.userData; this.l0 ||= { d: s.dl.intensity, e: s.scene.environmentIntensity, h: s.scene.children.find(o => o.isHemisphereLight), st: u.st?.material.uniforms.o.value }; this.l0.hi ??= this.l0.h.intensity; s.dl.intensity = this.l0.d * k; s.scene.environmentIntensity = lerp(this.l0.e * 0.5, this.l0.e, k); this.l0.h.intensity = this.l0.hi * lerp(0.12, 1, k); if (u.st) u.st.material.uniforms.o.value = this.l0.st * k; for (const q of u.ss || []) q.visible = k > 0.5; if (u.earth) u.earth.visible = k > 0.5; u.vis = k > 0.5 ? 1 : 0;
  }
}

/* ---------- 1. The Moon: something under the flags is calling ---------- */
class MoonQuest extends Quest {
  constructor(e) {
    super(e, 210); const { s } = e; this.w = this.spot(AIM + 2.45, 74, 6); this.g = this.spot(AIM, 45, 5);
    // A lander nobody sent, in the player's own colours, half sunk and grey with age
    const l = this.wreck = lander(this.ctx.livery); l.traverse(o => { if (o.material && !o.isSprite && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.36).lerp(new THREE.Color(0x5c5a57), 0.35); o.material.metalness = Math.min(o.material.metalness ?? 0, 0.35); o.material.roughness = 0.95; } }); l.position.set(this.w.x, this.w.y - 1.7, this.w.z); l.rotation.set(0.2, 1.1, -0.3); s.scene.add(l); s.solid.push([this.w.x, this.w.z, 3.2]);
    const m = this.mark = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5 / Flag.ratio), new THREE.MeshStandardMaterial({ map: Flag.tex, color: 0x9a948c, roughness: 1, transparent: true, opacity: 0, side: THREE.DoubleSide })), out = V(-this.w.x, 0, -this.w.z).normalize(); m.position.copy(this.w).addScaledVector(out, 3.3); m.position.y += 1.9; m.lookAt(m.position.clone().add(out).setY(m.position.y + 0.1)); s.scene.add(m); this.plate = m.position.clone();
    this.r = relic(HUES[0], 2.6); this.r.position.set(this.g.x, this.g.y - 7, this.g.z); this.r.visible = false; s.scene.add(this.r); this.ping = 0; this.lost = 0;
  }
  target() { return this.i < 2 ? this.w : this.g; }
  stat() { return ['Signal', Math.round(this.sg * 100), '%']; }
  bar() { return ['Signal', this.sg]; }
  tick(dt, live) {
    const { e } = this, { hud, snd, gfx } = this.ctx; if (this.i >= 4) return this.wake(dt); if (!live) { this.free(); return; } this.breathe(dt); this.hold = false; this.act = null; const q = this.target(), d = this.far(q), a = Math.atan2(q.x - e.p.x, q.z - e.p.z), fw = Math.atan2(-Math.sin(e.yaw), -Math.cos(e.yaw)), al = Math.cos(a - fw);
    this.sg = damp(this.sg || 0, clamp(1.02 - d / 135) * (0.42 + 0.58 * smooth(-0.6, 1, al)), 5, dt); this.ping -= dt; if (this.ping < 0) { this.ping = lerp(1.7, 0.13, this.sg); snd.beep(lerp(330, 1250, this.sg), 0.09, 0.06 + this.sg * 0.05, 'triangle'); } this.lost += dt; this.near = this.lost > 26 || d < 12 ? q : null; this.p = this.i * 0.22 + (1 - clamp(d / 90)) * 0.2;
    if (e.t > 0.4) this.say('a', 'We are picking up a signal out there. It is not one of ours.', 5); if (e.t > 6.5) this.say('b', 'Turn until the tone climbs, then walk. The louder it gets, the closer you are.', 6);
    if (this.i === 0 && d < 9) { this.i = 1; this.say('c', 'That is one of our landers. But we never sent one here.', 5); snd.beep(110, 1.4, 0.12, 'triangle', 80); }
    if (this.i === 1 && d < 6.6) { this.say('d', `There is something under the dust. Hold ${KEY} to wipe it clean.`, 5); if (this.work(dt, 2.2, 'Wipe') && Math.random() < 0.4) this.dust(this.plate, 1, 1.4, 1, 0.3); this.mark.material.opacity = Math.max(this.mark.material.opacity, clamp(this.wait)); if (this.wait >= 1) { this.free(); this.i = 2; this.lost = 0; this.hz = true; e.nh = 9; hud.big('Your own flag'); snd.boom(0.5, 300); hud.say('That is your flag. This hull has been here for thousands of years.', 6); } }
    if (this.i === 2) { if (this.lost > 7) this.say('e', 'The signal moved. It is coming from the flags. Watch the sky on the way.', 5); if (d < 4) { this.i = 3; this.clear(); this.say('f', `Right under your feet. Hold ${KEY} to dig.`, 5); } }
    if (this.i === 3) { if (d > 6) { this.i = 2; this.wait = 0; } else if (this.work(dt, 4, 'Dig')) { this.stand(); gfx.shake(0.25 + this.wait * 0.7); if (Math.random() < 0.6) this.dust(this.g, 2, 2.4, 3.4, 0.5); if (Math.random() < dt * 5) snd.boom(0.1 + this.wait * 0.25, 200); } this.p = 0.66 + this.wait * 0.14; if (this.wait >= 1) { this.free(); this.i = 4; this.c = 0; this.lock = true; this.near = null; } }
  }
  wake(dt) {
    const { e } = this, { hud, snd, gfx } = this.ctx, g = this.g, r = this.r; this.c += dt; const c = this.c; this.near = null; this.stand(); this.p = 0.8 + clamp(c / 20) * 0.2; snd.mood(c > 4.6 && c < 13 ? 0.05 : 0.6);
    this.at('up', 0, () => { r.visible = true; snd.boom(0.9, 240); gfx.shake(2); const k = V(e.p.x - g.x, 0, e.p.z - g.z); if (k.length() < 0.5) k.set(0, 0, 1); k.setLength(6.4); this.to = V(g.x + k.x, 0, g.z + k.z); });
    if (c < 1.4) { e.p.x = damp(e.p.x, this.to.x, 3, dt); e.p.z = damp(e.p.z, this.to.z, 3, dt); } e.face = Math.atan2(-(g.x - e.p.x), -(g.z - e.p.z)); r.position.set(g.x, g.y - 5 + smooth(0.4, 4.4, c) * 11.4, g.z); if (c < 3.4) { gfx.shake(0.8); if (Math.random() < 0.7) this.dust(g, 3, 5, 6, 0.9); }
    const dark = c > 4.7 && c < 13.2; if (dark !== this.dark) { this.dark = dark; this.dim(dark ? 0 : 1); snd.boom(1, dark ? 120 : 900); if (dark) { snd.quiet(); hud.white(0); } } if (c > 12.7 && c < 14.6) hud.white(clamp(1 - Math.abs(c - 13.2) * 1.5), '#dff6ff'); else if (c > 14.6) hud.white(0);
    r.set(smooth(5.4, 7.4, c) * 0.9 * (1 - smooth(12.6, 13.2, c)), c, c > 13.2 ? 0.07 : lerp(0.15, 1.15, smooth(4.6, 6, c))); if (c > 13.2) { r.scale.setScalar(0.34); r.position.set(e.p.x, e.p.y + 2.7 + Math.sin(c * 2) * 0.06, e.p.z).addScaledVector(V(g.x - e.p.x, 0, g.z - e.p.z).normalize(), 0.9); r.light.intensity = 5; }
    // On a world with no air, every flag starts to move
    const cl = e.field.flags[0]?.o.children[2].geometry; if (cl && c > 5) drape(cl, c < 13.2 ? c * 1.6 : 0, c < 13.2);
    [6, 6.45, 6.9, 7.35, 7.8].forEach((t, i) => this.at('n' + i, t, () => { sing(snd, i, 0.16, 1.8); gfx.shake(0.3); })); this.at('name', 8.7, () => { hud.big(this.who); snd.boom(0.8, 160); phrase(snd, 5, 150); }); this.at('l1', 9.6, () => hud.say(`It is one word, over and over. It is saying ${this.ctx.who?.() ? 'your name' : 'the name of your home'}.`, 3.4));
    this.at('l2', 14.2, () => hud.say('Come in! Come in! You went dark. That was eleven hours ago!', 5)); this.at('fin', 19, () => { e.state = 1; e.t1 = e.t - 9; });
  }
  film(dt, C) {
    if (this.i < 4) return; const c = this.c, g = this.g, { p } = this.e, b = V(p.x - g.x, 0, p.z - g.z).normalize(), s = V(-b.z, 0, b.x), tall = this.ctx.gfx.w < this.ctx.gfx.h, k = tall ? 1.35 : 1; if (this.e.state === 1) this.e.flag.visible = false;
    if (c < 4.7) this.shoot(C, V(p.x, p.y + 1.5, p.z).addScaledVector(b, 5.5 * k).addScaledVector(s, 2.6), V(g.x, g.y + 1 + smooth(0.4, 4.4, c) * 4.4, g.z), 56);
    else if (c > 10.7 && c < 13.2) this.shoot(C, V(g.x, g.y + 1.3, g.z).addScaledVector(b, -4.5 * k).addScaledVector(s, 2 - (c - 10.7) * 0.5), V(p.x, p.y + 2.6, p.z).addScaledVector(b, 6), 66);
    else if (c < 13.2) { const a = (c - 4.7) * 0.09; this.shoot(C, V(p.x, p.y + 0.7 + a, p.z).addScaledVector(b, 7.5 * k).addScaledVector(s, -5 + a * 9), V(g.x, g.y + 4.4, g.z), 64); }
    else this.shoot(C, V(p.x, p.y + 1.7, p.z).addScaledVector(b, -4 * k).addScaledVector(s, 1.7), V(p.x, p.y + 1.6, p.z), 44);
  }
  finish() { const { e } = this, o = Math.round(900 * clamp(e.o2 / 45)), h = Math.max(0, 500 - e.hits * 125); e.done({ ok: true, score: 1100 + o + h, stat: { o2: e.o2, hits: e.hits }, rows: [['The first piece', 1100], [`Oxygen left, ${Math.round(e.o2)}%`, o], [e.hits ? `Suit hits, ${e.hits}` : 'No suit damage', h]] }); }
}

/* ---------- 2. Mars: ring the three bells and see who comes ---------- */
class MarsQuest extends Quest {
  constructor(e) {
    super(e, 230); const { s } = e, a0 = s.r() * 6.28; this.label = 'Tower'; this.hz = true; e.nh = 12; const sm = new THREE.MeshStandardMaterial({ color: 0x33261f, metalness: 0.85, roughness: 0.32 });
    this.t = [0, 1, 2].map(i => { const q = this.spot(a0 + i * 2.1, 40 + i * 14, 4), g = new THREE.Group(), em = new THREE.MeshStandardMaterial({ color: 0x050505, emissive: HUES[1], emissiveIntensity: 0.25 }), o = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.7, 13, 4, 1), sm); o.position.y = 5.6; o.castShadow = true; g.add(o); for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.75 - k * 0.3, 0.09, 6, 32).rotateX(Math.PI / 2), em); r.position.y = 3 + k * 3; g.add(r); } const b = beam(HUES[1], 120, 0.7), l = glow(HUES[1], 9, 0); l.position.y = 12.6; b.material.uniforms.a.value = 0.25; g.add(b, l); g.position.copy(q); g.rotation.y = i; g.rotation.z = (i - 1) * 0.06; s.scene.add(g); s.solid.push([q.x, q.z, 1.5]); return { q, g, em, b, l, n: 0, on: 0 }; });
    this.w = new Walker(62, HUES[1]); this.w.visible = false; s.scene.add(this.w); this.r = relic(HUES[1], 0.9); this.r.visible = false; this.r.light.visible = false; s.scene.add(this.r); this.fog0 = s.scene.fog.density;
  }
  stat() { return ['Towers', this.t.filter(q => q.on).length, '/ 3']; }
  tick(dt, live) {
    const { e } = this, { hud, snd, input, gfx } = this.ctx; this.t.forEach(q => { q.v = damp(q.v || 0, q.on ? 1 : 0, 3, dt); q.em.emissiveIntensity = 0.25 + q.v * 3.2 + (q.n / 3) * 1.2; q.b.material.uniforms.a.value = 0.25 + q.v * 0.9; q.l.material.opacity = q.v * 0.9; }); if (this.i) return this.rise(dt); if (!live) { if (this.hold) hud.timing(null); this.free(); return; } this.breathe(dt);
    if (e.t > 0.4) this.say('a', 'Three towers, buried in the storm. The piece from the Moon lights up when it faces them.', 6); if (e.t > 8) this.say('b', 'Reach each one and play it back to life. Stay clear of the dust devils.', 5);
    const open = this.t.filter(q => !q.on), q = open.sort((a, b) => this.far(a.q) - this.far(b.q))[0]; this.near = q.q; const d = this.far(q.q), n = 3 - open.length; this.p = (n + q.n / 3) / 3 * 0.75;
    if (d < 4.6) {
      this.say('c', touch ? 'Tap Play when the mark is in the bright band. Three notes wake it.' : 'Press Space when the mark is in the bright band. Three notes wake it.', 5); this.hold = true; this.act = 'Play'; this.m = (this.m || 0) + dt * (0.62 + n * 0.14 + q.n * 0.08); const v = 1 - Math.abs(this.m % 2 - 1), lo = 0.2 + ((q.n * 0.37 + n * 0.21) % 0.52), w = 0.2 - n * 0.025; hud.timing(v, lo, lo + w);
      if (input.tap()) { if (v > lo - 0.02 && v < lo + w + 0.02) { q.n++; sing(snd, n + q.n, 0.18, 1.6); gfx.shake(0.4); this.dust(q.q, 8, 4, 2, 0.6); hud.pop(`${q.n} of 3`); if (q.n === 3) { q.on = 1; this.free(); hud.timing(null); snd.good(8); snd.boom(0.6, 500); hud.big(['First tower', 'Second tower', 'Third tower'][n]); if (n < 2) hud.say(['It is singing. The other two heard it.', 'One more. The ground is humming.'][n], 4); else { this.i = 1; this.c = 0; this.lock = true; this.near = null; } } } else { snd.bad(); q.n = Math.max(0, q.n - 1); e.o2 -= 3; gfx.shake(0.8); hud.pop('Missed'); } }
    } else if (this.hold) { this.free(); hud.timing(null); } else input.tap();
  }
  // Everything stops, even the dust in the air. Then a hill stands up.
  rise(dt) {
    const { e } = this, { s, p } = e, { hud, snd, gfx } = this.ctx, w = this.w; this.c += dt; const c = this.c; this.stand(); this.p = 0.75 + clamp(c / 25) * 0.25; e.stun = 0; snd.mood(c < 5 ? 0.02 : c < 17 ? 0.92 : 0.5);
    this.at('stop', 0.5, () => { this.still = true; this.hz = false; snd.quiet(); snd.boom(1, 160); hud.big('Silence'); }); s.scene.fog.density = lerp(this.fog0, 0.0011, smooth(0.8, 5, c)); this.at('a', 2, () => hud.say('The storm just stopped. The dust is hanging in the air.', 4)); if (c > 5.4) this.still = false; this.at('mv', 5, () => { const T = this.t.filter(q => q.on).sort((a, b) => this.far(a.q) - this.far(b.q))[0].q; p.x = T.x - 15; p.z = T.z + 5; p.y = s.height(p.x, p.z); });
    const z = p.z - lerp(178, 26, smooth(8.2, 16.4, c)), up = smooth(5.2, 9, c), gy = s.height(p.x + 7, z), y = lerp(gy - 22, Math.max(gy, 0) + 47, up) + Math.sin(c * 1.7) * 0.8; if (c > 5) { w.visible = true; w.place(p.x + 7, y, z, 0, (x, q) => s.height(x, q) - (1 - up) * 14, dt, f => { snd.boom(clamp(1.3 - f.distanceTo(p) / 150, 0.2, 1), 260); gfx.shake(clamp(3.4 - f.distanceTo(p) / 40, 0.3, 3)); this.dust(f, 14, 16, 6, 5); }); if (c < 9 && Math.random() < 0.8) this.dust(V(p.x + 7 + (Math.random() - 0.5) * 60, gy, z + (Math.random() - 0.5) * 60), 2, 9, 12, 6); }
    w.bright(smooth(6.5, 8, c)); const lk = V(p.x, lerp(p.y + 60, p.y + 1, smooth(13, 16, c)), p.z + 60 * (1 - smooth(13, 16, c))); w.look(lk); this.at('b', 6.2, () => { gfx.shake(3); snd.boom(1, 200); hud.say('That hill is standing up.', 3); }); [10, 10.7, 11.4].forEach((t, i) => this.at('s' + i, t, () => sing(snd, i - 2 + 6, 0.2, 2)));
    this.at('c', 13.4, () => hud.say('Do not move. Do not move.', 3)); [16.8, 17.2, 17.6, 18, 18.4].forEach((t, i) => this.at('n' + i, t, () => sing(snd, i, 0.18, 1.6))); this.at('d', 18.9, () => hud.say('It has waited all this time for someone to play those notes. It is giving you something.', 5));
    if (c > 17.5) { this.r.visible = true; const u = smooth(17.5, 22.5, c), h = w.eye.getWorldPosition(V()); this.r.position.lerpVectors(h, V(p.x, p.y + 2.8, p.z - 1.6), u); this.r.set(0.35 * (1 - u), c, 1); this.r.scale.setScalar(lerp(2.4, 0.85, u)); } e.face = 0; this.at('fin', 25, () => { e.state = 1; e.t1 = e.t - 9; });
  }
  film(dt, C) {
    if (!this.i) return; const c = this.c, { p } = this.e, w = this.w.body.position, tall = this.ctx.gfx.w < this.ctx.gfx.h ? 1.3 : 1; this.e.flag.visible = false;
    if (c < 5) this.shoot(C, V(p.x + Math.sin(c * 0.12) * 7, p.y + 1.6, p.z + 6.5 * tall), V(p.x + 2, p.y + 2.6, p.z - 20), 58);
    else if (c < 13) this.shoot(C, V(p.x - 5, p.y + 1, p.z + 9 * tall), V(lerp(p.x, w.x, 0.7), lerp(p.y + 2, w.y, 0.62), lerp(p.z, w.z, 0.7)), 62);
    else if (c < 17.4) this.shoot(C, V(p.x - 9 + c * 0.2, p.y + 0.8, p.z + 13 * tall), V(p.x + 3, p.y + 21, p.z - 14), 74);
    else this.shoot(C, V(p.x + 2.4, p.y + 1.1, p.z + 6 * tall), V(p.x + 0.8, p.y + 5.5, p.z - 8), 66);
  }
  finish() { const { e } = this, o = Math.round(900 * clamp(e.o2 / 45)), h = Math.max(0, 500 - e.hits * 125); e.done({ ok: true, score: 1100 + o + h, stat: { o2: e.o2, hits: e.hits }, rows: [['The second piece', 1100], [`Oxygen left, ${Math.round(e.o2)}%`, o], [e.hits ? `Suit hits, ${e.hits}` : 'No suit damage', h]] }); }
}

/* ---------- 6. Halcyon: another galaxy, and a flag that is far too old ---------- */
class HalcyonQuest extends Quest {
  constructor(e) {
    super(e, 300); const { s } = e, r = s.r; this.label = 'Light'; this.warm = 100; this.nt = 0; this.trees = [0, 1, 2, 3].map(i => this.tree(this.spot(AIM + 1.9 + Math.sin(i * 1.7) * 0.34, 27 + i * 25, 4))); const q = this.hill = this.spot(AIM + 1.75, 128, 5); this.plants(r);
    // The old flag: the player's own, faded, torn and leaning
    const g = this.old = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.7, 8), new THREE.MeshStandardMaterial({ color: 0x6d6257, roughness: 0.95, metalness: 0.2 })), torn = canvasTex(256, 160, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 26; i++) { const y = i / 26 * h, l = 26 + Math.abs(Math.sin(i * 2.7) * 74) + (i % 5 === 0 ? 60 : 0); c.beginPath(); c.moveTo(w, y - 6); c.lineTo(w - l, y + 2); c.lineTo(w, y + 9); c.fill(); } for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(30 + (i * 61) % 180, (i * 37) % h, 2 + (i * 7) % 9, 0, 7); c.fill(); } c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); });
    pole.position.y = 1.35; g.add(pole); const w = Math.min(1.5, Flag.ratio * 0.95), cl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 24, 8).translate(0.5, -0.5, 0), new THREE.MeshStandardMaterial({ map: Flag.tex, alphaMap: torn, alphaTest: 0.5, color: 0xb7a58d, roughness: 1, side: THREE.DoubleSide, emissive: 0x3a3228, emissiveIntensity: 0.4 })); drape(cl.geometry, 0, false); cl.scale.set(w, w / Flag.ratio, 1); cl.position.set(0.02, 2.66, 0); g.add(cl); this.tag = board(this.who, `${flagName(Flag.code)}, 4,112 years ago`, false); this.tag.position.set(w / 2, 2.95, 0); this.tag.material.opacity = 0; g.add(this.tag); g.position.copy(q); g.rotation.set(0.05, 0, 0.13); s.scene.add(g);
    this.r = HUES.map((c, i) => { const x = relic(c, 0.55); x.visible = false; x.light.visible = false; s.scene.add(x); return x; }); this.ray = beam(0xcfefff, 1400, 1.4); this.ray.visible = false; this.ray.position.copy(q); s.scene.add(this.ray); this.lamp = new THREE.PointLight(0xbfe4ff, 0, 90, 1.3); this.lamp.position.copy(q).y += 4; s.scene.add(this.lamp); this.seeds = []; this.edge = 165;
  }
  tree(q) {
    const g = new THREE.Group(), em = new THREE.MeshStandardMaterial({ color: 0x10141c, emissive: 0x8fe0ff, emissiveIntensity: 0.12, roughness: 0.5 }), st = new THREE.MeshStandardMaterial({ color: 0x2c2a44, roughness: 0.8, metalness: 0.1 }), t = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.5, 8.5, 9, 6), st); { const p = t.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 0.5) * 0.4); } t.geometry.computeVertexNormals(); } t.position.y = 4.2; t.castShadow = true; g.add(t);
    const leaf = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.3, 0), em, 90), o = new THREE.Object3D(); for (let i = 0; i < 90; i++) { const a = i * 2.4, k = Math.sqrt(i / 90), y = 8.6 + (1 - k * k) * 2.6; o.position.set(Math.cos(a) * k * 4.6, y - (i % 6) * 0.45 * k, Math.sin(a) * k * 4.6); o.scale.set(0.5, 0.8 + (i % 4) * 0.5, 0.5); o.rotation.set(i, i * 2, 0); o.updateMatrix(); leaf.setMatrixAt(i, o.matrix); } leaf.frustumCulled = false; g.add(leaf); const h = glow(0x8fe0ff, 20, 0); h.position.y = 8; g.add(h); g.position.copy(q); this.e.s.scene.add(g); this.e.s.solid.push([q.x, q.z, 0.8]); return { q, g, em, h, on: 0, v: 0 };
  }
  // Glass grass that lights up around the player's boots
  plants(r) {
    const { s } = this.e, n = touch ? 1500 : 3000, u = this.pu = { at: { value: V() }, night: { value: 0 }, t: { value: 0 } }, geo = new THREE.ConeGeometry(0.05, 0.9, 4, 3).translate(0, 0.45, 0), m = new THREE.MeshStandardMaterial({ color: 0x2f3a5c, roughness: 0.4 }); m.onBeforeCompile = q => { Object.assign(q.uniforms, { pAt: u.at, pN: u.night, pT: u.t }); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 pW;varying float pY;uniform float pT;').replace('#include <begin_vertex>', '#include <begin_vertex>\npY=position.y;pW=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;transformed.x+=sin(pT*1.3+pW.x*.6+pW.z*.4)*.09*pY;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 pW;varying float pY;uniform vec3 pAt;uniform float pN,pT;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{float d=distance(pW.xz,pAt.xz);float k=exp(-d*d*.02)*1.6+.22*pN*(.6+.4*sin(pW.x*.2+pW.z*.17-pT*1.1));totalEmissiveRadiance+=mix(vec3(.1,.5,1.),vec3(.9,.35,1.),.5+.5*sin(pW.x*.09+pW.z*.13))*k*(.15+pY*1.5)*(.35+pN);}'); };
    const im = new THREE.InstancedMesh(geo, m, n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { if (i % 9 === 0) { const A = r() * 6.28, T = [...this.trees.map(q => q.q), this.hill][Math.floor(i / 9) % 9], D = T ? 2 + r() * 15 : 13 + Math.pow(r(), 0.8) * 140; this.lx = (T ? T.x : 0) + Math.cos(A) * D; this.lz = (T ? T.z : 0) + Math.sin(A) * D; if (Math.hypot(this.lx - this.hill.x - 5.2, this.lz - this.hill.z - 7) < 5) this.lx += 11; } const x = this.lx + r.range(-1.3, 1.3), z = this.lz + r.range(-1.3, 1.3); o.position.set(x, s.height(x, z) - 0.03, z); const k = r.range(0.5, 1.7); o.scale.set(k, k * r.range(0.7, 1.5), k); o.rotation.set(r.range(-0.35, 0.35), r() * 6, r.range(-0.35, 0.35)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.frustumCulled = false; s.scene.add(im);
  }
  stat() { return ['Trees lit', this.trees.filter(q => q.on).length, '/ 4']; }
  bar() { return ['Warmth', this.warm / 100, this.warm < 35]; }
  // The two suns go down, the bright one first
  dusk(dt) {
    const { s } = this.e, u = s.scene.userData, n = this.nt; s.sun.set(-0.62, lerp(0.24, -0.12, n), 0.42).normalize(); u.two.set(-0.86, lerp(0.13, -0.16, smooth(0.45, 1, n)), -0.1).normalize(); this.dimmed ??= [s.dl.intensity, s.scene.children.find(o => o.isHemisphereLight)]; this.hi ??= this.dimmed[1].intensity; s.dl.intensity = this.dimmed[0] * (1 - smooth(0.3, 0.75, n)); s.dl.color.setHSL(lerp(0.07, 0.99, n), 0.85, 0.66); this.dimmed[1].intensity = this.hi * lerp(1, 0.55, n); if (u.ss[0]) u.ss[0].visible = n < 0.62; if (u.ss[1]) u.ss[1].visible = n < 0.92; u.vis = 1 - smooth(0.5, 0.7, n); this.pu.night.value = n;
  }
  tick(dt, live) {
    const { e } = this, { s, p } = e, { hud, snd, gfx } = this.ctx; this.pu.at.value.copy(p); this.pu.t.value += dt; this.trees.forEach(q => { q.v = damp(q.v, q.on, 1.6, dt); q.em.emissiveIntensity = 0.12 + q.v * 2.6 + 0.2 * q.v * Math.sin(e.t * 2 + q.q.x); q.h.material.opacity = q.v * 0.4; }); this.float(dt); this.nt = damp(this.nt, e.t > 9 ? 1 : 0, 0.055, dt); this.dusk(dt);
    if (this.i >= 2) return this.send(dt, live); if (!live) { this.free(); return; } this.breathe(dt); const n = this.trees.filter(q => q.on).length, dark = this.nt > 0.55, lit = Math.min(Math.hypot(p.x, p.z), ...this.trees.filter(q => q.on).map(q => this.far(q.q))); if (dark) this.warm = clamp(this.warm + (lit < 15 ? 26 : -7.4 * e.up.armour) * dt, 0, 100); if (this.warm < 35) this.say('w', 'You are freezing. Get back into the light!', 3); if (this.warm <= 0) return this.lose('The cold of the long night reached you. Stay close to the light.', 'Frozen');
    if (e.t > 0.4) this.say('a', 'Two suns. A whole galaxy overhead. Nobody has ever stood here.', 5); if (e.t > 8) this.say('b', 'Both suns are setting. The pieces are pulling towards those trees.', 5); if (dark) this.say('c', 'It is getting cold fast. Wake the trees and stay in their light.', 5);
    if (this.i === 0) { const q = this.trees[n]; this.near = q.q; this.p = n * 0.16; if (this.far(q.q) < 4.4) { q.on = 1; hud.pop('It woke up'); for (let k = 0; k < 3; k++) setTimeout(() => sing(snd, n + k * 2, 0.15, 1.5), k * 140); snd.boom(0.3, 500); this.burst(q.q, 26); if (n === 1) hud.say('They light up for you. As if they know you.', 4); if (n === 3) { this.i = 1; this.label = 'Something'; hud.say('There is something standing on the rise ahead. It looks like a flag.', 5); } } }
    if (this.i === 1) { this.near = this.hill; this.warm = Math.max(this.warm, 40); this.tag.material.opacity = 1 - smooth(9, 14, this.far(this.hill)); this.p = 0.7; if (this.far(this.hill) < 3.6) { this.i = 2; this.c = 0; this.lock = true; this.near = null; } }
  }
  burst(q, n) { for (let i = 0; i < n && this.seeds.length < 240; i++) { const o = glow(i % 3 ? 0x9fe4ff : 0xe0a8ff, 0.5, 0.9); o.position.set(q.x + (Math.random() - 0.5) * 7, q.y + 6 + Math.random() * 5, q.z + (Math.random() - 0.5) * 7); this.e.s.scene.add(o); this.seeds.push({ o, a: Math.random() * 6.28, v: 0.5 + Math.random() * 1.5, t: 7 + Math.random() * 7 }); } }
  float(dt) { this.seeds = this.seeds.filter(q => { q.t -= dt; q.a += dt; q.o.position.x += Math.cos(q.a) * dt * 0.9; q.o.position.z += Math.sin(q.a * 0.8) * dt * 0.9; q.o.position.y += q.v * dt * (this.rush ? 9 : 1); q.o.material.opacity = clamp(q.t) * 0.9; if (q.t <= 0) { this.e.s.scene.remove(q.o); q.o.material.dispose(); return false; } return true; }); }
  send(dt, live) {
    const { e } = this, { p, s } = e, { hud, snd, gfx } = this.ctx, h = this.hill; this.stand(); if (e.state === 1) return; snd.mood(this.i === 2 ? 0.12 : 0.9);
    if (this.i === 2) {
      this.c += dt; const c = this.c; this.p = 0.75; e.face = Math.atan2(-(h.x - p.x), -(h.z - p.z)); this.tag.material.opacity = 1; this.at('a', 0.2, () => { snd.boom(0.6, 140); hud.say('That is your flag.', 3); }); this.at('b', 4, () => { hud.big(this.who); hud.say('Your flag. Your name. And the pole is four thousand years old.', 5); phrase(snd, 5, 300); });
      if (c > 8.5) this.r.forEach((x, i) => { x.visible = true; const a = i * 1.571 + c * 0.9, k = smooth(8.5, 11, c); x.position.set(lerp(p.x, h.x + Math.cos(a) * 2.1, k), lerp(p.y + 1.2, h.y + 4.6 + Math.sin(c * 1.4 + i) * 0.25, k), lerp(p.z, h.z + Math.sin(a) * 2.1, k)); x.set(k * 0.4, c + i, k); }); this.lamp.intensity = smooth(9, 11, c) * 160;
      this.at('c', 9.4, () => hud.say('The four pieces are a transmitter. They want you to send something.', 5)); if (c > 13.4) { this.i = 3; this.wait = 0; hud.say(`Hold ${KEY}, and say who you are.`, 6); }
    } else if (this.i === 3) {
      this.c += dt; const on = this.work(dt, 5, 'Send'), w = clamp(this.wait); this.p = 0.8 + w * 0.12; this.r.forEach((x, i) => { const a = i * 1.571 + this.c * (0.9 + w * 5), R = lerp(2.1, 0.75, w); x.position.set(h.x + Math.cos(a) * R, h.y + 4.6 + w * 0.8, h.z + Math.sin(a) * R); x.set(0.4 + w * 0.5, this.c + i, 1); }); this.lamp.intensity = 160 + w * 260; if (on) { gfx.shake(0.2 + w * 1.3); const k = Math.floor(w * 5); if (k !== this.k) { this.k = k; sing(snd, k, 0.2, 1.6); this.burst(h, 14); } } if (w >= 1) { this.free(); this.i = 4; this.c = 0; this.ray.visible = true; this.rush = true; snd.boom(1, 2400); snd.boom(1, 200); gfx.shake(4); phrase(snd, 5, 200); hud.white(0.9, '#e6f6ff'); this.trees.forEach(q => this.burst(q.q, 40)); this.burst(h, 60); }
    } else if (this.i === 4) {
      this.c += dt; const c = this.c; this.p = 0.94; if (c < 1.6) hud.white(clamp(0.9 - c * 0.6), '#e6f6ff'); else hud.white(0); this.ray.material.uniforms.a.value = 2.4 * (1 - smooth(9, 12, c)); this.ray.scale.set(1 + Math.sin(c * 9) * 0.08, 1, 1); this.lamp.intensity = 380 * (1 - smooth(9, 12, c)) + 120; this.r.forEach((x, i) => { x.position.y += dt * smooth(0, 3, c) * 26; x.set(0.9, c * 3 + i, 1); }); if (Math.random() < dt * 14) this.burst(h, 3);
      this.at('n', 1.4, () => hud.big(this.who)); this.at('l1', 3, () => hud.say('It is crossing between galaxies. It will reach the Moon four thousand years before you are born.', 6)); this.at('l2', 9.4, () => hud.say('The signal was you. It was always you.', 5));
      if (c > 14.5) { this.lock = false; this.rush = false; e.yaw = 0; this.p = 1; const f = [0, -1], rt = [1, 0]; p.set(h.x + 5.2, 0, h.z + 4); p.y = s.height(p.x, p.z); e.v.set(0, 0, 0); e.cy = undefined; e.face = 0; this.r.forEach(x => { x.visible = false; }); hud.white(0.35, '#e6f6ff'); setTimeout(() => hud.white(0), 60); e.plant(rt, f); }
    }
  }
  film(dt, C) {
    if (this.i < 2 || this.e.state === 1) return; const { p } = this.e, h = this.hill, b = V(p.x - h.x, 0, p.z - h.z); if (b.length() < 0.3) b.set(0, 0, 1); b.normalize(); const s = V(-b.z, 0, b.x), c = this.c, k = this.ctx.gfx.w < this.ctx.gfx.h ? 1.35 : 1;
    if (this.i === 2 && c < 8.4) this.shoot(C, V(h.x, h.y + 1.6 + c * 0.1, h.z).addScaledVector(b, (7.4 - c * 0.28) * k).addScaledVector(s, 2.2 - c * 0.22), V(h.x, h.y + 2.1, h.z), 46);
    else if (this.i < 4) this.shoot(C, V(h.x, h.y + 1.5, h.z).addScaledVector(b, 9 * k).addScaledVector(s, 3.4), V(h.x, h.y + 3.6, h.z), 56);
    else { const u = smooth(0, 9, c); this.shoot(C, V(h.x - 4 - u * 12, h.y + 1.4 + u * 13, h.z + (12 + u * 32) * k), V(h.x + u * 4, h.y + lerp(7, 34, u), h.z - 10), 66); }
  }
  finish() { const { e } = this, w = Math.round(900 * clamp(e.tl / 45)), h = Math.round(5 * this.warm); e.done({ ok: true, score: 1100 + w + h, stat: { o2: e.tl }, rows: [['The signal sent', 1100], [`Oxygen left, ${Math.round(e.tl)}%`, w], ['Warmth kept', h]] }); }
}
export const QUESTS = { moon: MoonQuest, mars: MarsQuest, halcyon: HalcyonQuest };
