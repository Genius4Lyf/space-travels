// The astronaut: NASA's Z-2 suit on a simple skeleton. 1.94 units tall, faces -z.
// The museum model has its arms fixed out in front. Here they get shoulders, elbows, wrists and fingers, and hang the way they do in a real suit.
import * as THREE from 'three';
import { T, G, clamp, lerp, smooth } from './core.js';
import { M, std, flame } from './models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
// Joints of the right arm, as the model stands. The left arm is its mirror image.
const SH = V(0.28, 1.49, -0.02), EL = V(0.345, 1.33, -0.26), WR = V(0.32, 1.18, -0.47), KN = V(0.3, 1.115, -0.545), AX = V(0.3, 1.08, -0.6).sub(SH).normalize(), WAIST = V(0, 1.02, 0);
const REST = 1.03, FORE = 0.16; // how far forward the model's upper arm is from hanging, and how much straighter its elbow is than that
const N = { root: 0, tl: 1, sl: 2, tr: 3, sr: 4, chest: 5, arm: 6 }; // each arm has five bones: half shoulder, shoulder, elbow, wrist, knuckles
const seg = (p, a, b, q = V(0, 0, 0).subVectors(b, a)) => { const t = clamp(V(0, 0, 0).subVectors(p, a).dot(q) / q.lengthSq()); return p.distanceTo(q.multiplyScalar(t).add(a)); };

let SUIT; function suitGeo() {
  if (SUIT) return SUIT; const out = []; G.suit.traverse(o => { if (!o.isMesh) return; const g = o.geometry, p = g.attributes.position, n = p.count, I = new Uint16Array(n * 4), W = new Float32Array(n * 4), q = V(0, 0, 0);
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), w = new Array(16).fill(0), right = x > 0; q.set(Math.abs(x), y, p.getZ(i));
      const t = q.clone().sub(SH).dot(AX), d = Math.min(seg(q, SH, EL), seg(q, EL, WR), seg(q, WR, V(0.29, 1.05, -0.64)));
      const near = smooth(0.18, 0.13, d) * (t > 0.3 ? smooth(0.15, 0.17, q.x) : smooth(0.19, 0.27, q.x)), a = near * smooth(-0.1, 0.04, t), k = N.arm + (right ? 5 : 0);
      if (a > 0) { const full = smooth(0.03, 0.17, t), fore = smooth(0.23, 0.35, t), hand = smooth(0.51, 0.57, t), fin = smooth(0.61, 0.67, t); w[k] = a * (1 - full); w[k + 1] = a * full * (1 - fore); w[k + 2] = a * fore * (1 - hand); w[k + 3] = a * hand * (1 - fin); w[k + 4] = a * fin; }
      const side = clamp(0.5 + x * 14), leg = (1 - smooth(0.74, 0.96, y)) * (q.x > 0.24 && y > 0.72 ? 0 : 1), kn = 1 - smooth(0.42, 0.56, y), s = side > 0.5 ? N.tr : N.tl, l = Math.abs(side - 0.5) * 2 * leg + (y < 0.7 ? leg * (1 - Math.abs(side - 0.5) * 2) : 0), up = smooth(0.94, 1.12, y), rest = 1 - a;
      w[s] += rest * l * (1 - kn); w[s + 1] += rest * l * kn; w[N.chest] += rest * (1 - l) * up; w[N.root] += rest * (1 - l) * (1 - up);
      const top = w.map((v, j) => [v, j]).sort((u, v) => v[0] - u[0]).slice(0, 4), sum = top.reduce((u, v) => u + v[0], 0); top.forEach(([v, j], c) => { I[i * 4 + c] = j; W[i * 4 + c] = v / sum; });
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); out.push([g, o.material]); }); return SUIT = out;
}

// Poses, in radians from an arm that hangs straight down: p forward, a out to the side, b elbow, i forearm turned in, f fingers closed. Then lean back, and knees.
const POSE = {
  idle: { p: 0.1, a: 0.15, b: 0.34, i: 0.24, f: 0.45, lean: 0, knee: 0.05 },
  walk: { p: 0.16, a: 0.24, b: 0.78, i: 0.3, f: 0.6, lean: -0.13, knee: 0.1 },
  air: { p: 0.36, a: 0.5, b: 0.66, i: 0.16, f: 0.3, lean: -0.05, knee: 0 },
  jet: { p: 0.24, a: 0.17, b: 1.22, i: 0.2, f: 0.8, lean: -0.08, knee: 0 }, // hands down on the thruster controls
  hold: { p: 0.88, a: 0.02, b: 0.56, i: 0.52, f: 1.1, lean: -0.1, knee: 0.14 }, // both hands on a pole
  low: { p: 0.62, a: 0.08, b: 0.36, i: 0.26, f: 0.35, lean: -0.74, knee: 0.62 }, // bent over something on the ground
  offer: { p: 0.5, a: 0.24, b: 0.95, i: 0.05, f: 0.12, lean: 0.03, knee: 0.05 },
  awe: { p: 0.1, a: 0.24, b: 0.3, i: 0.16, f: 0.25, lean: 0.09, knee: 0.06 }, // looking up at something huge
  fly: { p: 0.1, a: 1.3, b: 0.12, i: 0, f: 0.7, lean: 0.08, knee: 0 }
}, KEYS = ['p', 'a', 'b', 'i', 'f'];

export function astronaut(L) {
  const g = new THREE.Group(), body = new THREE.Group(), B = (at, from, p) => { const b = new THREE.Bone(); b.position.copy(at).sub(from); p?.add(b); return b; }, O = V(0, 0, 0), root = B(O, O), hip = s => V(s * 0.13, 0.92, 0), kne = s => V(s * 0.13, 0.49, 0);
  const tl = B(hip(-1), O, root), sl = B(kne(-1), hip(-1), tl), tr = B(hip(1), O, root), sr = B(kne(1), hip(1), tr), chest = B(WAIST, O, root);
  const arms = [-1, 1].map(s => { const m = v => V(v.x * s, v.y, v.z), h = B(m(SH), WAIST, chest), u = B(O, O, h), e = B(m(EL), m(SH), u), w = B(m(WR), m(EL), e), k = B(m(KN), m(WR), w); return { s, h, u, e, w, k }; });
  g.add(body); body.add(root); root.updateMatrixWorld(true); const sk = new THREE.Skeleton([root, tl, sl, tr, sr, chest, ...arms.flatMap(a => [a.h, a.u, a.e, a.w, a.k])]);
  for (const [geo, mt] of suitGeo()) { const m = mt.clone(); if (mt.name === 'visor') { Object.assign(m, { metalness: 1, roughness: 0.05 }); m.color.set(0xe0a24a); g.visor = m; } else { m.bumpMap = T.suit_b; m.bumpScale = 1.6; m.color.set(0xd6d4ce); } const s = new THREE.SkinnedMesh(geo, m); s.castShadow = s.receiveShadow = true; s.frustumCulled = false; body.add(s); s.bind(sk, new THREE.Matrix4()); }
  // The pack stripe, the helmet lamps and the jets move with the chest
  const on = o => { o.position.sub(WAIST); chest.add(o); }; on(M(new THREE.BoxGeometry(0.3, 0.05, 0.02), std(L.a, 0.7, 0), 0, 1.5, 0.43)); for (const s of [-1, 1]) on(M(new THREE.SphereGeometry(0.022, 10, 8), std(0xffffff, 0.3, 0, { emissive: 0xeaf6ff, emissiveIntensity: 2.4 }), s * 0.2, 1.8, -0.2));
  g.body = body; g.jet = [-1, 1].map(s => { const f = flame(0.07, 0.8, 0xffffff, 0xbfe2ff); f.position.set(s * 0.2, 1, 0.36); f.spark.scale.setScalar(0.5); f.spark.position.copy(f.position); on(f); on(f.spark); f.set(0, 0); return f; });

  // Every joint is a heavy spring: it starts late, passes its mark a little, then settles
  const st = {}, sp = (k, want, dt, w = 9.5, z = 0.6) => { const c = st[k] ||= { x: want, v: 0, j: 0 }; if (!dt) { c.x = want; c.v = c.j = 0; return want; } for (let n = Math.ceil(dt / 0.012), h = dt / n; n--;) { const j = c.j * Math.min(1, h * 20); c.j -= j; c.v += j + (w * w * (want - c.x) - 2 * z * w * c.v) * h; c.x += c.v * h; } return c.x; }, kick = (k, v) => { if (st[k]) st[k].j += v; };
  const mix = { walk: 0, air: 0, jet: 0, act: 0 }, qx = new THREE.Quaternion(), qy = new THREE.Quaternion(), qz = new THREE.Quaternion(), id = new THREE.Quaternion(), P = {}; let t = Math.random() * 60, act = 'idle';
  // m: ph and amt of the steps, air 0 to 1, vy, jet, turn (radians a second), act (a pose name), k (how hard it is working), flap (wing angle)
  g.move = (dt, m = {}) => {
    dt = Math.min(dt, 0.1); t += dt; const { ph = 0, amt = 0, air = 0, vy = 0, turn = 0, k = 0, flap = 0 } = m, ease = (n, v, r) => { mix[n] = dt ? lerp(mix[n], v, 1 - Math.exp(-r * dt)) : v; return mix[n]; };
    if (m.act && m.act !== act) { if (mix.act < 0.35 || !dt) act = m.act; else mix.act *= Math.exp(-9 * dt); } const W = ease('walk', clamp(amt * 1.3), 7), A = ease('air', air, 6), J = ease('jet', m.jet ? 1 : 0, 5), C = ease('act', m.act && m.act === act ? 1 : 0, 6);
    for (const q in POSE.idle) { let v = lerp(POSE.idle[q], POSE.walk[q], W); v = lerp(v, POSE.air[q], A); v = lerp(v, POSE.jet[q], J * A); P[q] = lerp(v, POSE[act][q], C); }
    const still = (1 - W) * (1 - A), br = Math.sin(t * 1.5), sway = Math.sin(t * 0.47) * still, sw = Math.sin(ph - 0.4) * amt * (1 - C), busy = act === 'low' ? C * k : 0, fly = act === 'fly' ? C : 0;
    for (const a of arms) {
      const s = a.s, drift = Math.sin(t * 1.15 + s * 1.3) * A * 0.07, scrub = Math.sin(t * 7.5 + s * 1.57) * busy, fwd = s * sw, r = {};
      r.p = P.p + (s > 0 ? 0.05 : -0.03) * still + br * 0.012 + drift + scrub * 0.24 + clamp(-vy * 0.02, -0.08, 0.12) * A - (act === 'hold' ? k * 0.3 * C : 0); r.a = P.a + br * 0.01 + sway * s * 0.02 + drift * 0.6 + clamp(-vy * 0.03, -0.1, 0.2) * A * (1 - J) + Math.abs(turn) * 0.025; r.b = P.b + (s > 0 ? 0.09 : 0) * still + drift + Math.abs(scrub) * 0.2 + (act === 'hold' ? k * 0.16 * C : 0); r.i = P.i; r.f = P.f + (s < 0 ? 0.08 : 0) * still + Math.sin(t * 0.9 + s) * 0.05;
      const x = {}; for (const q of KEYS) x[q] = sp(q + s, r[q], dt, q === 'f' ? 7 : 9.5, q === 'b' ? 0.5 : 0.58); const p = clamp(x.p + fwd * 0.4, -0.5, 1.5), ab = clamp(x.a, 0.06, 1.45), b = clamp(x.b + Math.max(0, fwd) * 0.42 - Math.max(0, -fwd) * 0.16, 0.05, 1.7);
      qx.setFromAxisAngle(X, p - REST); qz.setFromAxisAngle(Z, s * ab); qy.setFromAxisAngle(Y, -s * flap * fly); qy.multiply(qz).multiply(qx); a.h.quaternion.copy(id).slerp(qy, 0.5); a.u.quaternion.copy(a.h.quaternion); // half the turn at each shoulder bone keeps the sleeve full
      a.e.rotation.set(b + FORE, s * x.i, 0); a.w.rotation.set(-0.12 - x.f * 0.12, 0, s * -0.08); a.k.rotation.set(-x.f, 0, 0);
    }
    const c = clamp(sp('knee', P.knee + Math.max(0, br) * 0.004, dt, 13, 0.5), 0, 0.75), lean = sp('lean', P.lean + br * 0.01 + busy * Math.sin(t * 7.5) * 0.03 - (act === 'hold' ? k * 0.12 * C : 0), dt, 8.5, 0.62), tw = sp('twist', clamp(-turn * 0.07, -0.22, 0.22) + busy * Math.sin(t * 7.5) * 0.07, dt, 8, 0.55), rl = sp('roll', clamp(turn * 0.03, -0.1, 0.1) + sway * 0.022, dt, 7, 0.6);
    const s = Math.sin(ph) * amt, kl = Math.max(0, -Math.cos(ph)) * amt, kr = Math.max(0, Math.cos(ph)) * amt, fl = Math.sin(t * 2.1) * 0.05 * fly; chest.rotation.set(lean, tw + sw * 0.16, rl * 0.6 - Math.sin(ph) * amt * 0.03);
    tl.rotation.set(s * 0.55 + air * 0.3 + c + fl, 0, -0.03 * still); tr.rotation.set(-s * 0.55 + air * 0.08 + c * 0.86 - fl, 0, 0.03 * still); sl.rotation.x = -kl * 0.8 - air * 0.55 - c * 1.9 - fly * 0.12; sr.rotation.x = -kr * 0.8 - air * 0.35 - c * 1.7 - fly * 0.12;
    body.position.set(sway * 0.012, Math.abs(Math.cos(ph)) * 0.05 * amt - 0.92 * (1 - Math.cos(c)), 0); body.rotation.set(-amt * 0.07, 0, Math.sin(ph) * amt * 0.04 + rl * 0.35 - (1 - W) * sway * 0.006);
  };
  // Boots hit the ground: the knees give, then the arms and the pack follow them down
  g.thud = v => { const q = clamp(v / 6); kick('knee', q * 5); kick('lean', -q * 2); for (const s of [-1, 1]) { kick('p' + s, -q * 1.6); kick('a' + s, -q * 3.4); kick('b' + s, q * 2.4); } };
  g.walk = (ph, amt, air) => g.move(0, { ph, amt, air }); g.walk(0, 0, 0); return g;
}
