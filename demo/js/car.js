import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COL } from './board.js';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const AX = [1.42, -1.36], WR = .335, AR = .405;
// smooth monotone interpolation through [x, y] points
function curve(P) {
  const n = P.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return x => { x = clamp(x, P[0][0], P[n - 1][0]); let i = 0; while (i < n - 2 && x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * P[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * P[i + 1][1] + (b - a) * h * m[i + 1]; };
}
const yTop = curve([[-2.36, .72], [-2.33, .86], [-2.24, .985], [-2.0, 1.025], [-1.6, 1.02], [-1.0, .985], [0, .955], [.9, .955], [1.15, .935], [1.6, .865], [1.95, .785], [2.15, .71], [2.28, .60], [2.34, .47]]);
const wid = curve([[-2.36, .60], [-2.31, .735], [-2.15, .845], [-1.8, .905], [-1.3, .925], [-.4, .915], [.4, .915], [1.4, .925], [1.8, .89], [2.05, .80], [2.22, .665], [2.34, .47]]);
const yBot = curve([[-2.36, .40], [-2.25, .31], [-2.0, .25], [-1.2, .205], [1.2, .205], [2.05, .235], [2.25, .27], [2.34, .33]]);
function bottom(x) { let y = yBot(x); for (const c of AX) { const d = Math.abs(x - c); if (d < AR) y = Math.max(y, WR + Math.sqrt(AR * AR - d * d)); } return y; }
const SEC = 9;
function section(x) { // half section, sill to centreline: [y, z]
  const b = bottom(x), t = yTop(x), w = wid(x), s = t - .085 - .03 * clamp((x - 1) / 1, 0, 1), h = s - b, lo = yBot(x), k = clamp((b - lo) / .35, 0, 1);
  return [[b, w * (.945 + .05 * k)], [b + h * .16, w * (.98 + .015 * k)], [b + h * .42, w], [b + h * .72, w * .992], [s - .012, w * .968], [s + .04, w * .915], [t - .025, w * .74], [t - .006, w * .42], [t, 0]];
}
function cr(P, v) { const n = P.length - 1, f = clamp(v, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i, p = j => P[clamp(j, 0, n)], o = []; for (let k = 0; k < 2; k++) { const a = p(i - 1)[k], b = p(i)[k], c = p(i + 1)[k], d = i + 2 > n ? (k ? -p(n - 1)[1] : p(n - 1)[0]) : p(i + 2)[k]; o.push(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)); } return o; }
const body = (x, v) => { const [y, z] = cr(section(x), v); return V3(x, y, z); };
const roof = curve([[-1.86, 1.01], [-1.55, 1.135], [-1.2, 1.29], [-.8, 1.405], [-.35, 1.45], [.05, 1.435], [.4, 1.335], [.75, 1.14], [1.08, .945]]);
const cab = (x, v) => { // greenhouse: belt line to roof centre
  const r = roof(x), f = clamp((r - .95) / .5, 0, 1), wb = wid(x) * .895 - .1 * clamp((x - .7) / .4, 0, 1) - .07 * clamp((-1.3 - x) / .55, 0, 1), y0 = yTop(x) - .06, wr = wb * (1 - .27 * f);
  const P = [[y0, wb], [y0 + (r - y0) * .33, wb * (1 - .075 * f)], [y0 + (r - y0) * .68, wb * (1 - .175 * f)], [r - .055 * f, wr], [r - .012 * f, wr * .82], [r, wr * .45], [r, 0]]; const [y, z] = cr(P, v); return V3(x, y, z);
};
function loft(fn, xs, v0, v1, nv, off = 0, sides = [1, -1], hole) {
  const p = [], ix = [], n = xs.length; let base = 0;
  for (const s of sides) {
    for (let i = 0; i < n; i++) for (let j = 0; j <= nv; j++) {
      const v = v0 + (v1 - v0) * j / nv, q = fn(xs[i], v); if (off) { const e = .004, a = fn(xs[i] + e, v).sub(fn(xs[i] - e, v)), b = fn(xs[i], Math.min(1, v + e)).sub(fn(xs[i], Math.max(0, v - e))), N = b.cross(a).normalize(); if (N.dot(V3(0, q.y - .6, q.z + .001)) < 0) N.negate(); q.addScaledVector(N, off); }
      p.push(q.x, q.y, q.z * s);
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < nv; j++) { if (hole?.((xs[i] + xs[i + 1]) / 2, v0 + (v1 - v0) * (j + .5) / nv)) continue; const a = base + i * (nv + 1) + j, b = a + nv + 1; s > 0 ? ix.push(a, a + 1, b, a + 1, b + 1, b) : ix.push(a, b, a + 1, a + 1, b, b + 1); }
    base += n * (nv + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  // weld the centreline so the two halves shade as one
  const N = g.attributes.normal, P2 = g.attributes.position; for (let i = 0; i < P2.count; i++) if (Math.abs(P2.getZ(i)) < 1e-4) { const l = Math.hypot(N.getX(i), N.getY(i)) || 1; N.setXYZ(i, N.getX(i) / l, N.getY(i) / l, 0); }
  return g;
}
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

export function buildCar() {
  const g = new THREE.Group(), shell = new THREE.Group(), guts = new THREE.Group(), tilt = new THREE.Group(); g.add(tilt); tilt.add(shell, guts);
  const P = o => new THREE.MeshPhysicalMaterial(o), solid = [];
  const S = m => { m.userData.o = m.opacity; solid.push(m); return m; };
  const paint = S(P({ color: 0x14687c, metalness: .4, roughness: .32, clearcoat: 1, clearcoatRoughness: .04, side: THREE.DoubleSide }));
  const black = S(P({ color: 0x0c0b0c, roughness: .35, clearcoat: .6, side: THREE.DoubleSide })), trim = S(P({ color: 0x161415, roughness: .75, side: THREE.DoubleSide })), chrome = S(P({ color: 0xd8cfc4, metalness: 1, roughness: .18, side: THREE.DoubleSide }));
  const glass = S(P({ color: 0x0b1316, metalness: .2, roughness: .04, clearcoat: 1, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false }));
  const head = S(new THREE.MeshStandardMaterial({ color: 0xfff3da, emissive: 0xffe2ae, emissiveIntensity: 3.2, side: THREE.DoubleSide })), tail = S(new THREE.MeshStandardMaterial({ color: 0x5a0a08, emissive: 0xff1c0c, emissiveIntensity: 1.2, side: THREE.DoubleSide }));
  const xs = new Set(range(-2.36, 2.34, 150)); for (const c of AX) for (let i = 0; i <= 26; i++) { const a = Math.PI * i / 26; xs.add(c + Math.cos(a) * AR * .9999); } for (const c of AX) { xs.add(c + AR + .0005); xs.add(c - AR - .0005); }
  const X = [...xs].sort((a, b) => a - b);
  const add = (geo, m, sh = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = sh; o.receiveShadow = true; shell.add(o); return o; };
  const bodyG = loft(body, X, 0, 1, 34, 0, [1, -1], (x, v) => x > -1.5 && x < .92 && v > .705); add(bodyG, paint);
  // nose and tail caps
  const cap = (x, dx) => { const p = [], ix = [], n = 40, c = section(x); const ym = (c[0][0] + c[8][0]) / 2; p.push(x + dx, ym, 0); const ring = []; for (let i = 0; i <= n; i++) ring.push(body(x, i / n)); for (let i = n; i >= 0; i--) { const q = body(x, i / n); q.z *= -1; ring.push(q); } for (const k of [.62, 1]) ring.forEach(q => p.push(x + dx * (1 - k * k), ym + (q.y - ym) * k, q.z * k)); const R = ring.length; for (let i = 0; i < R; i++) { const j = (i + 1) % R; ix.push(0, 1 + i, 1 + j, 1 + i, 1 + R + i, 1 + j, 1 + j, 1 + R + i, 1 + R + j); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setIndex(ix); G.computeVertexNormals(); return G; };
  const nose = cap(2.34, .028), rear = cap(-2.36, -.02); add(nose, paint); add(rear, paint);
  const cabG = loft(cab, range(-1.86, 1.08, 90), 0, 1, 26); add(cabG, glass, false);
  add(loft(cab, range(-1.02, .26, 40), .5, 1, 16, .006), paint);
  const strip = (fn, pts, w, off, m) => { // ribbon that follows the surface through [x, v] points
    const p = [], ix = []; for (const s of [1, -1]) { const b0 = p.length / 3; pts.forEach(([x, v], i) => { const q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)], c = fn(x, v), t = fn(q[0], q[1]).sub(fn(r[0], r[1])).normalize(), e = .01, n = fn(x, Math.min(1, v + e)).sub(fn(x, Math.max(0, v - e))).cross(fn(x + e, v).sub(fn(x - e, v))).normalize(); if (n.dot(V3(0, c.y - .6, c.z)) < 0) n.negate(); const k = n.clone().cross(t).normalize().multiplyScalar((typeof w === 'function' ? w(x) : w) / 2); c.addScaledVector(n, off); for (const d of [1, -1]) p.push(c.x + k.x * d, c.y + k.y * d, (c.z + k.z * d) * s); if (i) { const a = b0 + i * 2; ix.push(a - 2, a - 1, a, a - 1, a + 1, a); } }); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setIndex(ix); G.computeVertexNormals(); return add(G, m, false);
  };
  const line = (a, b, n = 24) => range(0, 1, n).map(t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  strip(cab, line([1.06, .47], [-1.84, .47], 70), x => .062, .007, paint); add(loft(cab, range(-1.845, -1.0, 30), .36, .60, 10, .006), paint); // roof rail, front pillar to rear pillar
  strip(cab, line([-.22, .02], [-.30, .5]), .085, .008, black); strip(cab, line([-1.05, .02], [-1.02, .5]), .05, .008, black);
  strip(cab, line([.98, .035], [-1.72, .035], 60), .016, .012, chrome);
  for (const [a, b] of [[[.86, .06], [.93, .545]], [[-.17, .03], [-.2, .545]]]) strip(body, line(a, b), .007, .0015, trim);
  strip(body, [...line([-1.0, .545], [-.93, .4], 12), ...line([-.93, .4], [-.9, .17], 12)], .007, .0015, trim); strip(body, line([1.0, .055], [-.95, .055], 40), .05, .004, trim); strip(body, line([1.02, .60], [2.12, .60], 40), .006, .0015, trim); strip(body, line([-1.86, .62], [-2.25, .62], 20), .006, .0015, trim);
  strip(body, line([.02, .455], [-.16, .455], 10), .022, .014, chrome); strip(body, line([-.72, .455], [-.88, .455], 10), .022, .014, chrome);
  add(loft(body, range(1.93, 2.235, 18), .43, .56, 8, .005), black, false); add(loft(body, range(1.97, 2.225, 18), .51, .545, 4, .009), head, false); add(loft(body, range(2.1, 2.225, 10), .45, .50, 4, .009), head, false);
  add(loft(body, range(-2.335, -2.02, 18), .44, .54, 8, .006), tail, false);
  const mid = (w, h, d, x, y, m, z = 0) => { const o = add(new RoundedBoxGeometry(d, h, w, 3, Math.min(d, h) * .45), m, false); o.position.set(x, y, z); return o; };
  mid(.98, .035, .03, -2.372, .80, tail); mid(.42, .11, .02, -2.378, .64, new THREE.MeshStandardMaterial({ color: 0xefe6d6, roughness: .5 })); mid(1.05, .11, .06, -2.33, .43, trim);
  mid(.84, .075, .05, 2.35, .375, black); mid(.7, .02, .03, 2.366, .505, chrome);
  for (const s of [1, -1]) { const m = mid(.17, .105, .13, .78, 1.02, paint, s * .985); m.rotation.y = s * .15; const f = mid(.15, .085, .01, .712, 1.02, chrome, s * .985); f.rotation.y = s * .15; mid(.1, .025, .05, .8, .985, black, s * .89); }
  for (const c of AX) for (const s of [1, -1]) { const lip = add(new THREE.TorusGeometry(AR, .012, 8, 40, Math.PI), trim, false); lip.position.set(c, WR, s * (wid(c) * .997)); const well = add(new THREE.CylinderGeometry(AR, AR, .34, 32, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a0909, side: THREE.DoubleSide, roughness: 1 }), false); well.position.set(c, WR, s * .74); const wb = add(new THREE.CircleGeometry(AR, 32, 0, Math.PI), well.material, false); wb.position.set(c, WR, s * .575); solid.push(Object.assign(well.material, { userData: { o: 1 } })); }
  // see-through skin
  const xm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending, uniforms: { a: { value: 0 }, c1: { value: new THREE.Color(0x0e3a4a) }, c2: { value: new THREE.Color(0xffd9a6) } }, vertexShader: 'varying vec3 n,e;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,e;uniform float a;uniform vec3 c1,c2;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(e))),2.6);gl_FragColor=vec4(mix(c1,c2,f),a*(.04+.62*f));}' });
  const xray = new THREE.Group(); [bodyG, nose, rear, cabG].forEach(G => { const m = new THREE.Mesh(G, xm); m.renderOrder = 6; xray.add(m); }); tilt.add(xray);

  // ---- running gear and interior
  const put = (o, x, y, z, par = guts) => { o.position.set(x, y, z); o.traverse(m => { m.castShadow = m.receiveShadow = true; }); par.add(o); return o; };
  const M = (c, r = .7, m = 0, x = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, ...x }), rbox = (w, h, d, r, m) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), m);
  const rubber = M(0x131212, .9), alloy = M(0xcfc6bb, .25, 1), iron = M(0x5d5752, .4, 1), leather = M(0x8a4b2a, .62, 0, { clearcoat: .2, transparent: true }), dark = M(0x1f1b1a, .8), grey = M(0x3a3533, .6, .3);
  put(rbox(3.5, .05, 1.42, .02, dark), 0, .235, 0); put(rbox(.9, .3, 1.0, .06, grey), 1.55, .42, 0); put(rbox(.75, .24, .9, .06, grey), -1.62, .4, 0);
  const wheels = AX.flatMap((x, i) => [1, -1].map(s => {
    const piv = new THREE.Group(), spin = new THREE.Group(); piv.position.set(x, WR, s * .805); g.add(piv); piv.add(spin);
    const tyre = new THREE.Mesh(new THREE.LatheGeometry([[.235, -.1], [.25, -.112], [.3, -.115], [.326, -.1], [.335, -.075], [.335, .075], [.326, .1], [.3, .115], [.25, .112], [.235, .1]].map(p => new THREE.Vector2(...p)), 56).rotateX(Math.PI / 2), rubber); spin.add(tyre);
    spin.add(new THREE.Mesh(new THREE.LatheGeometry([[.238, -.1], [.222, -.09], [.215, .06], [.236, .102], [.243, .104]].map(p => new THREE.Vector2(...p)), 56).rotateX(Math.PI / 2), Object.assign(alloy.clone(), { side: THREE.DoubleSide })));
    for (let k = 0; k < 10; k++) { const sp = rbox(.2, .021, .03, .008, alloy); const a = k * Math.PI / 5 + (k % 2 ? .085 : -.085); sp.position.set(Math.cos(a) * .125, Math.sin(a) * .125, s * .082); sp.rotation.z = a; spin.add(sp); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.036, .042, .05, 20).rotateX(Math.PI / 2), alloy); hub.position.z = s * .082; spin.add(hub);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(.165, .165, .02, 36).rotateX(Math.PI / 2), iron); disc.position.z = s * .02; spin.add(disc);
    const cal = rbox(.07, .15, .055, .015, M(0xd8431c, .4)); cal.position.set(-.13, .045, s * .03); piv.add(cal); piv.traverse(m => { m.castShadow = true; m.receiveShadow = true; }); return { piv, spin, front: i === 0 };
  }));
  const seat = (x, z, w = .5) => { const s = new THREE.Group(), b = rbox(.52, .15, w, .06, leather), k = rbox(.15, .62, w * .96, .065, leather), h = rbox(.1, .17, w * .5, .045, leather); b.position.set(0, .1, 0); k.position.set(-.29, .42, 0); k.rotation.z = .24; h.position.set(-.41, .8, 0); h.rotation.z = .16; s.add(b, k, h); put(s, x, .34, z); };
  seat(-.12, -.39); seat(-.12, .39); seat(-.98, 0, 1.24);
  put(rbox(.26, .15, 1.42, .06, dark), .86, .87, 0); put(rbox(.95, .19, .2, .05, dark), .05, .36, 0);
  // steering
  const D = -.39, colm = V3(.44, .86, D), base = V3(1.12, .50, D), dirv = base.clone().sub(colm), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dirv.clone().normalize());
  const rod = (a, b, r, m, n = 20) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), n), m); o.quaternion.setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize()); put(o, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return o; };
  rod(colm, base, .018, alloy); rod(V3(1.12, .5, D), V3(1.36, .3, D * .6), .016, alloy); rod(V3(1.36, .3, -.62), V3(1.36, .3, .62), .022, iron);
  const tq = colm.clone().addScaledVector(dirv, .42), torque = new THREE.Mesh(new THREE.CylinderGeometry(.052, .052, .12, 28), M(0x2b78a8, .35, .3, { emissive: COL.steer, emissiveIntensity: 0 })); torque.quaternion.copy(q); put(torque, tq.x, tq.y, tq.z); const eps = new THREE.Mesh(new THREE.CylinderGeometry(.047, .047, .15, 24).rotateX(Math.PI / 2), alloy); put(eps, tq.x + .1, tq.y - .04, D + .09);
  const wheel = new THREE.Group(); wheel.position.copy(colm); wheel.quaternion.copy(q); const turn = new THREE.Group(); wheel.add(turn); guts.add(wheel); turn.add(new THREE.Mesh(new THREE.TorusGeometry(.182, .017, 14, 56).rotateX(Math.PI / 2), M(0x191616, .55, 0, { clearcoat: .3 }))); const pad = rbox(.13, .05, .1, .022, M(0x191616, .5)); turn.add(pad); for (const a of [0, Math.PI, Math.PI / 2]) { const sp = rbox(.15, .012, .028, .005, alloy); sp.position.set(Math.cos(a) * .115, .004, Math.sin(a) * .115); sp.rotation.y = -a; turn.add(sp); } turn.traverse(m => { m.castShadow = true; });
  // pedals hinge at the top
  const pedal = (z, w, c) => { const p = new THREE.Group(), arm = rbox(.018, .24, .02, .006, iron), f = rbox(.022, .105, w, .008, M(0x2a2626, .5, .4)); arm.position.y = -.12; f.position.set(-.012, -.25, 0); f.rotation.z = -.35; const s = rbox(.075, .06, .06, .012, M(c, .4, .1, { emissive: c, emissiveIntensity: 0 })); s.position.set(.035, 0, 0); p.add(f, arm); const h = new THREE.Group(); h.add(p, s); put(h, 1.0, .60, z); return { p, s }; };
  const gas = pedal(-.27, .055, COL.gas), brk = pedal(-.42, .1, COL.brake);
  // car computer, battery, E-stop
  const ecuM = M(0xb9afa4, .38, .85), ecu = new THREE.Group(); ecu.add(rbox(.2, .05, .26, .01, ecuM)); for (let i = 0; i < 9; i++) { const f = rbox(.19, .022, .007, .002, ecuM); f.position.set(0, .034, -.105 + i * .026); ecu.add(f); } const cn = rbox(.05, .045, .2, .008, dark); cn.position.set(-.12, 0, 0); ecu.add(cn); put(ecu, 1.0, .66, .47); ecu.rotation.z = .5;
  const bat = new THREE.Group(); bat.add(rbox(.27, .19, .18, .015, M(0x1a1819, .5)), Object.assign(rbox(.272, .05, .182, .01, M(0xd8431c, .5)), {})); bat.children[1].position.y = .055; for (const s of [1, -1]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.013, .015, .035, 16), alloy); t.position.set(.08 * s, .11, .045); bat.add(t); } put(bat, 1.72, .69, .5);
  const es = new THREE.Group(); es.add(rbox(.11, .06, .11, .012, M(0xf2b61c, .5))); const mush = new THREE.Group(); mush.add(new THREE.Mesh(new THREE.CylinderGeometry(.043, .04, .022, 32), M(0xd3180f, .3, 0, { clearcoat: 1 }))); const stem = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .03, 20), dark); stem.position.y = -.022; mush.add(stem); mush.position.y = .068; es.add(mush); put(es, .16, .485, 0);
  const slot = new THREE.Object3D(); slot.position.set(.70, .70, .02); slot.rotation.set(0, -Math.PI / 2, 0, 'YXZ'); slot.rotation.x = .62; slot.scale.setScalar(.0023); guts.add(slot);

  // ---- harness: wires in their real colours, with light running along them
  slot.updateMatrix(); const bp = (x, y, h = 4) => V3(x - 50, h, y - 40).applyMatrix4(slot.matrix), outv = V3(0, .25, 1).applyQuaternion(slot.quaternion).normalize();
  const flow = (col) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(col) }, a: { value: 0 }, t: { value: 0 }, n: { value: 4 } }, vertexShader: 'varying vec2 u;varying vec3 n2,e;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);n2=normalMatrix*normal;e=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;varying vec3 n2,e;uniform vec3 c;uniform float a,t,n;void main(){float p=fract(u.x*n-t),k=.22+2.6*exp(-pow((p-.5)*6.,2.)),f=abs(dot(normalize(n2),normalize(e)));gl_FragColor=vec4(c*k*a*(.25+.75*f),1.);}' });
  const WC = { ACC_A: 0x1d1a1a, ACC_B: 0xe77a1b, BRK_A: 0xf0ebe0, BRK_B: 0x7a3fb0, STR_A: 0x2462c9, STR_B: 0x8c8a88 }, flows = {}, labels = [];
  const wire = (id, pts, ins, glow, r = .0042) => { const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n = Math.round(c.getLength() * 60); const m = new THREE.Mesh(new THREE.TubeGeometry(c, n, r, 8), M(ins, .45, 0, { clearcoat: .4 })); m.castShadow = true; guts.add(m); const f = new THREE.Mesh(new THREE.TubeGeometry(c, n, r * 1.7, 8), flow(glow)); f.renderOrder = 4; f.material.uniforms.n.value = c.getLength() * 3.2; guts.add(f); flows[id] = { f, a: 0, want: 0, sp: 1 }; };
  const ids = Object.keys(WC), sysc = [COL.gas, COL.gas, COL.brake, COL.brake, COL.steer, COL.steer];
  ids.forEach((id, i) => {
    const j = bp(9.2 + 5.08 * i, 79), k = bp(64 + 5.08 * i, 79), o = (i - 2.5) * .011, d1 = j.clone().addScaledVector(outv, .07), d2 = k.clone().addScaledVector(outv, .07);
    const src = i < 2 ? V3(1.06, .6 + (i - .5) * .02, -.27) : i < 4 ? V3(1.06, .6 + (i - 2.5) * .02, -.42) : V3(tq.x - .02, tq.y + .055, D + (i - 4.5) * .03);
    wire('S' + i, i < 4 ? [src, V3(1.13, .66 + o, src.z + .02), V3(1.06, .73 + o, -.16 + o), V3(.86, .60 + o, -.23 + o), V3(.62, .545 + o, -.17 + o), d1, j] : [src, V3(tq.x - .05, tq.y + .1, D + .09 + o), V3(.62, .60 + o, -.24 + o), d1, j], WC[id], sysc[i]);
    wire('E' + i, [k, d2, V3(.62, .55 + o, .19 + o), V3(.74, .56 + o, .34 + o), V3(.85, .615 + o * .6, .47 + o * 3), V3(.90, .612, .47 + o * 3)], WC[id], sysc[i]);
  });
  const p1 = bp(4, 18), p2 = bp(4, 23), p3 = bp(4, 28), p4 = bp(4, 33), lf = V3(-1, .1, .1).applyQuaternion(slot.quaternion).normalize(), L = (p, d) => p.clone().addScaledVector(lf, d);
  wire('B+', [V3(1.8, .81, .545), V3(1.72, .86, .40), V3(1.3, .82, .24), V3(1.02, .79, .02), V3(.9, .79, -.12), L(p1, .05), p1], 0xc22a1c, COL.power, .006); wire('B-', [V3(1.64, .81, .545), V3(1.6, .85, .38), V3(1.28, .80, .21), V3(1.0, .77, 0), V3(.88, .77, -.13), L(p2, .05), p2], 0x1b1818, COL.power, .006);
  wire('X1', [p3, L(p3, .055), V3(.55, .52, -.15), V3(.36, .475, -.06), V3(.21, .485, -.02)], 0xe8c022, COL.power); wire('X2', [V3(.21, .485, .02), V3(.38, .465, -.03), V3(.57, .50, -.165), L(p4, .06), p4], 0xe8c022, COL.power);
  const mark = (t, s, v, dx, dy) => labels.push({ t, s, v, dx, dy, par: guts });
  mark('Controller board', 'shown at 2.3 times real size', V3(.70, .76, .02), 40, -150); mark('Gas and brake sensors', 'on the real pedals', V3(1.0, .63, -.35), -190, -30); mark('Steering sensor', 'on the column', V3(tq.x, tq.y + .05, tq.z), -190, -110); mark('Car computer', 'reads six wires', V3(1.0, .72, .47), 40, -105); mark('12 V battery', '', V3(1.72, .8, .5), -60, -20); mark('Emergency stop', 'in the relay power loop', V3(.16, .56, 0), 90, 50);

  let xv = 0, spin = 0, roll = 0, pitch = 0;
  return { g, slot, labels, tq, headAt: V3(2.2, .62, 0),
    update(dt, sim, seeThrough) {
      const c = sim.car; g.position.set(c.x, 0, c.z); g.rotation.y = c.h;
      xv += ((seeThrough ? 1 : 0) - xv) * Math.min(1, dt * 5); if (Math.abs(xv - (seeThrough ? 1 : 0)) < .004) xv = seeThrough ? 1 : 0;
      for (const m of solid) { const o = m.userData.o * (1 - xv); m.opacity = o; const tr = o < .999 || m === glass; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.depthWrite = m !== glass && o > .5; }
      leather.opacity = 1 - xv * .8; leather.depthWrite = xv < .5; shell.visible = xv < .995; xray.visible = xv > .01; xm.uniforms.a.value = xv; shell.children.forEach(o => { if (o.userData.sh === undefined) o.userData.sh = o.castShadow; o.castShadow = o.userData.sh && xv < .6; });
      spin -= c.v * dt / WR; wheels.forEach(w => { w.spin.rotation.z = spin; w.piv.rotation.y = w.front ? -c.st : 0; });
      roll += (clamp(c.yaw * c.v || 0, -9, 9) * -.0085 - roll) * Math.min(1, dt * 5); pitch += (clamp(c.a, -10, 7) * .0042 - pitch) * Math.min(1, dt * 5); tilt.rotation.set(roll, 0, pitch);
      turn.rotation.y = c.st * 5.2; brk.p.rotation.z = -sim.driver * .5; mush.position.y += ((sim.estop ? .068 : .05) - mush.position.y) * Math.min(1, dt * 25);
      tail.emissiveIntensity += ((c.brk > .05 ? 7 : 1.2) - tail.emissiveIntensity) * Math.min(1, dt * 18);
      const e = sim.ecu, C = [[430, 1550], [790, 3110], [3520, 1430], [1530, 1470], [2500, 1400], [2570, 1400]], lv = i => Math.min(1, Math.abs(e[i] - C[i][0]) / C[i][1]);
      const set = (n, a, s = 1) => { flows[n].want = a; flows[n].sp = s; }; for (let i = 0; i < 6; i++) { const v = lv(i), a = .5 + v * 1.7, s = .7 + v * 2.2; set('S' + i, sim.relay[i >> 1] ? 0 : a, s); set('E' + i, a, s); }
      set('B+', .5); set('B-', .22); set('X1', sim.estop ? .6 : .1, sim.estop ? 1 : 0); set('X2', sim.estop ? .6 : 0);
      for (const n in flows) { const f = flows[n], u = f.f.material.uniforms; f.a += (f.want - f.a) * Math.min(1, dt * 14); f.f.visible = f.a > .01; u.a.value = f.a; u.t.value = (u.t.value + dt * f.sp) % 1000; }
      gas.s.material.emissiveIntensity = sim.relay[0] ? 0 : .35; brk.s.material.emissiveIntensity = sim.relay[1] ? 0 : .35 + sim.driver * 1.5; torque.material.emissiveIntensity = sim.relay[2] ? 0 : .35;
    } };
}
