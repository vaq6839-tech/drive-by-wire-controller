import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const V = (x, y) => new THREE.Vector2(x, y);
// Generic two-stick gamepad. Units are centimetres, face up (+y), triggers away from the viewer (-z).
export function buildPad(env) {
  const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = .85;
  const cam = new THREE.PerspectiveCamera(25.5, 1.5, 1, 100); cam.position.set(0, 27, 21); cam.lookAt(0, -.4, -1.45);
  const key = new THREE.DirectionalLight(0xffc68a, 2.0); key.position.set(-9, 14, -7); const fill = new THREE.DirectionalLight(0xa9c4ff, 1.1); fill.position.set(8, 12, 9); scene.add(key, fill);
  const g = new THREE.Group(); scene.add(g); const M = (c, r = .45, m = 0, x = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, ...x });
  const shellM = M(0xe4dacb, .5, 0, { clearcoat: .25 }), darkM = M(0x1b1817, .5, 0, { clearcoat: .3 }), stickM = M(0x24201f, .8);
  const s = new THREE.Shape(); const h = [[0, -4.35], [3.2, -4.5], [5.7, -4.2], [7.1, -2.6], [7.75, .4], [8.05, 3.6], [7.35, 5.5], [5.9, 5.55], [4.55, 4.05], [3.3, 2.75], [1.6, 2.45], [0, 2.4]];
  const pts = [...h.map(p => V(p[0], -p[1])), ...h.slice(1, -1).reverse().map(p => V(-p[0], -p[1]))]; const sp = new THREE.SplineCurve([...pts, pts[0]]).getPoints(180); s.setFromPoints(sp);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: true, bevelThickness: 1.05, bevelSize: .95, bevelOffset: -.75, bevelSegments: 14, curveSegments: 40 }).rotateX(-Math.PI / 2).translate(0, -1.2, 0), shellM); g.add(body); const top = .95;
  const hit = {}, act = {}; const reg = (id, o) => { o.traverse(m => m.userData.hit = id); hit[id] = o; return o; };
  const tag = (t, w, col, size = 150) => { const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d'); q.fillStyle = col; q.font = `700 ${size}px "Barlow Condensed",Arial Narrow,sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(t, 128, 136); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(w, w).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: x, transparent: true, depthWrite: false })); };
  const stick = (x, z) => { const o = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(1.32, .16, 14, 48).rotateX(Math.PI / 2), darkM), cup = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, .2, 40), darkM), st = new THREE.Mesh(new THREE.CylinderGeometry(.42, .5, .8, 24), stickM), cp = new THREE.Mesh(new THREE.LatheGeometry([[0, .06], [.55, .05], [.78, .15], [.95, .2], [1, .1], [.95, -.08], [.4, -.14]].map(p => V(...p)), 44), stickM); st.position.y = .5; cp.position.y = .95; o.add(ring, cup, st, cp); o.position.set(x, top, z); g.add(o); };
  stick(-4.6, -1.35); stick(2.35, 1.35);
  // d-pad
  const dg = new THREE.Group(); dg.position.set(-2.35, top + .03, 1.4); dg.scale.setScalar(1.22); const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.45, .14, 48), darkM), dm = M(0x35302e, .35, .1, { clearcoat: .6 }), cross = new THREE.Group(); dg.add(dish, cross); g.add(dg);
  const armL = new THREE.Mesh(new RoundedBoxGeometry(1.2, .34, .78, 3, .12), dm.clone()), armR = armL.clone(); armR.material = dm.clone(); armL.position.set(-.66, .2, 0); armR.position.set(.66, .2, 0); const vert = new THREE.Mesh(new RoundedBoxGeometry(.78, .34, 2.5, 3, .12), dm); vert.position.y = .195; cross.add(vert, reg('left', armL), reg('right', armR)); for (const a of [armL, armR]) { const h = new THREE.Mesh(new THREE.BoxGeometry(1.5, .5, 2.5), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })); h.position.x = a === armL ? -.15 : .15; h.userData.hit = a.userData.hit; a.add(h); }
  for (const [x, a] of [[-.86, Math.PI / 2], [.86, -Math.PI / 2]]) { const t = new THREE.Mesh(new THREE.CircleGeometry(.2, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).rotateY(a), new THREE.MeshBasicMaterial({ color: 0x35b6ff })); t.position.set(x, .385, 0); cross.add(t); }
  // face buttons
  [['Y', 4.6, -2.6, '#ffd35a'], ['X', 3.45, -1.45, '#5bb8ff'], ['B', 5.75, -1.45, '#ff6a5c'], ['A', 4.6, -.3, '#8fdc74']].forEach(([t, x, z, c]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(.56, 32, 16, 0, 6.3, 0, 1.45).scale(1, .55, 1), darkM); b.position.set(x, top, z); const l = tag(t, .95, c, 190); l.position.set(x, top + .325, z); g.add(b, l); });
  for (const x of [-1.15, 1.15]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.27, .27, .14, 24), darkM); b.position.set(x, top + .05, -1.1); g.add(b); }
  const homeM = new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0xfff0d8, emissiveIntensity: 1.6 }), home = new THREE.Mesh(new THREE.TorusGeometry(.42, .075, 12, 40).rotateX(Math.PI / 2), homeM); home.position.set(0, top + .05, -2.65); const hb = new THREE.Mesh(new THREE.CylinderGeometry(.5, .52, .12, 32), darkM); hb.position.set(0, top, -2.65); g.add(home, hb);
  // bumpers and triggers
  const bump = (x, id) => { const m = M(0x2a2524, .3, .1, { clearcoat: 1, emissive: 0xffb04a, emissiveIntensity: 0 }), o = new THREE.Group(), b = new THREE.Mesh(new RoundedBoxGeometry(4.3, .95, 1.7, 5, .4), m); b.rotation.y = x > 0 ? -.13 : .13; const l = tag(id === 'rb' ? 'RB' : 'LB', 1.7, '#f4e8d6', 140); l.position.y = .5; o.add(b, l); o.position.set(x, .42, -4.95); g.add(o); if (id === 'rb') reg('rb', o); return { o, m }; };
  const rb = bump(4.35, 'rb'); bump(-4.35, 'lb');
  const trig = (x, id, col, name) => {
    const o = new THREE.Group(), m = M(0x2f2927, .32, .1, { clearcoat: 1 }), sh = new THREE.Shape(); sh.moveTo(-1.35, 0); sh.bezierCurveTo(-1.5, 1.5, -1.2, 2.9, 0, 3); sh.bezierCurveTo(1.2, 2.9, 1.5, 1.5, 1.35, 0); sh.closePath();
    const b = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .7, bevelEnabled: true, bevelThickness: .2, bevelSize: .2, bevelOffset: -.2, bevelSegments: 5 }).rotateX(-Math.PI / 2), m); o.add(b);
    const fm = new THREE.MeshStandardMaterial({ color: 0x120e0d, emissive: col, emissiveIntensity: 0, roughness: .4 }), f = new THREE.Mesh(new RoundedBoxGeometry(1.9, .1, 1, 2, .04).translate(0, 0, -.5), fm); f.position.set(0, .93, -.1); f.scale.z = .02; o.add(f); const l = tag(name, 2.1, '#f4e8d6', name.length > 3 ? 82 : 104); l.position.set(0, 1, -1.35); o.add(l); o.position.set(x, -.35, -5.85); g.add(o); reg(id, o); return { o, f, fm };
  };
  const rt = trig(4.55, 'rt', 0xff9a2e, 'GAS'), lt = trig(-4.55, 'lt', 0xff3d4a, 'BRAKE');
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), list = Object.values(hit); let hov = '', t = 0, sw = 0;
  return { scene, cam,
    pick(x, y) { ray.setFromCamera(v2.set(x, y), cam); const h = ray.intersectObjects(list, true)[0]; return h ? h.object.userData.hit : ''; }, hover(id) { hov = id; },
    update(dt, p, st) {
      t += dt; const k = Math.min(1, dt * 22), to = (o, a, v) => { o[a] += (v - o[a]) * k; };
      to(rt.o.rotation, 'x', -p.rt * .32); to(lt.o.rotation, 'x', -p.lt * .32); for (const [q, v, id] of [[rt, p.rt, 'rt'], [lt, p.lt, 'lt']]) { q.f.scale.z = Math.max(.02, v * 2.25); q.fm.emissiveIntensity = v > .01 ? 1.1 + v * 1.6 : hov === id ? .25 : 0; }
      to(rb.o.position, 'y', p.rb ? .2 : .42); const call = st.auto ? 0 : .28 + .28 * Math.sin(t * 4.4); rb.m.emissiveIntensity = p.rb ? 1.3 : hov === 'rb' ? .6 : call;
      to(cross.rotation, 'z', p.d < 0 ? .13 : p.d > 0 ? -.13 : 0); armL.material.emissive.set(0x35b6ff); armR.material.emissive.set(0x35b6ff); armL.material.emissiveIntensity = p.d < 0 ? 1.1 : hov === 'left' ? .3 : 0; armR.material.emissiveIntensity = p.d > 0 ? 1.1 : hov === 'right' ? .3 : 0;
      sw += (p.d * .09 - sw) * Math.min(1, dt * 8); g.rotation.z = -sw; g.rotation.x = Math.sin(t * .8) * .012 - (p.rt + p.lt) * .02; g.position.y = Math.sin(t * 1.1) * .06; homeM.emissiveIntensity = st.auto ? 3 : 1.3;
    } };
}
