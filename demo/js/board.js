import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tick } from './sound.js';
const X = x => x - 50, Z = y => y - 40;
export const COL = { gas: 0xff9220, brake: 0xff4038, steer: 0x35aeff, power: 0xffd9a0, bus: 0xbfe9ff };
const sys = ['gas', 'gas', 'brake', 'brake', 'steer', 'steer'];

export const ABOUT = {
  U4: 'The brain. Listens to the controller over Bluetooth and decides all six voltages, 100 times a second.',
  U6: 'Makes the four gas and brake voltages. Each step is 1 millivolt.', U7: 'Makes the two steering voltages.',
  K1: 'Gas relay. At rest it joins the real pedal to the car. Energised, it swaps in the board’s signal. Both gas wires switch together.',
  K2: 'Brake relay. Same idea for the two brake wires.', K3: 'Steering relay. Same idea for the two steering wires.',
  U5: 'The watchdog. If the ESP32 stops pulsing it for about 100 ms, it cuts power to all three relays.',
  U1: 'Turns the car’s 12 V into 5 V.', L1: 'Energy store for the 5 V converter.', U2: 'Turns 5 V into 3.3 V for the ESP32.',
  J1: '12 V in, and the loop out to the emergency-stop button.', J3: 'Wires from the real pedals and steering sensor.', J4: 'Wires to the car’s computer.', J2: 'USB-C, for programming only. It cannot power the relays.', J5: 'Debug pins.',
  D1: 'Clamps voltage spikes from the car.', Q1: 'Blocks the current if the battery is connected backwards.', F1: 'Resettable main fuse.', F2: 'Protects the emergency-stop loop.', F3: 'Protects the sensor ground.', C1: 'Smooths the 12 V input.',
  Q2: 'Switches power to every relay coil. The watchdog controls it.', Q3: 'Lets the watchdog drive Q2.', SW1: 'Reset button.', SW2: 'Boot button, for flashing.', U3: 'Static protection for USB.', D6: 'Clamps the emergency-stop wire.', LED1: 'Power light.', LED2: 'Status light.', LED3: 'Lights when relay power is armed.'
};
const kind = r => /^Q[4-7]$/.test(r) ? 'Shifts a DAC data line from 3.3 V to 5 V.' : /^Q(8|9|10)$/.test(r) ? 'Switches one relay coil.' : /^D1[3-5]$/.test(r) ? 'Absorbs the relay coil’s kick when it turns off.' : /^D([7-9]|1[0-2])$/.test(r) ? 'Keeps one output between 0 and 5 V.' : /^R(2[5-9]|30)$/.test(r) ? 'Limits current if an output wire is shorted.' : /^LED/.test(r) ? 'Lights when its relay is on.' : r[0] === 'C' ? 'Keeps the supply steady for the chips beside it.' : r[0] === 'R' ? 'Sets a voltage, a current or a safe default.' : r[0] === 'D' ? 'Lets current flow one way only.' : 'Support part.';
export const about = r => ABOUT[r] || kind(r);

function canvasTex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const MARK = { U1: ['LMR', '33620'], U2: ['LDL1117', '33'], U5: ['LVC123'], U6: ['4728'], U7: ['4728'] };

export async function buildBoard(load, renderer) {
  const an = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = async (n, srgb) => { const i = await load.image(n), t = new THREE.Texture(i); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = an; t.needsUpdate = true; return t; };
  const [data, glb, top, orm, bump, bot, botorm] = await Promise.all([load.json('board.json'), load.buffer('parts.json'), tex('top.jpg', 1), tex('top-orm.jpg'), tex('top-n.jpg'), tex('bot.jpg', 1), tex('bot-orm.jpg')]);
  const lib = {}, gltf = await new GLTFLoader().parseAsync(glb, '');
  const M = o => new THREE.MeshPhysicalMaterial(o);
  const grain = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d'), d = q.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = 118 + Math.random() * 60; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } q.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  // moulded plastic and brushed metal get a fine surface grain, projected in object space so parts need no UVs
  const G = (m, amp, sc, line) => { m.customProgramCacheKey = () => 'g' + amp + sc + line; m.onBeforeCompile = s => { s.uniforms.gT = { value: grain }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 oP;').replace('#include <begin_vertex>', '#include <begin_vertex>\noP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 oP;uniform sampler2D gT;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{vec2 q=oP.xz*${sc.toFixed(3)}*vec2(1.,${line ? '.02' : '1.'})+oP.y*.13;float fa=1.-smoothstep(.25,1.2,length(fwidth(q))*40.);vec2 g=vec2(texture2D(gT,q).x,texture2D(gT,q+.37).x)-.58;normal=normalize(normal+vec3(g*${amp.toFixed(3)}*fa,0.));}`); }; return m; };
  const mats = {
    PIN1: M({ color: 0xc9c6c2, metalness: 1, roughness: .46 }), PIN2: M({ color: 0xd9a95c, metalness: 1, roughness: .42 }), BODY: G(M({ color: 0x141317, roughness: .62 }), .2, .55), LABEL: M({ color: 0xb9b4ac, roughness: .6 }),
    WHITE: G(M({ color: 0xe8e4dc, roughness: .55 }), .08, .4), GREEN: G(M({ color: 0x125238, roughness: .56 }), .10, .3), CER: G(M({ color: 0x9a7350, roughness: .55 }), .12, 1.1), CER2: M({ color: 0x3a373b, roughness: .55 }), RES: M({ color: 0x0f0e12, roughness: .5 }), CAN: G(M({ color: 0xbdbabb, metalness: 1, roughness: .5 }), .12, .5, true), PCB: M({ color: 0x0d0d10, roughness: .6 }), EPOX: G(M({ color: 0x262328, roughness: .6, metalness: .2 }), .35, .7),
    SOLD: M({ color: 0xb8b8bb, metalness: 1, roughness: .44 })
  };
  const pick = (n, r) => n.startsWith('PIN-02') ? mats.PIN2 : n.startsWith('PIN') ? mats.PIN1 : n.startsWith('PLASTIC-WHITE') ? mats.WHITE : n.startsWith('PLASTIC-GREEN') ? mats.GREEN : n.startsWith('CAP-CERAMIC-05') ? mats.CER2 : n.startsWith('CAP') ? mats.CER : n.startsWith('RES') ? mats.RES : n.startsWith('MET') ? mats.CAN : n.startsWith('BOARD') ? mats.PCB : n.startsWith('IC-LABEL') ? mats.LABEL : mats.BODY;
  gltf.scene.children.forEach(n => { const l = []; n.traverse(m => { if (m.isMesh) l.push([toCreasedNormals(m.geometry, .6), m.material.name]); }); lib[n.name] = l; });
  const find = n => lib[n] || lib[THREE.PropertyBinding.sanitizeNodeName(n)];
  const g = new THREE.Group(), parts = [], boardG = new THREE.Group(); g.add(boardG);
  // bare board
  const s = new THREE.Shape(), r = 2; s.moveTo(-50 + r, -40); s.lineTo(50 - r, -40); s.absarc(50 - r, -40 + r, r, -Math.PI / 2, 0); s.lineTo(50, 40 - r); s.absarc(50 - r, 40 - r, r, 0, Math.PI / 2); s.lineTo(-50 + r, 40); s.absarc(-50 + r, 40 - r, r, Math.PI / 2, Math.PI); s.lineTo(-50, -40 + r); s.absarc(-50 + r, -40 + r, r, Math.PI, Math.PI * 1.5);
  for (const [x, y] of [[4, 4], [96, 4], [4, 62], [96, 62]]) { const h = new THREE.Path(); h.absarc(X(x), -Z(y), 1.6, 0, 6.2832, true); s.holes.push(h); }
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2).translate(0, -1.62, 0), M({ color: 0x4c6a3e, roughness: .6 })); slab.castShadow = slab.receiveShadow = true;
  const face = (up) => { const q = new THREE.ShapeGeometry(s, 20), p = q.attributes.position, u = q.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, up ? (p.getX(i) + 50) / 100 : 1 - (p.getX(i) + 50) / 100, (p.getY(i) + 40) / 80); return up ? q.rotateX(-Math.PI / 2) : q.rotateX(-Math.PI / 2).translate(0, -1.64, 0); };
  const ft = new THREE.Mesh(face(1), M({ map: top, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, normalMap: bump, normalScale: new THREE.Vector2(.7, .7), envMapIntensity: .8 })); ft.receiveShadow = true;
  // deep matte solder mask, crisp white lettering, soft metal: no mirrors anywhere
  ft.material.onBeforeCompile = z => { z.fragmentShader = z.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat wh=smoothstep(.16,.42,min(diffuseColor.r,diffuseColor.b));').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=max(roughnessFactor,.52);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n{float mk=(1.-wh)*(1.-metalnessFactor);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.42,.66,.62),mk);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.85,.83),wh*(1.-metalnessFactor)*.75);}'); };
  const fb = new THREE.Mesh(face(0), M({ map: bot, roughnessMap: botorm, metalnessMap: botorm, roughness: 1, metalness: 1, side: THREE.BackSide })); boardG.add(slab, ft, fb);
  // parts with no KiCad model: built by hand to their datasheet sizes
  const rb = (w, h, d, q, m, x = 0, y = h / 2, z = 0) => { const a = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, q), m); a.position.set(x, y, z); return a; };
  const hand = {
    L1: () => [rb(7.3, 2.8, 6.6, .5, mats.EPOX, 0, 1.6), rb(7.9, .3, 3, .1, mats.PIN1, 0, .16)],
    F1: () => [rb(4.5, .9, 3.2, .1, mats.GREEN, 0, .6), rb(.9, 1.05, 3.25, .08, mats.PIN1, -2, .55), rb(.9, 1.05, 3.25, .08, mats.PIN1, 2, .55)],
    J2: () => { const sh = new THREE.Shape(), w = 4.47, h = 1.6, q = 1.3; sh.absarc(w - q, h - q + 0, q, 0, Math.PI / 2); sh.absarc(-w + q, h - q, q, Math.PI / 2, Math.PI); sh.absarc(-w + q, -h + q, q, Math.PI, Math.PI * 1.5); sh.absarc(w - q, -h + q, q, Math.PI * 1.5, Math.PI * 2); const ho = new THREE.Path(), k = .3; ho.absarc(w - q, h - q, q - k, 0, Math.PI / 2); ho.absarc(-w + q, h - q, q - k, Math.PI / 2, Math.PI); ho.absarc(-w + q, -h + q, q - k, Math.PI, Math.PI * 1.5); ho.absarc(w - q, -h + q, q - k, Math.PI * 1.5, Math.PI * 2); sh.holes.push(ho); const e = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 7.3, bevelEnabled: false, curveSegments: 10 }), mats.CAN); e.position.set(0, 1.65, -3.6); return [e, rb(8, 2.4, .5, .1, mats.CAN, 0, 1.6, -3.3), rb(6.6, .7, 5.4, .1, mats.RES, 0, 1.65, .3), rb(8.4, .25, .3, .05, mats.PIN2, 0, .14, -4)]; },
    SW: () => { const c = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.2, .9, 24), mats.RES); c.position.y = 1.85; return [rb(5.1, 1.4, 5.1, .2, mats.CAN), c, rb(7, .25, .7, .05, mats.PIN1, 0, .13, -1.88), rb(7, .25, .7, .05, mats.PIN1, 0, .13, 1.88)]; }
  };
  const led = {}, lamps = [], sol = new THREE.Group(); g.add(sol);
  { // solder fillets, one per real pad
    const dome = new THREE.SphereGeometry(1, 20, 10, 0, 6.2832, 0, Math.PI / 2), im = new THREE.InstancedMesh(dome, mats.SOLD, data.solder.length), m = new THREE.Matrix4(); data.solder.forEach(([ref, x, y, w, h, th], i) => { const t = th ? .42 : Math.min(.34, Math.min(w, h) * .33); m.makeScale(w * .485, t, h * .485).setPosition(X(x), .0, Z(y)); im.setMatrixAt(i, m); }); im.receiveShadow = true; im.frustumCulled = false; sol.add(im);
  }
  data.parts.forEach((p, i) => {
    const o = new THREE.Group(), geo = p.m && find(p.m);
    const h = hand[p.r] || (p.r.startsWith('SW') && hand.SW);
    if (h) h().forEach(m => o.add(m)); else if (geo) geo.forEach(([q, n]) => o.add(new THREE.Mesh(q, p.r.startsWith('LED') && n.startsWith('PLASTIC-GREEN') ? mats.WHITE : pick(n, p.r)))); else return;
    if (p.r.startsWith('LED')) { const m = led[p.r] = new THREE.MeshStandardMaterial({ color: 0xb98a84, emissive: 0xff2412, emissiveIntensity: 0, roughness: .5 }); o.traverse(q => { if (q.material === mats.WHITE) q.material = m; }); } // the clear lens itself lights up
    if (MARK[p.r]) { const w = p.r === 'U1' ? 3.4 : p.r === 'U2' ? 3 : 2.5, t = canvasTex(256, 128, (c) => { c.fillStyle = '#c9c2b6'; c.font = '600 46px Inter,Arial,sans-serif'; c.textAlign = 'center'; MARK[p.r].forEach((s, k, a) => c.fillText(s, 128, 64 + (k - (a.length - 1) / 2) * 50 + 16)); }), q = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .7, depthWrite: false })); const bx = new THREE.Box3().setFromObject(o); q.position.y = bx.max.y + .02; if (p.r !== 'U1') q.rotation.y = 0; if (p.r === 'U2') q.rotation.y = Math.PI / 2; o.add(q); }
    if (p.r === 'U4') { const t = canvasTex(1024, 1024, (c) => { c.fillStyle = '#3a3634'; c.textAlign = 'left'; c.font = '600 78px Inter,Arial,sans-serif'; c.fillText('ESP32-S3-WROOM-1', 110, 300); c.font = '500 54px Inter,Arial,sans-serif'; c.fillText('N8   2.4 GHz', 110, 390); c.fillText('REV 1  DRIVE-BY-WIRE', 110, 470); c.strokeStyle = '#3a3634'; c.lineWidth = 9; c.strokeRect(700, 640, 200, 200); for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) if ((a * 7 + b * 5 + a * b) % 3) c.fillRect(716 + a * 24, 656 + b * 24, 23, 23); }), q = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 15.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .6, depthWrite: false })); const bx = new THREE.Box3().setFromObject(o); q.position.set(0, bx.max.y + .02, 3); o.add(q); }
    if (/^K\d/.test(p.r)) { const t = canvasTex(256, 384, (c) => { c.fillStyle = '#8b8172'; c.textAlign = 'center'; c.font = '600 50px Inter,Arial,sans-serif'; c.fillText({ K1: 'GAS', K2: 'BRAKE', K3: 'STEER' }[p.r], 128, 200); c.font = '500 36px Inter,Arial,sans-serif'; c.fillText('5 V relay', 128, 256); }), q = new THREE.Mesh(new THREE.PlaneGeometry(6, 9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .7, depthWrite: false })); const bx = new THREE.Box3().setFromObject(o); q.position.y = bx.max.y + .02; o.add(q); }
    o.position.set(X(p.x), 0, Z(p.y)); o.rotation.y = p.a * Math.PI / 180;
    o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.userData.part = p.r; } });
    const area = (p.b[2] - p.b[0]) * (p.b[3] - p.b[1]);
    const big = Math.min(1, Math.sqrt(area) / 22), jit = ((i * 7919) % 100) / 100;
    parts.push({ ...p, o, home: o.position.clone(), rot: o.rotation.y, lift: 14 + big * 42, big, jit, order: 0, t: 0, was: 0, bounce: 0, glow: 0 }); g.add(o);
  });
  parts.forEach(p => { p.order = Math.max(0, Math.min(1, (p.x * .8 + p.y * .6) / 128)); });
  const byRef = Object.fromEntries(parts.map(p => [p.r, p]));

  // LED light: a halo that faces the viewer and a red pool of light on the board. Kept out of the parts so clicks ignore them.
  const spot = canvasTex(128, 128, (c) => { const q = c.createRadialGradient(64, 64, 0, 64, 64, 64); [[0, 1], [.12, .72], [.28, .34], [.5, .12], [.75, .03], [1, 0]].forEach(([a, b]) => q.addColorStop(a, `rgba(255,255,255,${b})`)); c.fillStyle = q; c.fillRect(0, 0, 128, 128); }), add = { map: spot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  for (const r in led) { const h = new THREE.Sprite(new THREE.SpriteMaterial({ ...add, color: 0xff3a22 })), f = new THREE.Mesh(new THREE.PlaneGeometry(18, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...add, color: 0xff2614 })); h.scale.setScalar(9.5); h.renderOrder = 6; f.renderOrder = 4; h.visible = f.visible = false; g.add(h, f); lamps.push({ r, p: byRef[r], h, f, a: 0 }); }

  // glowing copper: the real tracks of each net, with distance along the net from its source
  const flows = {};
  const mk = (id, src, color, w = 1) => {
    const T = data.tracks[id]; if (!T) return; const k = (x, y) => Math.round(x * 5) + ',' + Math.round(y * 5), adj = {}, P = {};
    T.forEach(([a, b, c, d]) => { const m = k(a, b), n = k(c, d), l = Math.hypot(c - a, d - b); P[m] = [a, b]; P[n] = [c, d]; (adj[m] ??= []).push([n, l]); (adj[n] ??= []).push([m, l]); });
    const pad = (data.pads[id] || []).find(p => src(p[0], p[1])) || data.pads[id]?.[0]; const sp = pad ? [pad[2], pad[3]] : [T[0][0], T[0][1]];
    const D = {}; Object.keys(P).forEach(n => { const d = Math.hypot(P[n][0] - sp[0], P[n][1] - sp[1]); if (d < 1.6) D[n] = d; }); const q = Object.keys(D); while (q.length) { q.sort((a, b) => D[a] - D[b]); const n = q.shift(); for (const [m, l] of adj[n]) if (D[m] === undefined || D[n] + l < D[m] - 1e-6) { D[m] = D[n] + l; q.push(m); } }
    const pos = [], len = [], side = [], ix = [];
    T.forEach(([a, b, c, d, wd, lay]) => { const dx = c - a, dy = d - b, l = Math.hypot(dx, dy); if (l < .01) return; const h = Math.max(wd, .26) * .84 * w, nx = -dy / l * h, ny = dx / l * h, d0 = D[k(a, b)] ?? Math.hypot(a - sp[0], b - sp[1]), d1 = D[k(c, d)] ?? Math.hypot(c - sp[0], d - sp[1]), i = pos.length / 3, y = lay ? .05 : .075; for (const [x, z, s, q] of [[a + nx, b + ny, 1, d0], [a - nx, b - ny, -1, d0], [c + nx, d + ny, 1, d1], [c - nx, d - ny, -1, d1]]) { pos.push(X(x), y, Z(z)); len.push(q); side.push(s * (lay ? .5 : 1), lay); } ix.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); });
    const q2 = new THREE.BufferGeometry(); q2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q2.setAttribute('len', new THREE.Float32BufferAttribute(len, 1)); q2.setAttribute('sd', new THREE.Float32BufferAttribute(side, 2)); q2.setIndex(ix);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, a: { value: 0 }, t: { value: 0 } },
      vertexShader: 'attribute float len;attribute vec2 sd;varying float l;varying vec2 s;void main(){l=len;s=sd;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform vec3 c;uniform float a,t;varying float l;varying vec2 s;void main(){float e=1.-smoothstep(.55,1.,abs(s.x)*(1.+s.y));float p=fract(l*.05-t);float k=.62+1.25*exp(-25.*(p-.5)*(p-.5));float back=mix(1.,.38,s.y);gl_FragColor=vec4(c*k*a*back*e*1.7,1.);}' });
    const me = new THREE.Mesh(q2, m); me.renderOrder = 3; me.visible = false; g.add(me); flows[id] = { m, me, a: 0, want: 0, sp: 1 };
  };
  ['ACC_A', 'ACC_B', 'BRK_A', 'BRK_B', 'STR_A', 'STR_B'].forEach((n, i) => { const c = COL[sys[i]], K = 'K' + ((i >> 1) + 1); mk('SENS_' + n, r => r === 'J3', c); mk('ECU_' + n, r => r === K, c); mk('DRV_' + n, r => /^R/.test(r), c); mk('DAC_' + n, r => /^U/.test(r), c); });
  mk('COIL_V', r => r === 'Q2', COL.power); mk('ESTOP_A', r => r === 'D5', COL.power); mk('ESTOP_B', r => r === 'J1', COL.power); mk('ESTOP_P', r => r === 'F2', COL.power); mk('WDT_KICK', r => r === 'U4', 0xffffff);
  ['SDA0', 'SCL0', 'SDA1', 'SCL1'].forEach(n => { mk(n, r => r === 'U4', COL.bus); mk(n + '_5V', r => /^Q/.test(r), COL.bus); });
  ['ACC', 'BRK', 'STR'].forEach(n => mk('RLY_' + n, r => r === 'U4', COL.power)); mk('VIN_F', r => r === 'F1', COL.power); mk('Net-(J1-Pin_1)', r => r === 'J1', COL.power);

  const st = { explode: 1, target: 0, speed: .42, sound: false };
  const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
  const api = {
    g, parts, byRef, flows, led, st, mats,
    // e = 0 assembled, 1 blown apart. Each part has its own slot in the sequence.
    blow(to, speed = .42) { st.target = to; st.speed = speed; },
    kick(i) { const p = byRef['K' + (i + 1)]; if (p) p.bounce = 1; },
    update(dt, sim, power = 1) {
      sol.visible = st.explode < .9 || true; if (st.explode !== st.target) { const d = st.speed * dt; st.explode += Math.max(-d, Math.min(d, st.target - st.explode)); }
      for (const p of parts) {
        const t = Math.max(0, Math.min(1, (st.explode - p.order * .45) / .55)), k = ease(t);
        if (p.t !== t || p.bounce > 0) {
          if (t === 0 && p.t > 0 && st.sound && st.target < .5) { p.bounce = Math.max(p.bounce, .1); if (p.big > .22 || p.jit > .72) tick(1 - p.big); }
          p.t = t; p.bounce = Math.max(0, p.bounce - dt * 5.5); const b = Math.sin(p.bounce * 9) * p.bounce * .55 * (p.big > .2 ? 1 : .4);
          p.o.position.set(p.home.x * (1 + k * .2), k * p.lift + Math.max(0, b), p.home.z * (1 + k * .2)); p.o.rotation.y = p.rot;
        }
      }
      if (!sim) return; const e = sim.ecu, quiet = st.explode > .02 ? 0 : power;
      const lv = i => { const c = [[430, 1980], [790, 3900], [3520, 2090], [1530, 3000]][i]; return c ? Math.min(1, Math.abs(e[i] - c[0]) / Math.abs(c[1] - c[0])) : Math.min(1, Math.abs(e[i] - (i === 4 ? 2500 : 2570)) / 1400); };
      const set = (n, a, s = 1) => { const f = flows[n]; if (f) { f.want = a * quiet; f.sp = s; } };
      ['ACC_A', 'ACC_B', 'BRK_A', 'BRK_B', 'STR_A', 'STR_B'].forEach((n, i) => { const on = sim.relay[i >> 1], v = lv(i), a = .42 + v * .8, s = .4 + v * 1.1; set('SENS_' + n, on ? 0 : a, s); set('ECU_' + n, a, s); set('DAC_' + n, on || sim.gpio[i >> 1] ? a : 0, s); set('DRV_' + n, on || sim.gpio[i >> 1] ? a : 0, s); });
      const live = sim.coil ? .3 : 0; set('COIL_V', live); set('ESTOP_A', sim.estop ? .24 : .06, sim.estop ? 1 : 0); set('ESTOP_B', sim.estop ? .26 : 0); set('ESTOP_P', sim.estop ? .26 : 0); set('VIN_F', .26); set('Net-(J1-Pin_1)', .26);
      set('WDT_KICK', sim.frozen ? 0 : .35, 1.6); ['SDA0', 'SCL0', 'SDA1', 'SCL1'].forEach((n, i) => { const a = sim.frozen || !sim.auto ? 0 : .32; set(n, a, 2 + i * .2); set(n + '_5V', a, 2 + i * .2); }); ['ACC', 'BRK', 'STR'].forEach((n, i) => set('RLY_' + n, sim.gpio[i] ? .5 : 0));
      for (const n in flows) { const f = flows[n]; f.a += (f.want - f.a) * Math.min(1, dt * 14); f.me.visible = f.a > .01; f.m.uniforms.a.value = f.a; f.m.uniforms.t.value = (f.m.uniforms.t.value + dt * f.sp * .9) % 1000; }
      const on = {}, L = (n, v) => { on[n] = +v; };
      L('LED1', 1); if (!sim.frozen) st.led2 = sim.auto || sim.t % 1000 < 500 ? 1 : 0; L('LED2', st.led2 || 0); /* a frozen chip leaves its pin as it was */ L('LED3', sim.coil ? 1 : 0); L('LED4', sim.relay[0]); L('LED5', sim.relay[1]); L('LED6', sim.relay[2]);
      for (const l of lamps) { const v = on[l.r] || 0; l.a += (v - l.a) * Math.min(1, dt * (v > l.a ? 45 : 18)); const a = l.a, q = l.p.o.position; led[l.r].emissiveIntensity = a * 10; l.h.visible = l.f.visible = a > .01; l.h.position.set(q.x, q.y + 1.15, q.z); l.h.material.opacity = a * .95; l.f.position.set(q.x, q.y + .1, q.z); l.f.material.opacity = a * .85 * (1 - l.p.t); }
    },
    lod(far) { if (api._lod === far) return; api._lod = far; parts.forEach(p => p.o.visible = !far || p.big > .22); },
    shadows(on) { if (api._sh === on) return; api._sh = on; parts.forEach(p => p.o.traverse(m => { if (m.isMesh) m.castShadow = on; })); }
  };
  return api;
}
