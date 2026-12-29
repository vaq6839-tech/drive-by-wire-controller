import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
export const SUN = new THREE.Vector3(-.82, .15, -.52).normalize();
const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4211);
const NOISE = `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+17.;a*=.5;}return s;}`;
export const FOG = new THREE.Color(0xe69a60);

function sky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: SUN } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}',
    fragmentShader: NOISE + `varying vec3 d;uniform vec3 s;void main(){vec3 n=normalize(d);float y=max(n.y,0.);
      vec3 lo=vec3(1.02,.40,.11),mi=vec3(.84,.42,.27),hi=vec3(.25,.27,.45),to=vec3(.075,.13,.25);
      vec3 c=mix(lo,mi,smoothstep(0.,.11,y));c=mix(c,hi,smoothstep(.07,.42,y));c=mix(c,to,smoothstep(.35,.95,y));
      float a=max(dot(n,s),0.);c+=vec3(1.,.52,.18)*(pow(a,5.)*.42+pow(a,40.)*.7);
      vec2 q=n.xz/(n.y+.16);float cl=smoothstep(.52,.86,fbm(q*vec2(1.1,2.6)+3.))*smoothstep(.015,.14,y)*(1.-smoothstep(.5,.85,y));
      c=mix(c,mix(vec3(.55,.33,.34),vec3(1.05,.62,.36),pow(a,2.)*.8+.2),cl*.62);
      c+=vec3(9.,5.6,2.6)*smoothstep(.99945,.9997,a);
      gl_FragColor=vec4(c,1.);}` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}

// closed course: straights of 2L joined by curves of radius R
const L = 95, R = 62, W = 13;
export function onCourse(u) {
  const S = 4 * L + 2 * Math.PI * R; let s = ((u % 1) + 1) % 1 * S;
  if (s < 2 * L) return [-L + s, R, 0]; s -= 2 * L;
  if (s < Math.PI * R) { const a = s / R; return [L + Math.sin(a) * R, Math.cos(a) * R, a]; } s -= Math.PI * R;
  if (s < 2 * L) return [L - s, -R, Math.PI]; s -= 2 * L;
  const a = s / R; return [-L - Math.sin(a) * R, -Math.cos(a) * R, Math.PI + a];
}
export const START = { x: 47, z: -R, h: Math.PI };
function ribbon(o0, o1, y, mat, u0 = 0, u1 = 1, n = 420) {
  const p = [], uv = [], ix = [];
  for (let i = 0; i <= n; i++) {
    const [x, z, a] = onCourse(u0 + (u1 - u0) * i / n), nx = Math.sin(a), nz = Math.cos(a);
    for (const o of [o0, o1]) { p.push(x + nx * o, y, z + nz * o); uv.push(o, i); }
    if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}
function ground(kind) {
  const road = kind === 'road';
  const m = new THREE.MeshStandardMaterial({ color: road ? 0x5a4f4b : 0x9a7a45, roughness: road ? .82 : 1, metalness: 0 });
  m.customProgramCacheKey = () => kind;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;\n' + NOISE).replace('#include <color_fragment>', road
      ? `#include <color_fragment>\nfloat g=fbm(wp.xz*.35),k=fbm(wp.xz*9.);diffuseColor.rgb*=.78+.34*g+.22*(k-.5);`
      : `#include <color_fragment>\nfloat g=fbm(wp.xz*.045),k=fbm(wp.xz*1.7);diffuseColor.rgb=mix(vec3(.30,.205,.085),vec3(.47,.35,.15),g)*(.7+.6*k);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.21,.08),smoothstep(.5,.75,fbm(wp.xz*.02+9.))*.6);`);
  };
  return m;
}
export function buildWorld(scene) {
  const g = new THREE.Group(); scene.add(g);
  const dome = sky(); g.add(dome);
  scene.fog = new THREE.Fog(FOG, 120, 780);
  const earth = new THREE.Mesh(new THREE.PlaneGeometry(1700, 1700).rotateX(-Math.PI / 2), ground('grass')); earth.position.y = -.03; earth.receiveShadow = true; g.add(earth);
  g.add(ribbon(-W / 2 - 5, W / 2 + 5, -.012, Object.assign(ground('road'), { color: new THREE.Color(0x77645a) })));
  g.add(ribbon(-W / 2, W / 2, 0, ground('road')));
  const white = new THREE.MeshStandardMaterial({ color: 0xf1e6d8, roughness: .7 });
  g.add(ribbon(-W / 2 + .3, -W / 2 + .5, .006, white), ribbon(W / 2 - .5, W / 2 - .3, .006, white));
  const N = 120; for (let i = 0; i < N; i += 2) g.add(ribbon(-.08, .08, .006, white, i / N, (i + .8) / N, 5));
  const kerb = new THREE.MeshStandardMaterial({ roughness: .7 });
  kerb.customProgramCacheKey = () => 'kerb'; kerb.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float kv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nkv=uv.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float kv;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(vec3(.62,.07,.045),vec3(.86,.8,.72),step(.5,fract(kv*.25)));'); };
  const S = 4 * L + 2 * Math.PI * R, a0 = 2 * L / S, a1 = a0 + Math.PI * R / S, b0 = a1 + a0;
  for (const [u0, u1] of [[a0 - .01, a1 + .01], [b0 - .01, 1.01]]) for (const o of [[-W / 2 - .75, -W / 2], [W / 2, W / 2 + .75]]) g.add(ribbon(o[0], o[1], .014, kerb, u0, u1, 160));
  // start line and gantry
  const c = document.createElement('canvas'); c.width = 256; c.height = 32; let q = c.getContext('2d');
  for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { q.fillStyle = (i + j) % 2 ? '#1b1615' : '#f4eadb'; q.fillRect(i * 8, j * 8, 8, 8); }
  const line = new THREE.Mesh(new THREE.PlaneGeometry(W - 1, 1.6).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), roughness: .7 })); line.position.set(20, .01, -R); line.receiveShadow = true; g.add(line);
  const steel = new THREE.MeshStandardMaterial({ color: 0x2b2523, roughness: .45, metalness: .6 });
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  box(.4, 6.6, .4, 20, 3.3, -R - 8.4, steel); box(.4, 6.6, .4, 20, 3.3, -R + 8.4, steel);
  const bc = document.createElement('canvas'); bc.width = 2048; bc.height = 176; q = bc.getContext('2d'); q.fillStyle = '#c8431f'; q.fillRect(0, 0, 2048, 176); q.fillStyle = '#fff1dc'; q.font = '700 112px "Barlow Condensed",Arial Narrow,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('CLOSED COURSE   ·   DRIVE-BY-WIRE TEST', 1024, 94, 1840);
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8; const bm = new THREE.MeshStandardMaterial({ map: bt, roughness: .6 });
  const ban = box(.5, 1.5, 17.2, 20, 6.2, -R, steel); ban.material = [bm, bm, steel, steel, steel, steel];
  // cones
  const cone = new THREE.LatheGeometry([[0, .7], [.035, .7], [.05, .66], [.15, .04], [.2, .04], [.2, 0]].map(p => new THREE.Vector2(...p)), 14), co = [];
  for (let i = 0; i < 46; i++) { const [x, z, a] = onCourse(i / 46), o = (i % 2 ? 1 : -1) * (W / 2 + 1.7); co.push([x + Math.sin(a) * o, z + Math.cos(a) * o]); }
  const ci = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: 0xf0581c, roughness: .6 }), co.length), M = new THREE.Matrix4(); co.forEach((p, i) => ci.setMatrixAt(i, M.makeTranslation(p[0], 0, p[1]))); ci.castShadow = true; g.add(ci);
  // light poles
  for (let i = 0; i < 12; i++) { const [x, z, a] = onCourse(i / 12 + .03), o = W / 2 + 8; box(.16, 9, .16, x + Math.sin(a) * o, 4.5, z + Math.cos(a) * o, steel); const h = box(.5, .12, 2, x + Math.sin(a) * (o - .9), 9, z + Math.cos(a) * (o - .9), steel); h.rotation.y = a; }
  // trees: soft clustered crowns
  const spots = []; while (spots.length < 230) { const a = rnd() * 6.283, r = 150 + rnd() * rnd() * 420, x = Math.cos(a) * r * 1.25, z = Math.sin(a) * r; spots.push([x, z, .7 + rnd() * .8]); }
  for (let i = 0; i < 16; i++) spots.push([(rnd() - .5) * 170, (rnd() - .5) * 66, .5 + rnd() * .35]);
  const ico = new THREE.IcosahedronGeometry(1, 2); ico.deleteAttribute('uv'); ico.deleteAttribute('normal'); const crown = mergeVertices(ico); { const p = crown.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), k = 1 + .16 * Math.sin(v.x * 7 + 1) * Math.sin(v.y * 6) * Math.sin(v.z * 8 + 2); p.setXYZ(i, v.x * k, v.y * k, v.z * k); } crown.computeVertexNormals(); }
  const cr = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), spots.length * 4), tk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.13, .22, 1, 7).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 1 }), spots.length);
  const Q = new THREE.Quaternion(), V = new THREE.Vector3(), Z = new THREE.Vector3(), col = new THREE.Color(); let k = 0;
  spots.forEach(([x, z, s], i) => { tk.setMatrixAt(i, M.compose(V.set(x, 0, z), Q.identity(), Z.set(s, 3.2 * s, s)));
    for (let j = 0; j < 4; j++) { const r = (1.5 + rnd() * 1.1) * s; cr.setMatrixAt(k, M.compose(V.set(x + (rnd() - .5) * 2.8 * s, (3.4 + j * .75) * s, z + (rnd() - .5) * 2.8 * s), Q.setFromAxisAngle(Z.set(0, 1, 0), rnd() * 6), Z.set(r, r * .86, r))); cr.setColorAt(k++, col.setHSL(.13 + rnd() * .07, .38, .14 + rnd() * .09)); } });
  cr.castShadow = tk.castShadow = true; g.add(cr, tk);
  // hills, paler with distance
  [[430, 34, 0x7d5638], [560, 62, 0xa06c49], [700, 104, 0xc68a62]].forEach(([r, h, c], j) => {
    const p = [], ix = [], n = 220; for (let i = 0; i <= n; i++) { const a = i / n * 6.28318, y = h * (.35 + .28 * Math.sin(a * 5 + j * 2) + .2 * Math.sin(a * 11 + j) + .11 * Math.sin(a * 23 + j * 5) + .05 * Math.sin(a * 51)); p.push(Math.cos(a) * r, -4, Math.sin(a) * r, Math.cos(a) * (r + 30), Math.max(y, 4), Math.sin(a) * (r + 30)); if (i < n) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setIndex(ix); g.add(new THREE.Mesh(G, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, fog: false })));
  });
  // lights
  const sun = new THREE.DirectionalLight(0xffb066, 4.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xa9b8d8, 0x9a6638, 1.15));
  return { dome, sun, aim(p, r) { const cam = sun.shadow.camera; sun.target.position.copy(p); sun.position.copy(p).addScaledVector(SUN, 60); if (cam.right !== r) { cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 1; cam.far = 130; cam.updateProjectionMatrix(); sun.shadow.normalBias = r * .003; } } };
}
export function skyEnv(renderer) {
  const s = new THREE.Scene(); s.add(sky()); const f = new THREE.Mesh(new THREE.CircleGeometry(880, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5b4028 })); f.position.y = -20; s.add(f);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .012, .1, 1000).texture; p.dispose(); return t;
}
