// The menus live inside this scene. Each menu choice moves planets, ships and the sun into a new shot.
import * as THREE from 'three';
import { clamp, damp, smooth, glow, Puffs, touch, freeScene } from './core.js';
import { planet, stars, sunSprite, ship, rocket, lander } from './models.js';
import { astronaut } from './suit.js';

const WORLD = ['moon', 'mars', 'europa', 'titan'], V = (x, y, z) => new THREE.Vector3(x, y, z);
export class Lobby {
  constructor(ctx, mode = 'home') {
    this.ctx = ctx; const s = this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(38, 1, 0.3, 40000); this.lobby = true; this.t = 0; this.mode = mode; this.world = 'moon'; this.craft = 0; this.spin = 0; this.mx = this.my = 0; this.sx = this.sy = 0;
    this.sun = V(0.16, -0.2, -1).normalize(); this.want = this.sun.clone(); this.dl = new THREE.DirectionalLight(0xfff1de, 3.4); this.hemi = new THREE.HemisphereLight(0x6f9ad4, 0x14171d, 0.5); this.rim = new THREE.DirectionalLight(0x7db4ff, 0); this.rim.position.set(30, 14, -30); s.add(this.dl, this.hemi, this.rim); s.environment = ctx.gfx.env; s.environmentIntensity = 0.35; s.userData.sun = this.sun; s.userData.flare = 1;
    s.add(this.st = stars(6000)); this.ss = sunSprite(this.sun, 14000, 1); s.add(this.ss);
    this.earth = planet('earth', 1000, this.sun, 200); this.earth.rotation.set(0.35, 0, 0.3); this.earth.ball.rotation.y = 5.9; s.add(this.earth); this.w = {}; for (const k of WORLD) { const p = this.w[k] = planet(k, 1000, this.sun, 160); p.rotation.set(0.1, WORLD.indexOf(k) * 1.3 + 2, 0.12); p.position.set(5200, 0, -3400); s.add(p); } s.userData.occ = [this.earth, ...Object.values(this.w)];
    this.build(); this.place(1); this.on = e => { this.mx = e.clientX / innerWidth * 2 - 1; this.my = e.clientY / innerHeight * 2 - 1; }; if (!touch) addEventListener('pointermove', this.on);
  }
  build() {
    if (this.cr) this.cr.forEach(o => { this.scene.remove(o); freeScene(o); }); const L = this.ctx.livery, mk = (o, k, y) => { const g = new THREE.Group(); o.scale.setScalar(k); o.position.y = y; g.add(o); g.o = o; g.position.set(3, -16, -17); this.scene.add(g); return g; };
    const r = rocket(L), sh = ship(L), ld = lander(L), a = astronaut(L); r.f1.set(0, 0); sh.fl.set(0, 0); a.walk(0, 0, 0); this.cr = [mk(r, 0.29, -3.9), mk(sh, 1.02, 0), mk(ld, 0.98, -3.3), mk(a, 3.5, -3.35)];
    if (this.fly) { this.scene.remove(this.fly); freeScene(this.fly); } this.fly = ship(L); this.fly.position.set(8, 3, -24); this.scene.add(this.fly);
  }
  set(mode, o = {}) { this.mode = mode; Object.assign(this, o); }
  drag(d) { this.spin += d; }
  // Where everything belongs in the current shot
  place(k) {
    const g = this.ctx.gfx, tall = g.w < g.h * 0.95, A = clamp(g.w / g.h, 0.4, 2.1), m = this.mode, x = tall ? 0 : 1, mv = (o, p, q = k) => o.position.lerp(p, q);
    const pose = { title: [V(0, -1215, -1500), V(0.1, -0.118, -1)], home: [tall ? V(330, 120, -2700) : V(470 * A, -640, -2150), V(-0.86, 0.36, 0.42)], hangar: [tall ? V(-700, -1700, -2600) : V(-600 * A, -1500, -2300), V(-0.55, 0.5, 0.66)], log: [tall ? V(0, 300, -3000) : V(470 * A, -40, -2700), V(0.8, 0.2, -0.5)], friends: [tall ? V(-420, 420, -3300) : V(430 * A, -780, -2300), V(-0.72, 0.3, -0.42)], settings: [V(tall ? 0 : 500 * A, -1350, -1900), V(0.3, 0.1, -1)] }[m] || [V(-3600, -900, -4200), V(-0.92, 0.3, 0.12)];
    mv(this.earth, pose[0]); this.earth.rotation.x += ((m === 'title' ? -0.3 : 0.35) - this.earth.rotation.x) * k; this.want.copy(pose[1]).normalize(); this.sun.lerp(this.want, k).normalize();
    const show = m === 'world' || m === 'career'; WORLD.forEach((n, i) => { const on = show && n === this.world, side = i < WORLD.indexOf(this.world) ? -1 : 1; mv(this.w[n], on ? (tall ? V(0, 430, -3300) : V(430 * A, m === 'career' ? 40 : -60, m === 'career' ? -2700 : -2850)) : V(side * 5200, -300, -3600)); this.w[n].visible = Math.abs(this.w[n].position.x) < 4600; });
    this.cr.forEach((o, i) => { const on = m === 'hangar' && i === this.craft; mv(o, on ? (tall ? V(0, 5.4, -25) : V(2.1 * A, -0.1, -15)) : V(tall ? 0 : 2.1 * A, i < this.craft ? 15 : -17, -17), on ? k : Math.min(1, k * 1.6)); o.visible = Math.abs(o.position.y) < 12; });
    const f = this.fly, flyOn = m === 'home' || m === 'friends'; mv(f, flyOn ? (tall ? V(1.5, 5.6, -30) : V(2.5 * A, 2.3, -22)) : m === 'title' ? V(-90, 9, -120) : V(38, 9, -30)); f.visible = m !== 'hangar';
    this.dl.position.copy(this.sun).multiplyScalar(50); this.rim.intensity = damp(this.rim.intensity, m === 'hangar' ? 2.4 : 0.5, 3, 0.03);
  }
  update(dt) {
    this.t += dt; const t = this.t, C = this.camera, { gfx, snd } = this.ctx; gfx.frame(C, 38); this.place(1 - Math.exp(-(this.mode === 'title' ? 0.6 : 3.2) * dt)); this.sx = damp(this.sx, this.mx, 2.5, dt); this.sy = damp(this.sy, this.my, 2.5, dt);
    C.position.set(Math.sin(t * 0.11) * 0.12, Math.sin(t * 0.17) * 0.08, 0); C.rotation.set(-this.sy * 0.014 + Math.sin(t * 0.13) * 0.003, -this.sx * 0.02, 0);
    this.earth.ball.rotation.y += dt * 0.007; this.earth.tick(dt); for (const k of WORLD) this.w[k].ball.rotation.y += dt * 0.014; this.st.position.copy(C.position); this.st.rotation.y += dt * 0.0012; this.ss.position.copy(C.position).addScaledVector(this.sun, 14000);
    this.fly.rotation.set(0.62 + Math.sin(t * 0.21) * 0.05, 0.95 + Math.sin(t * 0.13) * 0.1, -0.8 + Math.sin(t * 0.17) * 0.06); this.fly.fl.set(0.28, dt);
    this.cr.forEach((o, i) => { o.rotation.y = t * 0.22 + this.spin + [0.6, 0.9, 0.4, 2.6][i]; if (i === 1) o.rotation.x = 0.22; }); if (this.cr[3].visible) this.cr[3].o.move(dt, {}); snd.quiet(); snd.mood(this.mode === 'title' ? 0.12 : this.mode === 'hangar' ? 0.34 : 0.3);
  }
  dispose() { removeEventListener('pointermove', this.on); freeScene(this.scene); }
}
