import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Sim, CH } from './sim.js';
import { buildWorld, skyEnv, START } from './world.js';
import { buildBoard, about } from './board.js';
import { buildCar } from './car.js';
import { buildPad } from './pad.js';
import * as snd from './sound.js';

const $ = i => document.getElementById(i), V3 = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const files = ['board.json', 'parts.json', 'top.jpg', 'top-orm.jpg', 'top-bump.jpg', 'bot.jpg', 'bot-orm.jpg']; let got = 0;
const raw = async n => { let b; if (self.ASSETS) b = Uint8Array.from(atob(self.ASSETS[n]), c => c.charCodeAt(0)).buffer; else { const r = await fetch(n); if (!r.ok) throw new Error(n + ' did not load'); b = await r.arrayBuffer(); } $('bar').style.width = ++got / files.length * 100 + '%'; return b; };
const load = { json: async n => JSON.parse(new TextDecoder().decode(await raw(n))), buffer: async n => Uint8Array.from(atob((await load.json(n)).b64), c => c.charCodeAt(0)).buffer, image: async n => createImageBitmap(new Blob([await raw(n)], { type: 'image/jpeg' }), { imageOrientation: 'flipY' }) };

async function start() {
  const canvas = $('c'), renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
  await Promise.race([document.fonts.load('700 40px "Barlow Condensed"'), new Promise(r => setTimeout(r, 1500))]).catch(() => { });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .05, 1800), env = skyEnv(renderer); scene.environment = env; scene.environmentIntensity = .8;
  const world = buildWorld(scene), board = await buildBoard(load, renderer), car = buildCar(), pad = buildPad(env); scene.add(car.g, board.g);
  const fill = new THREE.DirectionalLight(0xfff0dc, 0); scene.add(fill, fill.target);

  // ---------- simulation and messages
  let view = 'board', see = false, slow = 1, thaw = 0, dropped = false, shake = 0;
  const log = (m, k = '') => { $('log').textContent = m; $('log').className = k; };
  const sim = new Sim((e, a, b) => { if (e === 'log') log(a, b); else if (e === 'relay') { board.kick(a); if (a === 0) { snd.relay(b); shake = 1; } else setTimeout(() => snd.relay(b), a * 16); } else if (e === 'refused') snd.nope(); });
  const home = () => { Object.assign(sim.car, { x: START.x, z: START.z, h: START.h, v: 0, st: 0, a: 0, thr: 0, brk: 0 }); snap = true; };
  let snap = true; home(); log('Ready. Press RB to hand the car to the controller.');

  // ---------- input: on-screen pad, with the keyboard as backup
  const inp = { rt: 0, lt: 0, l: 0, r: 0, rb: 0 }, held = new Map(), latch = {}, keys = {}, out = { rt: 0, lt: 0 };
  const KEY = { w: 'rt', arrowup: 'rt', s: 'lt', arrowdown: 'lt', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right', ' ': 'rb' };
  const box = $('pad'), at = e => { const r = box.getBoundingClientRect(); return pad.pick((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); };
  let lastTap = { id: '', t: 0 };
  box.addEventListener('pointerdown', e => {
    snd.wake(); const id = at(e); if (!id) return; e.preventDefault(); box.setPointerCapture(e.pointerId); held.set(e.pointerId, { id, y: e.clientY, v: null }); snd.button(); const now = performance.now();
    if (id === 'rt' || id === 'lt') { if (latch[id]) { delete latch[id]; held.delete(e.pointerId); } else if (lastTap.id === id && now - lastTap.t < 380) { latch[id] = 1; held.delete(e.pointerId); log((id === 'rt' ? 'Gas' : 'Brake') + ' held. Click the trigger again to let go.'); } }
    lastTap = { id, t: now };
  });
  box.addEventListener('pointermove', e => { const h = held.get(e.pointerId); if (h) { const dy = e.clientY - h.y; if (h.v !== null || Math.abs(dy) > 9) h.v = clamp(.5 + dy / 90, 0, 1); } else { const id = at(e); pad.hover(id); box.style.cursor = id ? 'pointer' : 'default'; } });
  for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, e => held.delete(e.pointerId)); box.addEventListener('pointerleave', () => pad.hover(''));
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(), t = e.target; if (t.matches?.('input[type=range]') && k.startsWith('arrow')) return; if (t.matches?.('button') && (k === ' ' || k === 'enter')) { if (k === 'enter') return; t.blur(); }
    snd.wake(); if (KEY[k]) { e.preventDefault(); if (!keys[k]) snd.button(); keys[k] = 1; return; } if (e.repeat) return;
    ({ 1: () => go('board'), 2: () => go('car'), 3: () => go('drive'), e: () => estop(), f: () => freeze(), r: () => { home(); log('Back at the start line.'); }, x: () => $('see').click(), m: () => $('snd').click(), b: () => $('blow').click() })[k]?.();
  });
  addEventListener('keyup', e => { delete keys[e.key.toLowerCase()]; }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; held.clear(); });
  function input(dt) {
    const on = { rt: 0, lt: 0, left: 0, right: 0, rb: 0 }, hard = {}; for (const h of held.values()) { on[h.id] = 1; if (h.v !== null) hard[h.id] = h.v; } for (const k in keys) if (KEY[k]) on[KEY[k]] = 1; for (const k in latch) on[k] = 1;
    for (const k of ['rt', 'lt']) { const w = hard[k] ?? on[k]; out[k] += clamp(w - out[k], -dt * 7, dt * (hard[k] !== undefined ? 9 : 2.8)); }
    sim.pad = { rt: out.rt, lt: out.lt, d: on.right - on.left, rb: !!on.rb };
    if (!sim.auto && !sim.frozen && out.rt > .5 && out.rt < .56) log('The real pedals are in charge. Release the gas, then press RB.', 'warn');
  }

  // ---------- safety buttons
  function estop() { sim.estop = !sim.estop; snd.wake(); snd.slam(); shake = 1.4; $('stop').setAttribute('aria-pressed', !sim.estop); $('stopt').textContent = sim.estop ? 'E-stop' : 'Pull to reset'; if (!sim.auto) log(sim.estop ? 'E-stop reset. The relays stay off until you press RB.' : 'E-stop pressed. Relay power is cut.', sim.estop ? '' : 'warn'); }
  function freeze() { snd.wake(); if (sim.frozen) return; snd.button(); sim.frozen = true; dropped = !sim.coil; thaw = 0; $('wd').hidden = false; $('wdt').textContent = 'ESP32 frozen. Pulses have stopped.'; log(sim.auto ? 'Firmware hung. The last voltages are still on the wires.' : 'Firmware hung while on the real pedals.', 'warn'); }
  $('stop').onclick = estop; $('freeze').onclick = freeze;
  $('snd').onclick = e => { snd.wake(); const m = e.currentTarget.getAttribute('aria-pressed') === 'true'; e.currentTarget.setAttribute('aria-pressed', !m); snd.mute(m); };
  $('see').onclick = e => { see = !see; e.currentTarget.setAttribute('aria-pressed', see); }; $('home').onclick = () => { home(); log('Back at the start line.'); };

  // ---------- views and camera
  const orb = new OrbitControls(cam, canvas); orb.enableDamping = true; orb.dampingFactor = .07; orb.enablePan = false; orb.rotateSpeed = .7;
  const TH = .7, HOV = { p: V3(63, 2.75, -56.5), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(.98, TH, 0, 'YXZ')), s: .03 }; let inCar = 0, tw = null, idle = 0, yaw = 0, lift = 0;
  const local = v => v.clone().applyAxisAngle(V3(0, 1, 0), sim.car.h).add(V3(sim.car.x, 0, sim.car.z));
  const wide = () => innerWidth / innerHeight, back = () => Math.max(1, 1.45 / wide());
  const shot = { board: () => ({ p: HOV.p.clone().add(V3(.3, .12, 5.9).multiplyScalar(back()).applyAxisAngle(V3(0, 1, 0), TH)), t: HOV.p.clone().add(V3(0, -.3, 0)), f: 38 }), car: () => ({ p: local(V3(-.86, 1.78, .50).multiplyScalar(back() ** .8)), t: local(V3(.70, .55, -.02)), f: 38 }) };
  const cp = V3(0, 0, 0), ct = V3(0, 0, 0);
  function go(v, now) {
    if (v === view && !now) return; const was = view; view = v; if (!now) snd.whoosh(); document.body.dataset.view = v; document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); pickPart(null); yaw = lift = 0;
    if (v !== 'board') board.blow(0, 1.6); if (v === 'car') see = true; else if (v === 'drive' && was !== 'drive') see = false; $('see').setAttribute('aria-pressed', see);
    if (v === 'drive') { orb.enabled = false; tw = { t: 0, d: now ? .001 : 1.7, p: cam.position.clone(), q: orb.target.clone(), f: cam.fov }; }
    else { const s = shot[v](); orb.enabled = false; tw = { t: 0, d: now ? .001 : 1.9, p: cam.position.clone(), q: was === 'drive' ? ct.clone() : orb.target.clone(), f: cam.fov, to: s }; orb.minDistance = v === 'board' ? 1.1 : .45; orb.maxDistance = v === 'board' ? 9 : 9; orb.maxPolarAngle = v === 'board' ? 2.6 : 1.55; }
  }
  document.querySelectorAll('nav button').forEach(b => b.onclick = () => { snd.wake(); go(b.dataset.v); });
  let drag = null; canvas.addEventListener('pointerdown', e => { snd.wake(); idle = 0; drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, on: true }; });
  canvas.addEventListener('pointermove', e => { if (!drag?.on) return; if (view === 'drive') { yaw -= (e.clientX - drag.x) * .006; lift = clamp(lift + (e.clientY - drag.y) * .006, -.25, 1); } drag.x = e.clientX; drag.y = e.clientY; idle = 0; });
  const rc = new THREE.Raycaster(), m2 = new THREE.Vector2(), glowM = new THREE.LineBasicMaterial({ color: 0xffc765, transparent: true, depthTest: false }), halo = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), glowM); halo.visible = false; halo.renderOrder = 9; board.g.add(halo); let sel = null;
  function pickPart(p) { sel = p; halo.visible = !!p; $('card').hidden = !p; if (p) { $('cr').textContent = p.r + '  ' + p.v; $('cd').textContent = about(p.r); $('cm').textContent = p.p ? 'Part number ' + p.p : ''; snd.button(); } }
  canvas.addEventListener('pointerup', e => { if (!drag) return; const m = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0); drag.on = false; if (m > 5 || view !== 'board') return; rc.setFromCamera(m2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); const h = rc.intersectObjects(board.parts.map(q => q.o), true)[0]; pickPart(h ? board.byRef[h.object.userData.part] : null); });
  let again = 0; $('blow').onclick = () => { snd.wake(); board.st.sound = true; const apart = board.st.target > .5 || board.st.explode > .5; if (view !== 'board') go('board'); if (!apart) snd.whoosh(); board.blow(apart ? 0 : 1, apart ? .27 : .7); }; $('ex').oninput = e => { snd.wake(); board.st.sound = true; board.blow(+e.target.value / 100, 3); };

  // ---------- labels in the car view
  const LB = $('labels'), svg = $('lines'); const lab = car.labels.map(l => { const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = l.t; s.textContent = l.s; d.append(b, s); LB.append(d); const ln = document.createElementNS('http://www.w3.org/2000/svg', 'path'); svg.append(ln); return { ...l, d, ln }; }), tv = V3(0, 0, 0);
  function labels(a) { const W = innerWidth, H = innerHeight, k = clamp(W / 1300, .5, 1), show = a > .02 && W > 640; LB.style.opacity = svg.style.opacity = show ? a : 0; if (!show) return; for (const l of lab) { l.par.localToWorld(tv.copy(l.v)); tv.project(cam); const x = (tv.x + 1) / 2 * W, y = (1 - tv.y) / 2 * H, out = tv.z > 1 || x < -40 || x > W + 40; const w = l.d.offsetWidth, h = l.d.offsetHeight, lx = clamp(x + l.dx * k - (l.dx < 0 ? w : 0), 14, W - w - 166), ly = clamp(y + l.dy * k - h / 2, 74, H - h - 20); l.d.style.transform = `translate(${lx}px,${ly}px)`; l.d.style.visibility = out ? 'hidden' : ''; l.ln.setAttribute('d', out ? '' : `M${x} ${y}L${clamp(x, lx, lx + w)} ${ly + (y > ly + h ? h : y < ly ? 0 : h / 2)}`); } }

  // ---------- readouts
  const rows = [['Gas', 'gas', 0], ['Brake', 'brake', 2], ['Steering', 'steer', 4]]; $('rows').innerHTML = rows.map(([n, c, i]) => `<div class="r ${c}"><b>${n}</b><i id="src${i}"></i>${[0, 1].map(j => `<div class="ch"><span>${'AB'[j]}</span><u><s id="b${i + j}"></s></u><em id="v${i + j}"></em></div>`).join('')}</div>`).join('');
  let hud = 0; function readouts() {
    CH.forEach((c, i) => { $('v' + i).textContent = (sim.ecu[i] / 1000).toFixed(2) + ' V'; $('b' + i).style.transform = `scaleX(${sim.ecu[i] / 4096})`; }); [0, 2, 4].forEach(i => { const on = sim.relay[i >> 1]; $('src' + i).textContent = on ? 'from the controller' : i === 4 ? 'from the real sensor' : 'from the real pedal'; });
    const m = sim.auto || sim.relay[0]; $('mode').textContent = m ? 'Controller is driving' : 'Real pedals are driving'; $('sig').classList.toggle('auto', !!m); $('kmh').textContent = Math.round(sim.car.v * 3.6); $('blow').textContent = board.st.target > .5 || board.st.explode > .5 ? 'Put it together' : 'Blow it apart'; if (document.activeElement !== $('ex')) $('ex').value = board.st.explode * 100;
    if (sim.frozen) { const a = Math.min(sim.kickAge, 999); $('wdn').textContent = Math.min(Math.round(a), 100); $('wdb').style.transform = `scaleX(${clamp(1 - a / 100, 0, 1)})`; }
  }

  // ---------- drawing
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), comp = new EffectComposer(renderer, rt); comp.addPass(new RenderPass(scene, cam)); const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .3, .55, 1.05); comp.addPass(bloom); comp.addPass(new OutputPass());
  let pr = Math.min(devicePixelRatio || 1, 1.75), slowN = 0, fastFrames = 0; const Q = new URLSearchParams(location.search); if (Q.has('pr')) pr = +Q.get('pr');
  function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); comp.setPixelRatio(pr); comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); } addEventListener('resize', size); size();
  const A = V3(0, 0, 0), B = new THREE.Quaternion(), C = V3(0, 0, 0), ez = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, Y = V3(0, 1, 0), last = V3(sim.car.x, 0, sim.car.z);
  function camera(dt) {
    const c = sim.car, sp = c.v; const f = 47 + Math.min(sp, 45) * .33, th = c.h + yaw - c.st * .25, d = (6.3 + sp * .035) * Math.max(1, 1.15 / wide()); if (!drag?.on && sp > 2) { yaw *= 1 - Math.min(1, dt * 1.2); lift *= 1 - Math.min(1, dt * 1.2); }
    A.set(c.x - Math.cos(th) * d, 1.95 + lift * 3.2 + sp * .008, c.z + Math.sin(th) * d); C.set(c.x + Math.cos(c.h) * 2.2, 1.02, c.z - Math.sin(c.h) * 2.2); if (snap) { cp.copy(A); ct.copy(C); } else { cp.lerp(A, 1 - Math.exp(-dt * 7)); cp.x += (c.x - last.x) * .55; cp.z += (c.z - last.z) * .55; ct.lerp(C, 1 - Math.exp(-dt * 14)); ct.x += (c.x - last.x) * .7; ct.z += (c.z - last.z) * .7; }
    const mx = c.x - last.x, mz = c.z - last.z; if (view === 'car') { cam.position.x += mx; cam.position.z += mz; orb.target.x += mx; orb.target.z += mz; if (tw) { tw.p.x += mx; tw.p.z += mz; tw.q.x += mx; tw.q.z += mz; tw.to.p.x += mx; tw.to.p.z += mz; tw.to.t.x += mx; tw.to.t.z += mz; } } last.set(c.x, 0, c.z); snap = false;
    if (tw) { tw.t = Math.min(1, tw.t + dt / tw.d); const k = ez(tw.t), p = tw.to ? tw.to.p : cp, t = tw.to ? tw.to.t : ct; cam.position.lerpVectors(tw.p, p, k); cam.position.y += Math.sin(k * Math.PI) * .7; orb.target.lerpVectors(tw.q, t, k); cam.fov = tw.f + ((tw.to ? tw.to.f : f) - tw.f) * k; cam.lookAt(orb.target); if (tw.t === 1) { tw = null; orb.enabled = view !== 'drive'; } }
    else if (view === 'drive') { cam.position.copy(cp); orb.target.copy(ct); cam.fov += (f - cam.fov) * Math.min(1, dt * 4); if (!still) cam.position.y += (Math.sin(performance.now() * .031) + Math.sin(performance.now() * .047)) * sp * .00012; cam.lookAt(ct); }
    else { idle += dt; orb.autoRotate = !still && view === 'board' && idle > 6 && !sel; orb.autoRotateSpeed = .5 * Math.min(1, (idle - 6) / 2); orb.update(); }
    if (shake > 0 && !still) { shake = Math.max(0, shake - dt * 5); cam.rotateZ(Math.sin(shake * 21) * shake * .0022); cam.rotateX(Math.sin(shake * 17) * shake * .0018); } cam.updateProjectionMatrix();
  }
  function placeBoard(dt) {
    inCar = clamp(inCar + (view === 'board' ? -1 : 1) * dt / 1.35, 0, 1); const k = ez(inCar); car.slot.updateWorldMatrix(true, false); car.slot.matrixWorld.decompose(A, B, C); const g = board.g, bob = still ? 0 : Math.sin(performance.now() * .0009) * .035;
    g.position.lerpVectors(HOV.p, A, k); g.position.y += (1 - k) * bob + Math.sin(k * Math.PI) * 1.5; g.quaternion.slerpQuaternions(HOV.q, B, k); if (inCar > 0 && inCar < 1) g.rotateY(Math.sin(k * Math.PI) * .8); g.scale.setScalar(Math.exp(Math.log(HOV.s) + (Math.log(C.x) - Math.log(HOV.s)) * k)); board.shadows(inCar < 1); board.lod(view === 'drive' && inCar === 1);
    if (sel) { halo.position.copy(sel.o.position); halo.rotation.copy(sel.o.rotation); const bx = sel.hb ??= (() => { const o = sel.o, p = o.position.clone(), r = o.rotation.clone(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); const par = o.parent; par.remove(o); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); par.add(o); o.position.copy(p); o.rotation.copy(r); return { s: b.getSize(V3(0, 0, 0)).addScalar(.9), c: b.getCenter(V3(0, 0, 0)) }; })(); halo.scale.copy(bx.s); halo.position.add(bx.c.clone().applyEuler(sel.o.rotation)); glowM.opacity = .75 + .25 * Math.sin(performance.now() * .006); }
  }
  let prev = performance.now(), padR = null; const focus = V3(0, 0, 0);
  function frame(now, forced) {
    const real = forced ?? Math.min((now - prev) / 1000, .1); prev = now; if (forced === undefined && document.hidden) return;
    // time slows down while the watchdog runs out, so people can see it
    let want = 1; if (sim.frozen) { if (sim.kickAge < 112) want = .05; else { want = .3; if (!dropped) { dropped = true; snd.slam(); $('wdt').textContent = 'Watchdog cut the relays. The real pedals are back.'; } thaw += real; if (thaw > 2.4) { sim.frozen = false; $('wd').hidden = true; } } } slow += (want - slow) * Math.min(1, real * (want < slow ? 20 : 4)); const dt = real * slow;
    input(real); sim.step(dt * 1000); sim.drive(dt); const c = sim.car; if (Math.abs(c.x) > 330 || Math.abs(c.z) > 300) { home(); log('Off the course. Back at the start line.'); }
    car.update(dt, sim, see); placeBoard(real); board.update(Math.max(dt, real * .25), sim, inCar > .99 ? 1.4 : 1); camera(real); world.dome.position.copy(cam.position); snd.drive(c.v, c.thr);
    if (view === 'board' && !tw) { world.aim(HOV.p, 4.2); } else if (view === 'board' || inCar < .6) { focus.lerpVectors(HOV.p, A.set(c.x, 0, c.z), ez(inCar)); world.aim(focus, 8); } else world.aim(focus.set(c.x, 0, c.z), view === 'car' ? 4.5 : 16);
    const wf = view === 'board' ? 1.35 : view === 'car' ? .8 : .55; fill.intensity += (wf - fill.intensity) * Math.min(1, real * 3); fill.position.copy(cam.position).add(V3(0, 2, 0)); fill.target.position.copy(orb.target); bloom.strength = view === 'drive' ? .32 : .26;
    pad.update(real, sim.pad, sim); labels(view === 'car' && !tw && see ? 1 : 0); if ((hud += real) > .05) { hud = 0; readouts(); }
    renderer.shadowMap.autoUpdate = true; comp.render(real);
    padR = box.getBoundingClientRect(); if (padR.width > 10) { const y = innerHeight - padR.bottom; pad.cam.aspect = padR.width / padR.height; pad.cam.updateProjectionMatrix(); renderer.setRenderTarget(null); renderer.autoClear = false; renderer.setScissorTest(true); renderer.setViewport(padR.left, y, padR.width, padR.height); renderer.setScissor(padR.left, y, padR.width, padR.height); renderer.clearDepth(); renderer.render(pad.scene, pad.cam); renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.autoClear = true; }
    // keep it smooth on weaker laptops
    if (forced === undefined && !Q.has('pr') && !document.hidden) { slowN = real > .03 ? slowN + 1 : Math.max(0, slowN - .35); if (slowN > 45 && pr > .7) { pr = Math.max(.7, pr * .82); slowN = 0; size(); } }
  }
  document.body.dataset.view = 'board'; const s0 = shot.board(); cam.position.copy(s0.p); orb.target.copy(s0.t); cam.fov = s0.f; cam.updateProjectionMatrix(); cam.lookAt(s0.t); orb.minDistance = 1.1; orb.maxDistance = 9; orb.enabled = true; view = 'board';
  frame(performance.now(), .016); $('load').classList.add('gone'); setTimeout(() => $('load')?.remove(), 900); setTimeout(() => board.blow(0, .27), still ? 0 : 900); if (still) board.st.explode = 0;
  if (Q.has('test')) { self.T = { sim, board, car, cam, orb, go, frame, estop, freeze, keys, pad, renderer, run(s, h = .033) { const r = comp.render; comp.render = () => { }; const n = Math.ceil(s / h); for (let i = 0; i < n; i++) { if (i === n - 1) comp.render = r; frame(performance.now(), h); } comp.render = r; } }; return; }
  prev = performance.now(); renderer.setAnimationLoop(t => frame(performance.now()));
}
start().catch(e => { console.error(e); $('loadt').textContent = 'The 3D view could not start: ' + e.message; });
