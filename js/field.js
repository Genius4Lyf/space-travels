// The flags other pilots have left on a world. They stand in rows between the lander and the light in the sky.
import * as THREE from 'three';
import { smooth, damp, canvasTex } from './core.js';
import { drape, flagName, flagTexture } from './flags.js';

const AIM = 0.36, ROWS = [[13.5, 5], [18, 6], [22.5, 7], [27, 8], [31.5, 9]], SPREAD = 0.64, POLE = 2.7;
export const when = at => { if (!at) return ''; const d = new Date(at + 'T12:00'), y = d.getFullYear() !== new Date().getFullYear(); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(y ? { year: 'numeric' } : {}) }); };
export const about = (f, on = 'the Moon') => f.sample ? `Sample flag, ${flagName(f.country)}` : f.first ? `First flag on ${on}, ${when(f.at)}` : `${flagName(f.country)}, ${when(f.at)}`;
// A name on a small board above the pole, always turned to the camera
export function board(name, sub, mine) {
  const map = canvasTex(640, 176, (c, w, h) => {
    const F = '"Saira Condensed","Arial Narrow",sans-serif'; let z = 88; do { z -= 4; c.font = `600 ${z}px ${F}`; } while (c.measureText(name).width > w - 72 && z > 40); const a = c.measureText(name).width; let y = 45; do { y -= 1; c.font = `500 ${y}px Saira,"Segoe UI",sans-serif`; } while (c.measureText(sub).width > w - 56 && y > 18);
    const W = Math.min(w, Math.max(a, c.measureText(sub).width) + 52), x = (w - W) / 2; c.fillStyle = mine ? '#ff5b2e' : '#f4f6f8'; c.fillRect(x, 0, W, h); c.fillStyle = mine ? '#180500' : '#05080c'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(sub, w / 2, h - 24); c.font = `600 ${z}px ${F}`; c.fillText(name, w / 2, h - 84);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xd8d8d8, transparent: true, depthWrite: false, fog: false })); s.center.set(0.5, 0); s.scale.set(2.5, 2.5 * 176 / 640, 1); return s;
}
export class Field {
  // `keep` lists places that must stay clear, such as the samples, as [x, z, radius]
  constructor(s, keep = [], world = 'moon') {
    this.s = s; this.w = world; this.g = new THREE.Group(); s.scene.add(this.g); this.flags = []; this.read = 0; const free = (x, z) => ![...s.solid.map(q => [q[0], q[1], q[2] * 1.3 + 1.2]), ...keep].some(q => Math.hypot(x - q[0], z - q[1]) < q[2]);
    this.at = []; ROWS.forEach(([R, n], j) => { for (let i = 0; i < n; i++) { const a = AIM + ((i + 0.5) / n * 2 - 1) * SPREAD, x = Math.sin(a) * R, z = -Math.cos(a) * R; this.at.push([x, z, j, Math.abs(a - AIM), free(x, z)]); } });
    // The best place, front and centre, is always left for the player.
    const own = this.at.filter(q => q[2] === 0).sort((a, b) => a[3] - b[3])[0]; this.goal = [own[0], own[1]]; this.at = this.at.filter(q => q !== own && q[4]).sort((a, b) => a[2] - b[2] || a[3] - b[3]);
  }
  async set(list) {
    list = list.slice(0, this.at.length); if (!list.length) return; try { await Promise.race([Promise.all([document.fonts.load('600 80px "Saira Condensed"'), document.fonts.load('500 32px Saira')]), new Promise(r => setTimeout(r, 1500))]); } catch {}
    const tex = {}; await Promise.all([...new Set(list.map(f => f.country))].map(async c => { tex[c] = await flagTexture(c); })); if (this.gone) { Object.values(tex).forEach(t => t.map.dispose()); return; } this.tex = tex;
    const metal = new THREE.MeshStandardMaterial({ color: 0xd5d8dc, metalness: 0.8, roughness: 0.3 }), pole = new THREE.CylinderGeometry(0.03, 0.03, POLE, 8).translate(0, POLE / 2, 0), bar = new THREE.CylinderGeometry(0.016, 0.016, 1, 6).rotateZ(Math.PI / 2).translate(0.5, POLE - 0.02, 0), cloth = new THREE.PlaneGeometry(1, 1, 20, 6).translate(0.5, -0.5, 0), mats = {}; drape(cloth, 0, false);
    list.forEach((f, i) => {
      const [x, z] = this.at[i], t = tex[f.country], w = Math.min(1.5, t.ratio * 0.95), o = new THREE.Group(), P = new THREE.Mesh(pole, metal), B = new THREE.Mesh(bar, metal), m = mats[f.country] ||= new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.map, emissive: 0xffffff, emissiveIntensity: 0.16, side: THREE.DoubleSide, roughness: 0.85, alphaTest: 0.5 }), C = new THREE.Mesh(cloth, m), n = board(f.name, about(f, this.s.W.name), f.me);
      B.scale.x = w + 0.02; C.scale.set(w, w / t.ratio, 1); C.position.set(0.02, POLE - 0.03, 0); P.castShadow = C.castShadow = true; n.position.set(w / 2, POLE + 0.2, 0); n.material.opacity = 0; n.visible = false; o.add(P, B, C, n); o.position.set(x, this.s.height(x, z) - 0.05, z); o.rotation.set(Math.sin(i * 7.1) * 0.03, Math.sin(i * 3.7) * 0.32, Math.sin(i * 5.3) * 0.035); this.g.add(o); this.flags.push({ ...f, o, n, x, z });
    });
  }
  // Names fade in as you come near. Returns a flag the moment you first stand beside it.
  update(dt, cam, p) {
    let hit = null; this.next = null; let best = 1e9; const k = Math.max(1, 0.72 * Math.tan(cam.fov * Math.PI / 360) / Math.tan(28 * Math.PI / 180));
    for (const f of this.flags) {
      const d = Math.hypot(f.x - p.x, f.z - p.z), c = f.n.getWorldPosition(new THREE.Vector3()).distanceTo(cam.position); f.v = damp(f.v || 0, this.quiet ? 0 : (1 - smooth(15, 23, c)) * smooth(1.6, 3, c), 7, dt); f.n.material.opacity = f.v; f.n.visible = f.v > 0.02; const q = 2.5 * k * Math.min(1.45, Math.max(0.8, c / 11)); f.n.scale.set(q, q * 176 / 640, 1);
      if (!f.seen) { if (d < 3.2) { f.seen = true; this.read++; hit = f; } else if (d < best) { best = d; this.next = f; } }
    }
    this.far = best; return hit;
  }
  dispose() { this.gone = true; Object.values(this.tex || {}).forEach(t => t.map.dispose()); this.flags.forEach(f => f.n.material.map.dispose()); }
}
