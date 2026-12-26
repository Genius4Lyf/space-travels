// The player's country: its name, its flag on the pole, and the same flag as a patch on the suit.
import * as THREE from 'three';
import { T, G } from './core.js';

// Country code and a longitude, so the photo can turn the Earth to show home.
const LON = Object.fromEntries('ad:1 ae:55 af:69 ag:-61 ai:-63 al:19 am:44 ao:13 ar:-64 as:-170 at:16 au:134 aw:-69 ax:19 az:49 ba:18 bb:-59 bd:90 be:4 bf:-1 bg:23 bh:50 bi:29 bj:2 bl:-62 bm:-64 bn:114 bo:-68 bq:-68 br:-50 bs:-77 bt:89 bw:25 by:27 bz:-88 ca:-95 cc:96 cd:23 cf:18 cg:15 ch:8 ci:-4 ck:-159 cl:-71 cm:9 cn:108 co:-74 cr:-84 cu:-82 cv:-23 cw:-69 cx:105 cy:33 cz:14 de:13 dj:43 dk:12 dm:-61 do:-69 dz:3 ec:-79 ee:24 eg:31 eh:-13 er:38 es:-3 et:38 fi:24 fj:178 fk:-57 fm:151 fo:-6 fr:2 ga:9 gb-eng:-1 gb-sct:-4 gb-wls:-4 gb:0 gd:-61 ge:44 gf:-52 gg:-2 gh:0 gi:-5 gl:-51 gm:-16 gn:-13 gp:-61 gq:8 gr:23 gt:-90 gu:144 gw:-15 gy:-58 hk:114 hn:-87 hr:15 ht:-72 hu:19 id:115 ie:-6 il:35 im:-4 in:79 iq:44 ir:51 is:-21 it:12 je:-2 jm:-76 jo:35 jp:139 ke:36 kg:74 kh:104 ki:173 km:43 kn:-62 kp:125 kr:126 kw:47 ky:-81 kz:67 la:102 lb:35 lc:-61 li:9 lk:79 lr:-10 ls:27 lt:25 lu:6 lv:24 ly:13 ma:-7 mc:7 md:28 me:19 mf:-63 mg:47 mh:171 mk:21 ml:-8 mm:96 mn:106 mo:113 mp:145 mq:-61 mr:-15 ms:-62 mt:14 mu:57 mv:73 mw:35 mx:-100 my:101 mz:32 na:17 nc:166 ne:2 nf:167 ng:3 ni:-86 nl:4 no:10 np:85 nr:166 nu:-169 nz:174 om:58 pa:-79 pe:-77 pf:-149 pg:147 ph:120 pk:67 pl:21 pm:-56 pn:-130 pr:-66 ps:34 pt:-9 pw:134 py:-57 qa:51 re:55 ro:26 rs:20 ru:60 rw:30 sa:46 sb:160 sc:55 sd:32 se:18 sg:103 sh:-5 si:14 sk:17 sl:-13 sm:12 sn:-17 so:45 sr:-55 ss:31 st:6 sv:-89 sx:-63 sy:36 sz:31 tc:-71 td:15 tg:1 th:100 tj:68 tk:-171 tl:125 tm:58 tn:10 to:-175 tr:28 tt:-61 tv:179 tw:121 tz:39 ua:34 ug:32 us:-95 uy:-56 uz:66 va:12 vc:-61 ve:-66 vg:-64 vi:-64 vn:106 vu:168 wf:-176 ws:-171 xk:21 ye:45 yt:45 za:28 zm:28 zw:31'.split(' ').map(x => { const [c, l] = x.split(':'); return [c, +l]; }));
export const NONE = 'zz', known = c => c === NONE || c in LON, lon = c => LON[c] ?? 15;
const OWN = { zz: 'Downrange', 'gb-eng': 'England', 'gb-sct': 'Scotland', 'gb-wls': 'Wales', cd: 'DR Congo', cg: 'Congo', mm: 'Myanmar', hk: 'Hong Kong', mo: 'Macao', ps: 'Palestine' }; let dn; try { dn = new Intl.DisplayNames(['en'], { type: 'region' }); } catch {}
export const flagName = c => OWN[c] || dn?.of(c.toUpperCase()) || c.toUpperCase(), flagUrl = c => `flags/${c}.webp`, emoji = c => c.length === 2 && c !== NONE ? String.fromCodePoint(...[...c].map(x => 127397 + x.toUpperCase().charCodeAt(0))) : '';
export const LIST = Object.keys(LON).map(c => [c, flagName(c)]).sort((a, b) => a[1].localeCompare(b[1], 'en'));
// Best guess before the player chooses: where they are now, then the region of their browser's language.
export async function guess(ask) { if (ask) try { const r = await fetch('api/where', { signal: AbortSignal.timeout(4000) }); if (r.ok) { const { country: c } = await r.json(); if (c && known(c)) return c; } } catch {} try { const c = new Intl.Locale(navigator.language).region?.toLowerCase(); if (c && known(c)) return c; } catch {} return NONE; }

// The folds in the cloth: still where there is no air, moving where there is wind.
export function drape(g, t, air) {
  const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = -q.getY(i); q.setZ(i, air ? Math.sin(x * 8 - t * 5 + y) * 0.085 * x + Math.sin(x * 3.4 - t * 3.1) * 0.06 * x : (Math.sin(x * 13 + 0.6 + y) * 0.034 + Math.sin(x * 5.3 + y * 1.8) * 0.05) * (0.3 + y * 0.7)); } q.needsUpdate = true; g.computeVertexNormals();
}
// A country's flag for somebody else's pole
export async function flagTexture(code) {
  let i = null; if (code !== NONE && known(code)) { i = new Image(); i.src = flagUrl(code); try { await i.decode(); } catch { i = null; } }
  const c = document.createElement('canvas'), ratio = i ? i.naturalWidth / i.naturalHeight : 1.6; c.height = 256; c.width = Math.round(256 * ratio); const g = c.getContext('2d'); if (i) g.drawImage(i, 0, 0, c.width, c.height); else Flag.own(g, c.width, c.height);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return { map, ratio };
}

/* ---------- one texture shared by the pole and the photo, one by every suit ---------- */
const W = 768, H = 512; let cv, sheet, want = '';
export const Flag = {
  code: NONE, ratio: 1.6, tex: null, ready: Promise.resolve(),
  init(own) {
    cv = Object.assign(document.createElement('canvas'), { width: W, height: H }); this.own = own; this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    // The suit picture has a flag patch on it. Keep a copy that can be painted over.
    G.suit?.traverse(o => { const m = o.material; if (!m?.map || sheet) return; const t = m.map, c = document.createElement('canvas'), i = t.image; c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); const n = new THREE.CanvasTexture(c); for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'channel']) n[k] = t[k]; n.anisotropy = 8; sheet = { c, n }; m.map = n; t.dispose(); }); this.paint(null);
  },
  set(code) {
    if (!known(code)) code = NONE; if (code === want) return this.ready; want = code;
    return this.ready = (async () => { let i = null; if (code !== NONE) { i = new Image(); i.src = flagUrl(code); try { await i.decode(); } catch { i = null; } } if (want !== code) return this.ready; this.code = i ? code : NONE; if (!i) want = this.code; this.paint(i); })();
  },
  paint(i) {
    const g = cv.getContext('2d'); this.ratio = i ? i.naturalWidth / i.naturalHeight : 1.6; g.clearRect(0, 0, W, H); if (i) g.drawImage(i, 0, 0, W, H); else this.own(g, W, H); this.tex.needsUpdate = true;
    if (sheet) { const q = sheet.c.getContext('2d'), k = sheet.c.width / 2048; q.save(); /* corner by the pole, then along the flag, then down it */ q.setTransform(0.236 * k, 0.972 * k, -0.975 * k, 0.222 * k, 115.5 * k, 1305.6 * k); q.fillStyle = '#c9c6bd'; q.fillRect(3, 3, 72.4, 48); const h = Math.min(44, 68 / this.ratio), w = h * this.ratio; q.drawImage(cv, (78.4 - w) / 2, (54 - h) / 2, w, h); q.restore(); sheet.n.needsUpdate = true; }
  }
};
