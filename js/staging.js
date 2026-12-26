// The film moment when the first stage breaks away: close on the joint, then from inside the falling stage, then high above the Earth.
// The flight waits while it plays, so it costs the player nothing. One tap skips it.
import * as THREE from 'three';
import { clamp, lerp, smooth, glow } from './core.js';

const CUT = [2.7, 6, 10.4], V = (x, y, z) => new THREE.Vector3(x, y, z), JOINT = 11.1;
export class Staging {
  constructor(f) {
    this.f = f; this.t = 0; this.burn = 0; this.done = {}; this.shotN = 0; this.over = false; const s1 = this.s1 = f.rk.s1; f.rk.updateMatrixWorld(true); f.scene.attach(s1); s1.rotation.set(0, 0, 0); f.rk.f1.visible = f.rk.f1.spark.visible = false;
    // The ring that joined the two stages. It rides on the lower one until the upper engines light.
    const m = new THREE.MeshStandardMaterial({ color: 0xd9dcdf, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide }), d = new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.6, metalness: 0.6 }), g = this.ring = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CylinderGeometry(1.262, 1.262, 1.5, 72, 1, true), m));
    for (const y of [-0.74, 0.74]) { const t = new THREE.Mesh(new THREE.TorusGeometry(1.255, 0.035, 8, 72).rotateX(Math.PI / 2), d); t.position.y = y; g.add(t); } for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.46, 0.07), d); b.position.set(Math.cos(a) * 1.225, 0, Math.sin(a) * 1.225); b.rotation.y = -a; g.add(b); }
    g.traverse(o => { o.castShadow = o.receiveShadow = true; }); f.scene.add(g); this.lamp = new THREE.PointLight(0x9fc4ff, 0, 40, 1.4); f.scene.add(this.lamp); this.halo = glow(0xa8ccff, 1, 0); f.scene.add(this.halo);
    this.hid = [f.line, ...f.rings.map(q => q.o)]; this.hid.forEach(o => { o.visible = false; }); f.ctx.hud.skip(true); f.ctx.input.tap(); f.ctx.hud.guide(null);
  }
  once(k, at, fn) { if (this.t >= at && !this.done[k]) { this.done[k] = 1; fn(); } }
  get slow() { return this.t < CUT[0] ? 0.42 : 1; }
  // How far the two stages have drifted apart
  gap() { const t = this.t; if (t < 0.7) return 0; if (t < CUT[0]) return 0.55 * (t - 0.7) ** 2; const a = 0.55 * (CUT[0] - 0.7) ** 2; if (t < CUT[1]) { const v = t - CUT[0]; return a + 1.2 * v + 0.75 * v * v; } const v = t - CUT[1], d = CUT[1] - CUT[0]; return a + 1.2 * d + 0.75 * d * d + 8 + 5 * v + 1.1 * v * v; }
  update(dt) {
    const { f } = this, { hud, snd, gfx, input } = f.ctx, by = f.rk.position.y, x = f.x, R = Math.random; this.t += dt; const t = this.t; if (t > 0.8 && input.tap()) { this.over = true; return; }
    this.once('bolts', 0.7, () => {
      snd.boom(0.75, 2600); snd.beep(140, 0.7, 0.12, 'triangle', 60); gfx.shake(1.1); hud.say('Stage one has done its job. Letting it go.', 3.4);
      for (let i = 0; i < 48; i++) { const a = i / 48 * 6.283, c = Math.cos(a), s = Math.sin(a), v = 2 + R() * 7; f.fire.emit(x + c * 1.3, by + JOINT - 0.7, s * 1.3, c * v, (R() - 0.5) * 3, s * v, 0.25 + R() * 0.4, -0.1, 0.5 + R() * 0.9, 1, 3, 1.7, 0.7, 0.8); if (i % 2) f.smoke.emit(x + c * 1.3, by + JOINT - 0.7, s * 1.3, c * 5, 0, s * 5, 0.5, 2.6, 1.3, 0.3, 1, 1, 1, 1.6); }
      for (let i = 0; i < 70; i++) { const a = R() * 6.283, c = Math.cos(a), s = Math.sin(a); f.ice.emit(x + c * 1.35, by + JOINT + (R() - 0.7) * 3.4, s * 1.35, c * (0.5 + R() * 2.6), (R() - 0.6) * 2, s * (0.5 + R() * 2.6), 0.03 + R() * 0.12, 0, 3.5 + R() * 2, 0.95, 1, 1, 1, 0.1); }
    });
    this.once('light', CUT[0] + 1.1, () => { snd.boom(1, 900); gfx.shake(2.6); hud.say('Second engine start. Oh, look at that.', 3.4); if (snd.c) [45, 52, 57, 61, 64, 69].forEach((n, i) => snd.pad(440 * Math.pow(2, (n - 69) / 12), snd.c.currentTime + i * 0.06, 5.5, 0.1, 2200)); });
    this.burn = smooth(CUT[0] + 1.05, CUT[0] + 1.6, t);
    this.once('tower', CUT[1] + 2, () => { if (f.rk.tower.visible) { f.dropTower(true); hud.say('Escape tower away. We will not need it now.', 3); } });
    const g = this.gap(), v = Math.max(0, t - CUT[1] + 0.4), wob = smooth(1.2, 5, t) * 0.03; const far = t > CUT[1], side = far ? 5 + v * 1.7 : 0; this.s1.position.set(x - side, by - g, side * 0.5); this.s1.rotation.set(0.07 * v * v + wob * Math.sin(t * 1.3) + (far ? 0.25 : 0), 0, 0.05 * v * v + wob * Math.cos(t) + (far ? 0.3 : 0));
    const r = this.ring, off = Math.max(0, t - CUT[0] - 1.6), q = V(0, JOINT - 0.2, 0).applyEuler(this.s1.rotation).add(this.s1.position); r.position.copy(q); r.rotation.copy(this.s1.rotation); if (t > CUT[1]) { r.position.set(x + 2 + off * 0.8, by + 3 - (g - 20) * 0.9, 5 + off * 2); r.rotation.set(off * 0.7, 0, off * 0.9); }
    this.lamp.position.set(x, by + 9.4, 0); this.lamp.intensity = this.burn * 260; this.halo.position.set(x, by + 9.8, 0); this.halo.scale.setScalar(this.shot() === 1 ? 5 + this.burn * 5 : 13); this.halo.material.opacity = this.burn * 0.55;
    // In a near vacuum the exhaust spreads out into a wide, faint bell
    if (this.burn > 0.5 && this.shot() === 2) for (let i = 0; i < 2; i++) { const a = R() * 6.283, w = 7 + R() * 9; f.fire.emit(x, by + 6, 0, Math.cos(a) * w, -26 - R() * 16, Math.sin(a) * w, 2.4, 9, 1.4, 0.09, 0.5, 0.75, 1.5, 0); }
    if (t > CUT[1] - 0.2 && R() < dt * 34) { const e = V(0, R() < 0.5 ? 10.4 : 1, 0).applyEuler(this.s1.rotation).add(this.s1.position); f.smoke.emit(e.x, e.y, e.z, (R() - 0.5) * 5, 3, (R() - 0.5) * 5, 0.8, 3.4, 2.2, 0.3, 1, 1, 1, 0.5); }
    snd.level('air', t < CUT[0] ? 0.05 : 0, 260); if (t >= CUT[2]) this.over = true;
  }
  shot() { return this.t < CUT[0] ? 0 : this.t < CUT[1] ? 1 : 2; }
  camera(C, gfx) {
    const { f, t } = this, by = f.rk.position.y, x = f.x, tall = gfx.w < gfx.h, n = this.shot(), w = V(0, 0, 0), l = V(0, 0, 0); let fov = 40; C.up.set(0, 1, 0);
    if (n === 0) { const a = 0.72 + t * 0.13, d = (tall ? 9.5 : 7.2) - t * 0.35; w.set(x + Math.sin(a) * d, by + JOINT - 2 + t * 0.5, Math.cos(a) * d); l.set(x, by + JOINT - 0.3 - this.gap() * 0.35, 0); }
    else if (n === 1) { w.set(0.72, JOINT - 0.62, 0.62).applyEuler(this.s1.rotation).add(this.s1.position); l.set(x - 0.35, by + 15, -0.4); C.up.set(0, 0, -1); fov = 82; }
    else { const v = t - CUT[1], a = 0.62 - v * 0.1, d = (tall ? 40 : 29) + v * 2.2; w.set(x + Math.sin(a) * d, by + 31 + v * 1.8, Math.cos(a) * d); l.set(x - (tall ? 2 : 5), by + lerp(7, -3, smooth(0, 4, v)), 0); fov = 54; }
    C.position.copy(w); C.lookAt(l); gfx.frame(C, fov); if (n !== this.shotN) this.shotN = n;
  }
  end() {
    const { f } = this; this.hid.forEach(o => { o.visible = true; }); f.ctx.hud.skip(false); f.ctx.input.tap(); f.scene.remove(this.ring, this.lamp, this.halo); this.ring.traverse(o => { o.geometry?.dispose(); }); this.s1.position.set(f.x, f.rk.position.y - Math.max(this.gap(), 60), 0); return { o: this.s1, vy: f.vy * 0.35, r: 0.32 };
  }
}
