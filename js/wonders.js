// The things nobody on Earth made: the relic, the walker, the leviathan, the gate, and another galaxy.
import * as THREE from 'three';
import { clamp, lerp, smooth, damp, glow, rng } from './core.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const TONES = [0, 7, 3, 10, 5, 12], HUES = [0x7fe9ff, 0xffb35c, 0x86ffd0, 0xd79bff];
// The five notes of the signal. Every chapter plays them, so the player learns them without being told.
export function sing(snd, i, v = 0.12, d = 1.1) { const f = 196 * Math.pow(2, TONES[((i % 6) + 6) % 6] / 12); snd.beep(f, d, v, 'sine'); snd.beep(f * 2, d * 0.8, v * 0.35, 'triangle'); snd.beep(f * 3.01, d * 0.5, v * 0.12); }
export const phrase = (snd, n = 5, gap = 260) => { for (let i = 0; i < n; i++) setTimeout(() => sing(snd, i, 0.13, 1.4), i * gap); };
const shell = () => new THREE.MeshStandardMaterial({ color: 0x2c2620, metalness: 0.95, roughness: 0.24, envMapIntensity: 1.6 });
const seam = (c, k = 2.4) => new THREE.MeshStandardMaterial({ color: 0x050505, emissive: c, emissiveIntensity: k, roughness: 0.4 });

/* ---------- the relic: twenty plates around a light, which open as it wakes ---------- */
export function relic(color, size = 1) {
  const g = new THREE.Group(), ico = new THREE.IcosahedronGeometry(1, 0).attributes.position, plates = [], sm = shell(), em = seam(color, 3), k = new THREE.Group(); g.add(k);
  for (let i = 0; i < ico.count; i += 3) {
    const a = V().fromBufferAttribute(ico, i), b = V().fromBufferAttribute(ico, i + 1), c = V().fromBufferAttribute(ico, i + 2), m = a.clone().add(b).add(c).divideScalar(3), n = m.clone().normalize(), q = [a, b, c].map(v => v.clone().lerp(m, 0.06).sub(m)), lo = q.map(v => v.clone().multiplyScalar(0.8).addScaledVector(n, -0.16)), pts = [], tri = (x, y, z) => pts.push(...x.toArray(), ...y.toArray(), ...z.toArray());
    tri(q[0], q[1], q[2]); tri(lo[2], lo[1], lo[0]); for (let j = 0; j < 3; j++) { const u = (j + 1) % 3; tri(q[j], lo[j], q[u]); tri(q[u], lo[j], lo[u]); }
    const o = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), sm); o.geometry.computeVertexNormals(); o.castShadow = true; o.m = m; o.n = n; const s = q.map(v => v.clone().multiplyScalar(0.42).addScaledVector(n, 0.004)), e = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...s[0].toArray(), ...s[1].toArray(), ...s[2].toArray()], 3)), em); e.geometry.computeVertexNormals(); o.add(e); k.add(o); plates.push(o);
  }
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.52, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2) })), h = glow(color, 5, 0.5), l = new THREE.PointLight(color, 0, 60 * size, 1.5); k.add(core); g.add(h, l); g.scale.setScalar(size); g.core = core; g.light = l;
  g.set = (open, t, bright = 1) => { plates.forEach((o, i) => { o.position.copy(o.m).addScaledVector(o.n, open * (0.75 + 0.25 * Math.sin(t * 1.7 + i))); o.rotation.set(open * Math.sin(t * 0.6 + i) * 0.5, 0, open * Math.cos(t * 0.5 + i * 2) * 0.5); }); k.rotation.set(t * 0.23, t * 0.4, 0); em.emissiveIntensity = 0.4 + bright * 3.4; core.scale.setScalar(0.6 + open * 0.5 + Math.sin(t * 3) * 0.03); core.material.color.set(color).multiplyScalar(0.3 + bright * 2); h.material.opacity = bright * (0.25 + open * 0.4); l.intensity = bright * 260 * size; };
  g.set(0, 0, 0.3); return g;
}

/* ---------- a thing the size of a cathedral that walks ---------- */
const span = (m, a, b) => { const d = b.clone().sub(a), l = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); };
export class Walker extends THREE.Group {
  constructor(height, color = 0xffb35c) {
    super(); this.h = height; const sm = shell(), em = seam(color, 3), k = height / 60; sm.color.set(0x4a3426); this.em = em; const body = this.body = new THREE.Group(); this.add(body);
    const hull = new THREE.Mesh(new THREE.OctahedronGeometry(21 * k, 1), sm); hull.scale.set(1.2, 0.72, 1.7); hull.castShadow = true; body.add(hull); for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry((18 + i * 2.6) * k, 0.4 * k, 6, 56), em); t.rotation.x = Math.PI / 2; t.position.y = (6.5 - i * 4.4) * k; t.scale.y = 1.3; body.add(t); }
    const head = this.head = new THREE.Group(); head.position.set(0, -4 * k, 34 * k); body.add(head); const hd = new THREE.Mesh(new THREE.OctahedronGeometry(9.5 * k, 1), sm); hd.scale.set(1, 0.75, 1.5); hd.castShadow = true; head.add(hd); this.eye = new THREE.Mesh(new THREE.SphereGeometry(3.6 * k, 32, 20), new THREE.MeshBasicMaterial({ color })); this.eye.position.set(0, -0.8 * k, 11.4 * k); head.add(this.eye); this.halo = glow(color, 34 * k, 0.6); this.halo.position.copy(this.eye.position); head.add(this.halo); this.lamp = new THREE.SpotLight(color, 0, 320, 0.3, 0.6, 1); this.lamp.position.copy(this.eye.position); this.lamp.target = new THREE.Object3D(); head.add(this.lamp); this.add(this.lamp.target);
    this.legs = [[-1, 1], [1, 1], [-1, -0.1], [1, -0.1], [-1, -1.2], [1, -1.2]].map(([sx, sz], i) => { const seg = (a, b) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(a * k, b * k, 1, 10), sm); m.castShadow = true; this.add(m); return m; }, knee = new THREE.Mesh(new THREE.IcosahedronGeometry(2.7 * k, 1), em); this.add(knee); return { sx, sz, i, hip: V(sx * 14 * k, 0, sz * 15 * k), rest: V(sx * 36 * k, 0, sz * 27 * k), foot: V(), from: V(), to: V(), u: 1, a: seg(2.5, 1.5), b: seg(1.6, 0.45), knee }; }); this.k = k;
  }
  // `ground(x, z)` gives the height of the land. Feet stay planted until the body has moved on, then step.
  place(x, y, z, yaw, ground, dt, onStep) {
    const b = this.body; b.position.set(x, y, z); b.rotation.set(0, yaw, 0); b.updateMatrixWorld(true); const c = Math.cos(yaw), s = Math.sin(yaw), at = v => V(x + v.x * c + v.z * s, 0, z - v.x * s + v.z * c), R = 26 * this.k, L1 = 46 * this.k, L2 = 62 * this.k;
    for (const l of this.legs) {
      const w = at(l.rest); w.y = ground(w.x, w.z); if (!l.on) { l.on = 1; l.foot.copy(w); l.to.copy(w); }
      if (l.u >= 1 && Math.hypot(l.foot.x - w.x, l.foot.z - w.z) > R * (0.75 + (l.i % 3) * 0.16) && !this.legs.some(q => q !== l && q.u < 0.55 && (q.i + l.i) % 2)) { l.u = 0; l.from.copy(l.foot); const dx = w.x - l.foot.x, dz = w.z - l.foot.z; l.to.set(w.x + dx * 0.6, 0, w.z + dz * 0.6); l.to.y = ground(l.to.x, l.to.z); }
      if (l.u < 1) { l.u = Math.min(1, l.u + dt * 0.8); const e = smooth(0, 1, l.u); l.foot.lerpVectors(l.from, l.to, e); l.foot.y += Math.sin(l.u * Math.PI) * 17 * this.k; if (l.u >= 1) onStep?.(l.foot); }
      const hip = l.hip.clone().applyMatrix4(b.matrixWorld), d = l.foot.clone().sub(hip), D = Math.min(d.length(), (L1 + L2) * 0.998), a = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)), dir = d.clone().normalize(), up = V(l.sx * c * 0.45, 1, -l.sx * s * 0.45), side = up.addScaledVector(dir, -up.dot(dir)).normalize(), kn = hip.clone().addScaledVector(dir, Math.cos(a) * L1).addScaledVector(side, Math.sin(a) * L1); span(l.a, hip, kn); span(l.b, kn, l.foot); l.knee.position.copy(kn);
    }
  }
  look(p) { this.head.lookAt(p); this.lamp.target.position.copy(p); }
  bright(v) { this.em.emissiveIntensity = v * 3.4; this.eye.material.color.set(this.halo.material.color).multiplyScalar(0.15 + v * 2.2); this.halo.material.opacity = v * 0.6; this.lamp.intensity = v * 900; }
}

/* ---------- something alive under the ice ---------- */
export class Leviathan extends THREE.Mesh {
  constructor(length = 900, radius = 34) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 40, 220, true).rotateX(Math.PI / 2);
    super(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: 0 }, L: { value: length }, R: { value: radius }, wake: { value: 0 }, fog: { value: new THREE.Color(0x021420) }, near: { value: 90 }, lamp: { value: V() }, amp: { value: 1 } },
      vertexShader: `uniform float t,L,R,amp;varying vec2 u;varying vec3 n,w;varying float z;
      vec3 c(float s){return vec3(sin(s*5.2-t*.5)*46.+sin(s*11.-t*.8)*10.,cos(s*4.1-t*.42)*24.,(s-.5)*L)*vec3(amp,amp,1.);}
      void main(){float s=position.z+.5;float a=atan(position.y,position.x);u=vec2(a/6.2831853+.5,s);vec3 o=c(s),f=normalize(c(s+.004)-o),x=normalize(cross(vec3(0.,1.,0.),f)),y=cross(f,x);
      float r=R*pow(max(sin(min(s*1.02+.012,1.)*3.14159),0.),.42)*(.55+.6*smoothstep(0.,.35,1.-s))*(1.+.07*sin(s*160.));float fin=pow(max(cos(a-1.5708),0.),26.)*R*.75*(.6+.4*sin(s*42.-t*2.));vec3 d=x*cos(a)*1.06+y*sin(a)*.86;vec4 p=modelMatrix*vec4(o+d*(r+fin),1.);n=normalize(mat3(modelMatrix)*d);w=p.xyz;vec4 v=viewMatrix*p;z=-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `uniform float t,wake,near;uniform vec3 fog,lamp;varying vec2 u;varying vec3 n,w;varying float z;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec3 N=normalize(n),V=normalize(cameraPosition-w);if(dot(N,V)<0.)N=-N;float rim=pow(clamp(1.-abs(dot(N,V)),0.,1.),2.6);vec3 lp=lamp-w;float ld=length(lp);float dif=max(dot(N,lp/ld),0.)*420./(ld*ld+300.);vec3 b=mix(vec3(.012,.03,.045),vec3(.05,.10,.12),smoothstep(.1,.9,sin(u.x*6.28)*.5+.5));b*=.72+.28*sin(u.y*900.)*sin(u.x*60.);
      vec3 o=b*(dif+.35);vec2 g=vec2(u.x*34.,u.y*260.),i=floor(g),f=fract(g)-.5;float r=h(i),spot=smoothstep(.34*r+.05,.02,length(f*vec2(1.,1.1)))*step(.62,r);float line=smoothstep(.028,.0,abs(fract(u.x*6.+.08*sin(u.y*60.))-.5))*.9;float wave=pow(.5+.5*sin(u.y*46.-t*3.2),6.)+.25*pow(.5+.5*sin(u.y*13.+t*1.4),4.);
      vec3 hue=mix(vec3(.1,.95,1.),vec3(.75,.35,1.),.5+.5*sin(u.y*17.+t*.4));o+=hue*(spot*1.8+line*1.5)*(wave*1.5+.12)*wake;o+=vec3(.03,.17,.24)*rim*(.35+wake*.6);gl_FragColor=vec4(mix(fog,o,exp(-pow(z/(near*5.),1.5))),1.);${OUT}}` }));
    this.frustumCulled = false; this.L = length;
  }
}
export function eye(radius) {
  const g = new THREE.Group(), u = { t: { value: 0 }, pupil: { value: 0.5 }, open: { value: 0 }, fog: { value: new THREE.Color(0x021420) }, fz: { value: 0 } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), new THREE.ShaderMaterial({ uniforms: u, vertexShader: `varying vec3 q,n,e;void main(){q=normalize(position);vec4 v=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-v.xyz);gl_Position=projectionMatrix*v;}`,
    fragmentShader: `uniform float t,pupil,open,fz;uniform vec3 fog;varying vec3 q,n,e;float h(float x){return fract(sin(x*127.1)*43758.5);}float ns(float x){float i=floor(x);return mix(h(i),h(i+1.),smoothstep(0.,1.,fract(x)));}
    void main(){float r=length(q.xy),a=atan(q.y,q.x);float lid=open*.62+.004-abs(q.y)*(1.+.25*q.x*q.x);vec3 skin=vec3(.018,.05,.065)*(1.+.5*ns(q.y*70.+ns(q.x*9.)*6.))+vec3(.0,.35,.42)*.5*smoothstep(.05,.0,abs(lid));
    float fib=ns(a*38.+ns(r*24.)*1.5)*.6+ns(a*95.)*.4;vec3 iris=mix(vec3(1.,.62,.12),vec3(.05,.85,.8),smoothstep(.16,.5,r))*(.25+1.3*fib)*(1.-smoothstep(.44,.52,r))*smoothstep(.0,.2,r);float slit=length(q.xy*vec2(1./max(pupil,.05),.62));iris*=smoothstep(.2,.26,slit);vec3 white=vec3(.05,.12,.14)*(1.+.6*ns(a*24.)*smoothstep(.5,.8,r));vec3 c=mix(iris*.95,white,smoothstep(.47,.53,r));
    c*=.75+.25*sin(t*1.3);vec3 H=normalize(vec3(-.35,.5,1.));c+=vec3(.7,.95,1.)*pow(max(dot(n,H),0.),160.)*1.8;c+=vec3(.1,.5,.6)*pow(1.-max(dot(n,e),0.),3.)*.5;vec3 o=mix(skin,c,smoothstep(0.,.02,lid));if(q.z<0.)o=skin;float ed=smoothstep(.62,.12,dot(normalize(n),normalize(e)))*(1.-smoothstep(0.,.05,lid)*.6);gl_FragColor=vec4(mix(o,fog,max(fz,ed)),1.);${OUT}}` })); g.add(m); g.u = u; return g;
}

/* ---------- a spiral galaxy, painted once into a texture ---------- */
let SPIRAL = null; export function spiral(renderer, size = 1024) {
  if (SPIRAL) return SPIRAL; const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), old = renderer.getRenderTarget();
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, vertexShader: `varying vec2 u;void main(){u=position.xy;gl_Position=vec4(position.xy,0.,1.);}`, fragmentShader: `precision highp float;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+17.;a*=.5;}return s;}
    void main(){float r=length(u),a=atan(u.y,u.x),l=log(r+.045)*3.4;vec2 w=u*7.;float tw=fb(w)*1.5;float arm=pow(.5+.5*cos(2.*(a+l)+tw),2.4)+.45*pow(.5+.5*cos(4.*(a+l)+1.2+tw*1.4),4.);float cl=fb(u*13.+fb(u*5.)*2.);float fall=exp(-r*3.1)*smoothstep(1.,.62,r);float dust=smoothstep(.42,.72,fb(vec2(a*3.+l*3.,r*9.)+tw))*pow(.5+.5*cos(2.*(a+l)+tw+.85),3.);
    vec3 c=mix(vec3(1.,.80,.55),vec3(.45,.62,1.),smoothstep(.06,.5,r))*arm*fall*(.35+1.5*cl)*2.3;c*=1.-dust*.8;c+=vec3(1.,.84,.62)*(exp(-r*r*190.)*3.2+exp(-r*11.)*1.15);float hii=step(.988,h(floor(u*150.)))*arm*fall*smoothstep(.12,.3,r);c+=vec3(1.,.3,.5)*hii*2.6;float st=step(.9965,h(floor(u*430.)+3.));c+=vec3(.8,.9,1.)*st*fall*4.*(.3+arm);c+=vec3(.2,.25,.42)*exp(-r*4.4)*.32;float lu=max(c.r,max(c.g,c.b));c*=mix(vec3(1.),vec3(1.05,.84,.6),smoothstep(.34,.0,r))/(1.+lu*.8);float A=clamp(max(c.r,max(c.g,c.b))*1.4,0.,1.);gl_FragColor=vec4(c,A)*smoothstep(1.,.8,r);}` })); s.add(q); renderer.setRenderTarget(rt); renderer.render(s, c); renderer.setRenderTarget(old); q.geometry.dispose(); q.material.dispose(); rt.texture.colorSpace = THREE.LinearSRGBColorSpace; return SPIRAL = rt.texture;
}
export function galaxy(renderer, size, k = 1) { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: spiral(renderer), color: new THREE.Color(k, k, k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.renderOrder = -8; m.frustumCulled = false; return m; }

/* ---------- the gate ---------- */
export class Gate extends THREE.Group {
  constructor(R = 300) {
    super(); this.R = R; const sm = shell(), n = 72, r = rng(12), blk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sm, n * 3), o = new THREE.Object3D(); sm.color.set(0x3a3a44); sm.metalness = 0.92; sm.roughness = 0.34; this.spin = new THREE.Group(); this.add(this.spin); this.spin.add(blk);
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = (i + j * 0.33) / n * 6.283, q = R * (1.04 + j * 0.055 + r() * 0.012); o.position.set(Math.cos(a) * q, Math.sin(a) * q, (j - 1) * R * 0.055); o.rotation.set(0, 0, a); o.scale.set(R * r.range(0.035, 0.075), R * r.range(0.075, 0.092), R * r.range(0.05, 0.13)); o.updateMatrix(); blk.setMatrixAt(i * 3 + j, o.matrix); } blk.frustumCulled = false;
    this.rim = seam(0x9fe8ff, 0.2); this.spin.add(new THREE.Mesh(new THREE.TorusGeometry(R * 1.005, R * 0.008, 8, 160), this.rim)); this.rim2 = seam(0xffc070, 0.2); const t2 = new THREE.Mesh(new THREE.TorusGeometry(R * 1.17, R * 0.005, 8, 160), this.rim2); this.add(t2);
    // Four voices: up, right, down, left
    this.locks = HUES.map((c, i) => { const g = new THREE.Group(), a = Math.PI / 2 - i * Math.PI / 2, x = relic(c, R * 0.075); g.position.set(Math.cos(a) * R * 1.09, Math.sin(a) * R * 1.09, R * 0.13); g.add(x); this.add(g); g.x = x; g.v = 0.12; x.light.intensity = 0; x.light.visible = false; return g; });
    this.u = { t: { value: 0 }, o: { value: 0 }, map: { value: null }, hit: { value: 0 } }; this.film = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: `varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float t,o,hit;uniform sampler2D map;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){float r=length(u);vec2 e=u/max(r,.001);float s=r*2.4-t*.35,cs=cos(s),sn=sin(s);vec2 k=vec2(e.x*cs-e.y*sn,e.x*sn+e.y*cs);float w=n(k*2.6+r*5.-t*1.1)*.6+n(k*6.+r*13.-t*2.4)*.4;float a=0.;vec2 q=u*(.62+.1*sin(r*14.-t*4.)*(1.-r))+vec2(cos(w*5.),sin(w*5.))*.05;vec3 far=texture2D(map,q*.5+.5).rgb*.75;float edge=pow(r,7.);vec3 c=far+vec3(.12,.4,.75)*(w*w)*(.16+edge*1.1)+vec3(.5,.8,1.)*edge*(.3+w)*.55;float f=smoothstep(1.-o*1.15,1.12-o*1.15,r);c+=vec3(1.,.9,.7)*exp(-pow((r-(1.-o*1.12))*9.,2.))*2.*step(.01,o)*step(o,.98);gl_FragColor=vec4(c*(1.+hit),f*o);${OUT}}` })); this.add(this.film);
  }
  tick(t, dt, open) { this.u.t.value = t; this.u.o.value = open; this.spin.rotation.z += dt * (0.03 + open * 0.16); this.locks.forEach((g, i) => { g.v = damp(g.v, g.want ?? 0.12, 7, dt); g.x.set(g.v * 0.55, t + i * 2, g.v); }); this.rim.emissiveIntensity = 1.1 + open * 5; this.rim2.emissiveIntensity = 0.9 + open * 3; }
}
