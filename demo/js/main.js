import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sim, CH } from './sim.js';
import { buildWorld, START, AIM, DISC } from './world.js';
import { buildBoard, about } from './board.js';
import { buildCar } from './car.js';
import { buildPad } from './pad.js';
import { Post } from './post.js';
import { buildFilm } from './film.js';
import { steps } from './talk.js';
import { buildSerial } from './serial.js';
import { buildHud } from './hud.js';
import * as snd from './sound.js';

const $ = i => document.getElementById(i), V3 = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), press = (e, v) => e.setAttribute('aria-pressed', !!v);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, Q = new URLSearchParams(location.search);
const NF = 17; let got = 0; const kind = n => n.endsWith('webp') ? 'image/webp' : 'image/jpeg';
const raw = async n => { let b; if (self.ASSETS) b = Uint8Array.from(atob(self.ASSETS[n]), c => c.charCodeAt(0)).buffer; else { const r = await fetch(n); if (!r.ok) throw new Error(n + ' did not load'); b = await r.arrayBuffer(); } $('bar').style.width = Math.min(100, ++got / NF * 100) + '%'; return b; };
const load = { json: async n => JSON.parse(new TextDecoder().decode(await raw(n))), image: async n => createImageBitmap(new Blob([await raw(n)], { type: kind(n) }), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), buffer: async n => Uint8Array.from(atob((await load.json(n)).b64), c => c.charCodeAt(0)).buffer };

async function start() {
  const canvas = $('c'), renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false;
  await Promise.race([Promise.all(['400 20px Inter', '500 20px Inter', '600 20px Inter', '300 80px "Inter Tight"', '500 80px "Inter Tight"', '600 80px "Inter Tight"', '400 14px "JetBrains Mono"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]).catch(() => { });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .06, 1800), world = await buildWorld(scene, load), env = world.env(renderer), envS = world.studioEnv(renderer); scene.environment = envS; scene.environmentIntensity = 1.2;
  const [board, car] = await Promise.all([buildBoard(load, renderer), buildCar(load)]), hud = buildHud(), pad = buildPad(hud, $('pad')); scene.add(car.g, board.g); const fill = new THREE.DirectionalLight(0xffe3c4, 0); scene.add(fill, fill.target);
  const post = new Post(renderer, scene, cam);

  // ---------- simulation and messages
  let cmp = null, talk = null, pulse = 0, view = 'board', slow = 1, thaw = 0, dropped = false, shake = 0, film = null, camMode = 0;
  const msg = { t: '', k: '' }, log = (m, k = '') => { msg.t = m; msg.k = k; $('log').textContent = m; };
  const mon = buildSerial(); let ser = false, paired = false;
  const sim = new Sim((e, a, b) => { if (e === 'log') log(a, b); else if (e === 'serial') { if (!paired && !/^(Ready|Controller c)/.test(b)) { paired = true; mon.line(a, 'Controller connected'); } mon.line(a, b); } else if (e === 'plot') mon.plot(a, b); else if (e === 'relay') { board.kick(a); snd.relay(b, a); } else if (e === 'refused') snd.nope(); });
  let snap = true; const home = () => { Object.assign(sim.car, { x: START.x, z: START.z, h: START.h, v: 0, st: 0, a: 0, thr: 0, brk: 0, yaw: 0 }); snap = true; }; home(); log('Ready. Press RB to hand the car to the controller.'); sim.print('Ready. RT=Gas, LT=Brake, D-Pad=Steer, RB=Toggle mode.');

  // ---------- input
  const held = new Map(), latch = {}, keys = {}, out = { rt: 0, lt: 0 }, fpad = { rt: 0, lt: 0, d: 0, rb: false }, KEY = { w: 'rt', arrowup: 'rt', s: 'lt', arrowdown: 'lt', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right', ' ': 'rb' };
  const box = $('pad'), at = e => { const r = box.getBoundingClientRect(); return pad.pick((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); }; let lastTap = { id: '', t: 0 };
  box.addEventListener('pointerdown', e => { snd.wake(); const id = at(e); if (!id) return; if (cmp) cmpStop(); e.preventDefault(); box.setPointerCapture(e.pointerId); held.set(e.pointerId, { id, y: e.clientY, v: null }); snd.button(); const now = performance.now(); if (id === 'rt' || id === 'lt') { if (latch[id]) { delete latch[id]; held.delete(e.pointerId); } else if (lastTap.id === id && now - lastTap.t < 380) { latch[id] = 1; held.delete(e.pointerId); log((id === 'rt' ? 'Gas' : 'Brake') + ' held. Click the trigger again to let go.'); } } lastTap = { id, t: now }; });
  box.addEventListener('pointermove', e => { const h = held.get(e.pointerId); if (h) { const dy = e.clientY - h.y; if (h.v !== null || Math.abs(dy) > 9) h.v = clamp(.5 + dy / 90, 0, 1); } else { const id = at(e); pad.hover(id); box.style.cursor = id ? 'pointer' : 'default'; } });
  for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, e => held.delete(e.pointerId)); box.addEventListener('pointerleave', () => pad.hover(''));
  let act = performance.now(), menu = false; const poke = () => { act = performance.now(); };
  const cams = ['Chase', 'Low side', 'Front', 'Wheel', 'Drone'];
  addEventListener('keydown', e => { if (e.key === 'Tab') poke();
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(), t = e.target; if (film) { e.preventDefault(); if (!e.repeat) (k === 'l' ? loop() : stopFilm()); return; } if (t.matches?.('input[type=range]') && k.startsWith('arrow')) return; if (t.matches?.('button') && (k === ' ' || k === 'enter')) { if (k === 'enter') return; t.blur(); }
    snd.wake(); if (talk) { const d = k === 'arrowright' || k === 'pagedown' ? 1 : k === 'arrowleft' || k === 'pageup' ? -1 : 0; if (d) { e.preventDefault(); if (!e.repeat) talkGo(talk.i + d); return; } if (k === 'escape') { talkStop(); return; } } if (KEY[k]) { if (cmp) cmpStop(); e.preventDefault(); if (!keys[k]) snd.button(); keys[k] = 1; return; } if (e.repeat) return;
    ({ v: () => serSet(!ser), t: () => talk ? talkStop() : talkStart(), k: compare, 1: () => nav('board'), 2: () => nav('car'), 3: () => nav('drive'), e: estop, f: freeze, r: () => { home(); log('Back at the start line.'); }, x: () => $('see').click(), m: () => $('snd').click(), b: () => $('blow').click(), p: playFilm, c: nextCam, h: () => document.body.classList.toggle('clean'), escape: () => { if (menu) menuSet(false); else if (cmp) cmpStop(); else if (sel) pickPart(null, true); else if (ser) serSet(false); } })[k]?.();
  });
  addEventListener('keyup', e => { delete keys[e.key.toLowerCase()]; }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; held.clear(); });
  function nextCam() { if (view !== 'drive') return; camMode = (camMode + 1) % cams.length; snap = true; $('camv').textContent = cams[camMode]; snd.button(); }
  function input(dt) {
    if (film) { sim.pad = { ...fpad }; fpad.rb = false; out.rt = out.lt = 0; return; }
    if (cmp && !cmp.done) { const t = cmp.t += dt, gas = clamp((t - .5) * 3, 0, 1) * .8; sim.pad = { rt: gas, lt: 0, d: 0, rb: !sim.auto && t > .1 && t < .45 && Math.floor(t * 10) % 2 === 1 }; out.rt = out.lt = 0; return; }
    const on = { rt: 0, lt: 0, left: 0, right: 0, rb: 0 }, hard = {}; for (const h of held.values()) { on[h.id] = 1; if (h.v !== null) hard[h.id] = h.v; } for (const k in keys) if (KEY[k]) on[KEY[k]] = 1; for (const k in latch) on[k] = 1;
    for (const k of ['rt', 'lt']) { const w = hard[k] ?? on[k]; out[k] += clamp(w - out[k], -dt * 7, dt * (hard[k] !== undefined ? 9 : 2.8)); } sim.pad = { rt: out.rt, lt: out.lt, d: on.right - on.left, rb: !!on.rb || pulse > 0 }; pulse -= dt; if (!sim.auto && !sim.frozen && out.rt > .5 && out.rt < .56) log('The real pedals are in charge. Release the gas, then press RB.', 'warn');
  }

  // ---------- safety buttons
  function estop() { if (cmp) cmpStop(); poke(); sim.estop = !sim.estop; delete latch.rt; delete latch.lt; snd.wake(); sim.estop ? snd.reset() : snd.slam(); press($('stop'), !sim.estop); $('stop').setAttribute('aria-label', sim.estop ? 'Emergency stop' : 'Release the emergency stop'); if (!sim.auto) log(sim.estop ? 'Reset. The relays stay off until you press RB.' : 'Emergency stop. Relay power is cut.', sim.estop ? '' : 'warn'); }
  function freeze() { snd.wake(); if (sim.frozen) return; snd.ice(); poke(); sim.frozen = true; dropped = !sim.coil; thaw = 0; log(sim.auto ? 'Firmware hung. The last voltages are still on the wires.' : 'Firmware hung while on the real pedals.', 'warn'); }
  $('stop').onclick = estop; $('freeze').onclick = freeze; $('snd').onclick = e => { snd.wake(); const m = e.currentTarget.getAttribute('aria-pressed') === 'true'; press(e.currentTarget, !m); snd.mute(m); };
  const menuSet = v => { menu = v; $('menuBox').inert = !v; $('menu').inert = v; $('menu').setAttribute('aria-expanded', v); }; $('menu').onclick = () => { snd.wake(); snd.button(); menuSet(!menu); }; $('hide').onclick = () => { menuSet(false); document.body.classList.add('clean'); };
  const serSet = v => { ser = v; $('sbox').inert = !v; $('sopen').inert = v; $('sopen').setAttribute('aria-expanded', v); poke(); if (v) mon.end(); }; $('sopen').onclick = () => { snd.wake(); serSet(true); }; $('sclose').onclick = () => serSet(false);
  const seeSet = v => { car.st.ghost = v ? 1 : 0; car.st.open = view === 'car' && !v ? 1 : 0; press($('see'), v); }; $('see').onclick = () => { snd.whoosh(); seeSet(!car.st.ghost); }; $('home').onclick = () => { home(); log('Back at the start line.'); }; $('cam').onclick = nextCam;

  // ---------- views and camera
  const orb = new OrbitControls(cam, canvas); orb.enableDamping = true; orb.dampingFactor = .045; orb.enablePan = false; orb.rotateSpeed = .6; orb.zoomSpeed = .7;
  let labelsOn = true; const TH = Math.atan2(-AIM.x, -AIM.z), HOV = { p: V3(START.x + 9 * AIM.x - 7 * AIM.z, 2.75, START.z + 9 * AIM.z + 7 * AIM.x), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(.98, TH, 0, 'YXZ')), s: .03 }; let want2 = 'board', inCar = 0, inWant = 0, tw = null, idle = 0, yaw = 0, lift = 0, foc = 6;
  const local = v => v.clone().applyAxisAngle(V3(0, 1, 0), sim.car.h).add(V3(sim.car.x, 0, sim.car.z)), wide = () => innerWidth / innerHeight, back = () => Math.max(1, 1.45 / wide());
  const shot = { board: () => ({ p: HOV.p.clone().add(V3(.3, .12, 6.3).multiplyScalar(back()).applyAxisAngle(V3(0, 1, 0), TH)), t: HOV.p.clone().add(V3(0, -.3, 0)), f: 38 }), car: () => ({ p: local(V3(3.66, 1.86, 1.24).multiplyScalar(back() ** .6)), t: local(V3(1.42, .86, .02)), f: 36 }) }, cp = V3(0, 0, 0), ct = V3(0, 0, 0);
  // Board and In the car happen in the studio, Drive on the track. Changing place melts; the car waits at the start line either way.
  function place2(on) { world.studio(on); car.st.studio = on; scene.environment = on ? envS : env; scene.environmentIntensity = on ? 1 : 1.1; post.mb.material.uniforms.aof.value.set(on ? 5 : 30, on ? 8.5 : 90); post.fin.material.uniforms.vig.value = on ? .22 : .4; post.fin.material.uniforms.gr.value = on ? .006 : .010; }
  // the board's resting place in the studio, in millimetres from its corner, and a few camera spots for the talk
  const onB = (a, b, h) => V3(a - 50, h, b - 40).multiplyScalar(HOV.s).applyQuaternion(HOV.q).add(HOV.p), far = () => back() ** .7, away = (p, t, k) => p.sub(t).multiplyScalar(k).add(t);
  const pose = { hero: () => { const t = HOV.p.clone().add(V3(0, .12, 0)); return { p: away(HOV.p.clone().add(V3(-1.7, .35, 4.5).applyAxisAngle(V3(0, 1, 0), TH)), t, far()), t, f: 36 }; }, relays: () => { const t = onB(50, 54, 0); return { p: away(onB(38, 122, 70), t, far()), t, f: 36 }; }, wires: () => { const t = local(V3(1.72, .86, .04)); return { p: away(local(V3(2.85, 1.62, .72)), t, far()), t, f: 36 }; }, whole: () => { const t = local(V3(.55, .42, 0)); return { p: away(local(V3(5.6, 1.75, 3.5)), t, far()), t, f: 34 }; } };
  function fly(to, d = 1.9) { tw = { t: 0, d, p: cam.position.clone(), q: orb.target.clone(), f: cam.fov, to, flat: true }; orb.enabled = false; idle = 0; }
  const nav = v => { if (talk) talkStop(); if (cmp) cmpStop(); go(v); }; let spot = null;
  function go(v, now) {
    if (v === want2 && !now) return; want2 = v; if (!now) snd.whoosh(); if (post.job && !now) return; // a melt is already on its way: it goes wherever was asked for last
    const job = () => { const was = view, to = want2, swap = (to !== 'drive') !== world.inside; view = to; document.body.dataset.view = to; document.querySelectorAll('[data-v]').forEach(b => press(b, b.dataset.v === to)); pickPart(null); yaw = lift = 0; orb.enabled = false; camMode = 0; $('camv').textContent = 'Chase'; enter(to, was, now, swap); };
    (v !== 'drive') !== world.inside && !now ? post.melt(job) : job();
  }
  function enter(v, was, now, swap) {
    inWant = v === 'board' ? 0 : 1; if (v !== 'board') board.blow(0, 1.2); if (swap) { place2(v !== 'drive'); home(); inCar = inWant; tw = null; car.g.position.set(sim.car.x, 0, sim.car.z); if (v !== 'board') board.st.explode = board.st.target = 0; }
    seeSet(v === 'car'); if (v === 'drive') { car.st.open = 0; if (cmp) { cmpRun(); return; } const p = loc(-8.4, 2.9, 3.4, V3(0, 0, 0)), q = loc(1.2, .9, 0, V3(0, 0, 0)); tw = { t: 0, d: now ? .001 : 2.6, p, q, f: 38 }; }
    else { const to = spot ? spot() : shot[v]();  spot = null; const far = to.p.clone().sub(to.t).multiplyScalar(1.28).applyAxisAngle(V3(0, 1, 0), .32).add(to.t); far.y += .25; tw = { t: 0, d: now ? .001 : swap ? 2.8 : 3.0, p: swap ? far : cam.position.clone(), q: swap ? to.t.clone() : orb.target.clone(), f: swap ? to.f : cam.fov, to }; orb.minDistance = v === 'board' ? .55 : .5; orb.maxDistance = 9; orb.maxPolarAngle = v === 'board' ? 2.2 : 1.53; }
  }
  document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { snd.wake(); nav(b.dataset.v); });
  let drag = null; canvas.addEventListener('pointerdown', e => { if (film) { stopFilm(); return; } snd.wake(); idle = 0; drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, on: true }; }); canvas.addEventListener('pointermove', e => { if (!drag?.on) return; if (view === 'drive') { yaw -= (e.clientX - drag.x) * .006; lift = clamp(lift + (e.clientY - drag.y) * .006, -.25, 1); } drag.x = e.clientX; drag.y = e.clientY; idle = 0; });
  const rc = new THREE.Raycaster(), m2 = new THREE.Vector2(), glowM = new THREE.LineBasicMaterial({ color: new THREE.Color(2.6, 2.6, 2.8), transparent: true, depthTest: false }), halo = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), glowM); halo.visible = false; halo.renderOrder = 9; board.g.add(halo); let sel = null;
  // clicking a part glides the camera in on it; clicking it again, or empty space, glides back
  function pickPart(p, glide) { const had = sel; sel = p; halo.visible = !!p; selT = 1.5; hud.card = !!p; if (p) { $('cr').textContent = p.r + '  ' + p.v; $('cd').textContent = about(p.r); $('cm').textContent = p.p ? 'Part number ' + p.p : ''; snd.button(); }
    if (!glide || (!p && !had)) return; if (!p) { fly(talk?.s.pose && talk.s.v === 'board' ? talk.s.pose() : shot.board(), 1.7); return; }
    const b = new THREE.Box3(); p.o.updateWorldMatrix(true, true); p.o.traverse(m => { if (m.isMesh) b.expandByObject(m); }); const t = b.getCenter(V3(0, 0, 0)), size = b.getSize(V3(0, 0, 0)).length(), d = clamp(size * 2.5, .62, 3.4) * back(), dir = V3(0, 1, 0).applyQuaternion(board.g.quaternion).multiplyScalar(.9).add(V3(0, 0, 1).applyQuaternion(board.g.quaternion).multiplyScalar(.62)).add(cam.position.clone().sub(t).normalize().multiplyScalar(.35)).normalize();
    fly({ p: t.clone().addScaledVector(dir, d), t, f: 34 }, 1.7); }
  canvas.addEventListener('pointerup', e => { if (!drag) return; const m = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0); drag.on = false; if (m > 5 || view !== 'board') return; rc.setFromCamera(m2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); const h = rc.intersectObjects(board.parts.map(q => q.o), true)[0]; const q = h ? board.byRef[h.object.userData.part] : null; pickPart(q === sel ? null : q, true); });
  $('blow').onclick = () => { snd.wake(); if (sel) pickPart(null, true); board.st.sound = true; const apart = board.st.target > .5 || board.st.explode > .5; if (view !== 'board') go('board'); if (!apart) snd.whoosh(); board.blow(apart ? 0 : 1, .30); }; $('ex').oninput = e => { snd.wake(); board.st.sound = true; board.blow(+e.target.value / 100, 1.6); };

  // ---------- the same freeze twice: first on a board with no watchdog, then on this one
  function compare() { snd.wake(); if (film) return; pickPart(null); menuSet(false); cmpStop(); cmp = { i: 0, t: 0, res: [], done: false }; if (view === 'drive' && !post.job) post.melt(cmpRun); else if (want2 === 'drive' && post.job) { /* the melt that is on its way starts it */ } else go('drive'); }
  function cmpRun() { if (!cmp) return; Object.assign(sim.car, { x: 86, z: START.z, h: START.h, v: 13, st: 0, a: 0, thr: 0, brk: 0, yaw: 0 }); snap = true; tw = null; yaw = lift = 0; camMode = 0; post.fresh = true; if (sim.auto) sim.goManual('a new run'); sim.frozen = false; sim.wdog = cmp.i === 1; sim.driver = sim.manualFor = 0; if (!sim.estop) { sim.estop = true; press($('stop'), false); } slow = 1; dropped = false; cmp.t = 0; cmp.hit = null; log(cmp.i ? 'Second run: this board, with its watchdog.' : 'First run: a board with no watchdog.'); }
  function cmpStop() { if (!cmp) return; cmp = null; sim.wdog = true; sim.frozen = false; slow = 1; }
  function cmpTick(real) { const c = sim.car; if (!cmp || cmp.done || post.job) return; if (!cmp.hit) { if (cmp.t > 2.2 && sim.auto) { if (cmp.i) c.v = cmp.res[0].raw; cmp.hit = { x: c.x, v: c.v, end: 0 }; freeze(); } else if (cmp.t > 6) cmpStop(); return; }
    const s = (sim.kickAge / 1000), d = Math.abs(c.x - cmp.hit.x), rec = () => { cmp.res[cmp.i] = { raw: cmp.hit.v, v0: Math.round(cmp.hit.v * 3.6), v: Math.round(c.v * 3.6), s: s.toFixed(1).replace('.0', ''), d: Math.round(d) }; }; if (!cmp.i) { if (s >= 4) { rec(); cmp.i = 1; post.melt(cmpRun); } } else if (c.v < .06 || s > 9) { if (!cmp.res[1]) rec(); cmp.hit.end += real; if (cmp.hit.end > .9) { cmp.done = cmp.fresh = true; sim.frozen = false; sim.wdog = true; } } }
  $('compare').onclick = compare; $('ragain').onclick = compare; $('rdone').onclick = () => { snd.button(); if (talk) talkGo(talk.i + 1); else cmpStop(); };

  // ---------- presenter mode: the words and scenes are in talk.js
  const tx = { pose, apart: v => { board.st.sound = true; if (v) snd.whoosh(); board.blow(v ? 1 : 0, .3); }, control: v => { if (sim.auto !== v) pulse = .15; }, once: (k, when, fn) => { if (when && !talk.did[k]) { talk.did[k] = 1; fn(); } } };
  function talkStart() { snd.wake(); if (film) return; menuSet(false); talk = { all: steps(tx), i: -1, t: 0, did: {} }; talkGo(0); }
  function talkGo(i) { if (!talk || i < 0) return; if (i >= talk.all.length) { talkStop(); return; } const was = talk.s, s = talk.all[i]; was?.off?.(); cmpStop(); pickPart(null); if (sim.auto && !s.compare) sim.goManual('the talk moved on'); pulse = 0; Object.assign(talk, { i, s, t: 0, did: {} }); idle = 0; snd.button(); if (s.v !== 'drive') log('Ready. Press RB to hand the car to the controller.');
    if (s.compare) { compare(); return; } const p = s.pose || shot[s.v]; if (s.v === want2 && !post.job) { if (s.v !== 'drive') fly(p(), 2.4); else if (was?.compare) { post.melt(() => { home(); tw = null; }); } } else { spot = s.v === 'drive' ? null : p; go(s.v); } }
  function talkStop() { if (!talk) return; const s = talk.s; s?.off?.(); talk = null; cmpStop(); if (view !== 'drive' && s?.pose) fly(shot[view]?.() ?? shot.board(), 1.8); poke(); }
  $('present').onclick = talkStart; $('tprev').onclick = () => talkGo(talk.i - 1); $('tnext').onclick = () => talkGo(talk.i + 1); $('tend').onclick = talkStop;

  // ---------- film
  let looping = false; const loop = () => { looping = !looping; press($('loop'), looping); }; $('loop').onclick = loop;
  const fx = { TH, sim, board, car, pad: fpad, home, snap: () => { snap = true; post.fresh = true; }, rb: () => { fpad.rb = true; }, freeze, thaw: () => { sim.frozen = false; slow = 1; }, whoosh: snd.whoosh, click: snd.button, boardTo: (v, now) => { inWant = v; if (now) inCar = v; } };
  function playFilm() { snd.wake(); if (film) return; talkStop(); cmpStop(); pickPart(null); fx.thaw(); if (!sim.estop) { sim.estop = true; press($('stop'), false); } menuSet(false); document.body.classList.add('film'); board.st.sound = true; orb.enabled = false; tw = null; film = { shots: buildFilm(fx), i: -1, t: 0 }; snd.score(true); nextShot(); }
  function nextShot() { const f = film, o = f.shots[f.i]; o?.end?.(); f.i++; f.t = 0; if (f.i >= f.shots.length) { if (looping) { f.i = 0; } else { stopFilm(); return; } } const s = f.shots[f.i], ins = f.i < 7; if (ins !== world.inside) place2(ins); $('cap').classList.remove('on'); s.on?.(); f.cap = s.cap || null; f.said = false; post.fresh = true; f.cut = true; }
  function stopFilm() { if (!film) return; film.shots[film.i]?.end?.(); film = null; snd.score(false); document.body.classList.remove('film'); $('cap').classList.remove('on'); fx.thaw(); Object.assign(fpad, { rt: 0, lt: 0, d: 0, rb: false }); post.fade = 0; car.st.lights = 1; if (sim.auto) sim.goManual('the film ended'); home(); board.blow(0, 2); inCar = 0; if (!world.inside) place2(true); view = want2 = ''; go('board', true); post.fresh = true; log('Ready. Press RB to hand the car to the controller.'); }
  $('film').onclick = playFilm;

  // ---------- labels in the car view
  const LB = $('labels'), svg = $('lines'), lab = car.labels.map(l => { const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = l.t; s.textContent = l.s; d.append(b, s); LB.append(d); const glass = hud.tag(d); const ln = document.createElementNS('http://www.w3.org/2000/svg', 'path'), dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); dot.setAttribute('r', 3.5); svg.append(ln, dot); return { ...l, d, ln, dot, glass, w: 0, h: 0 }; }), tv = V3(0, 0, 0); let labO = 0, labS = false;
  function labels(a) { const W = innerWidth, H = innerHeight, k = clamp(W / 1400, .5, 1.25), show = a > .02 && W > 640; labO += ((show ? 1 : 0) - labO) * .16; if (labO < .01 && !show) labO = 0; LB.style.opacity = svg.style.opacity = labO; if (!labO) { if (labS) for (const l of lab) l.glass(0, 0, 9, 9, 0); labS = false; return; } labS = true; for (const l of lab) { l.par.localToWorld(tv.copy(l.v)); tv.project(cam); const x = (tv.x + 1) / 2 * W, y = (1 - tv.y) / 2 * H, off = tv.z > 1 || x < -40 || x > W + 40, w = l.w ||= l.d.offsetWidth, h = l.h ||= l.d.offsetHeight, lx = clamp(x + l.dx * k - (l.dx < 0 ? w : 0), !talk && y + l.dy * k > H - 370 * hud.K ? 510 * hud.K : 28 * hud.K, W - w - 30 * hud.K - hud.side), ly = clamp(y + l.dy * k - h / 2, 112 * hud.K, !talk && lx + w > W - 440 * hud.K ? H - 350 * hud.K - h : H - h - 60); l.d.style.transform = `translate(${lx}px,${ly}px)`; l.glass(lx, ly, w, h, off ? 0 : labO); l.d.style.visibility = l.dot.style.visibility = off ? 'hidden' : ''; l.dot.setAttribute('cx', x); l.dot.setAttribute('cy', y); l.ln.setAttribute('d', off ? '' : `M${x} ${y}L${clamp(x, lx, lx + w)} ${ly + (y > ly + h ? h : y < ly ? 0 : h / 2)}`); } }

  // ---------- the controller sits bottom right; the glass panels place themselves
  function place() { hud.layout(innerWidth, innerHeight); const nar = innerWidth < 760, w = nar ? Math.min(innerWidth * .86, 350) : 388 * hud.K, h = w * pad.ratio; Object.assign(box.style, { width: w + 'px', height: h + 'px', right: nar ? (innerWidth - w) / 2 + 'px' : 18 * hud.K + 'px', bottom: (nar ? hud.floor : 24 * hud.K) + 'px' }); { const b = box.getBoundingClientRect(); pad.place(b.left, b.top, b.width); } document.documentElement.style.setProperty('--k', hud.K); for (const l of lab) l.w = l.h = 0; }
  document.addEventListener('focusin', poke);
  addEventListener('pointermove', e => { poke(); const x = e.clientX / innerWidth * 2 - 1, y = e.clientY / innerHeight * 2 - 1; hud.look(x, y); pad.look(x, y); }); addEventListener('pointerdown', e => { poke(); if (menu && !e.target.closest('#mp')) menuSet(false); });

  // ---------- quality
  let pr = 1, tier = 2, auto = true; const NM = ['Low', 'Medium', 'High'];
  function quality(k, a) { tier = k; auto = a; world.quality(k); post.q = { ao: k > 0, dof: k > 0, blur: k > 0, rays: k > 0 }; pr = Q.has('pr') ? +Q.get('pr') : Math.min(devicePixelRatio || 1, [.8, 1, 1.5][k]); $('qlv').textContent = a ? 'Auto' : NM[k]; size(); }
  $('ql').onclick = () => { snd.button(); auto ? quality(2, false) : tier ? quality(tier - 1, false) : quality(2, true); };
  function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); post.size(Math.max(8, w * pr | 0), Math.max(8, h * pr | 0)); world.mote.material.uniforms.h.value = h * pr; cam.aspect = w / h; cam.updateProjectionMatrix(); place(); } addEventListener('resize', size);

  // ---------- camera
  const A = V3(0, 0, 0), Bq = new THREE.Quaternion(), C = V3(0, 0, 0), ez = t => t * t * t * (t * (t * 6 - 15) + 10), last = V3(sim.car.x, 0, sim.car.z), loc = (f, u, r, o) => { const c = sim.car, k = Math.cos(c.h), s = Math.sin(c.h); return o.set(c.x + k * f + s * r, u, c.z - s * f + k * r); };
  let lastH = sim.car.h;
  function camera(dt) {
    const c = sim.car, sp = c.v; let ap = 0, blur = 0, want = foc;
    if (film) {
      const s = film.shots[film.i], t = clamp(film.t / s.d, 0, 1), k = s.cam(t); cam.position.copy(k.p); cam.position.y = Math.max(.12, cam.position.y); if (!still) { const n = performance.now() * .001; cam.position.x += Math.sin(n * 1.3) * .004; cam.position.y += Math.sin(n * 1.7) * .004; } cam.fov = k.f; cam.lookAt(k.t); orb.target.copy(k.t); ap = k.ap || 0; blur = k.blur || 0; want = k.fo ? k.fo.distanceTo(cam.position) : 20; if (film.cut) { foc = want; film.cut = false; } post.fade = Math.max(k.fade || 0, film.i === 0 ? clamp(1 - film.t / 1.1, 0, 1) : 0);
    } else {
      const f = 45 + Math.min(sp, 45) * .4, th = c.h + yaw - c.st * .3, d = (6.4 + sp * .045) * Math.max(1, 1.15 / wide()); if (!drag?.on && sp > 2) { yaw *= 1 - Math.min(1, dt * 1.2); lift *= 1 - Math.min(1, dt * 1.2); }
      if (camMode === 0) { A.set(c.x - Math.cos(th) * d, 1.72 + lift * 3.2 + sp * .008, c.z + Math.sin(th) * d); loc(2.6, 1.0, 0, C); } else if (camMode === 1) { loc(-1.6, .5, 3.4, A); loc(1.6, .75, 0, C); } else if (camMode === 2) { loc(5.6, .62, 1.9, A); loc(0, .75, 0, C); } else if (camMode === 3) { loc(-2.7, .42, -1.75, A); loc(3, .6, -.95, C); } else { loc(-7, 9, 0, A); loc(5, 0, 0, C); }
      if (snap || camMode) { cp.copy(A); ct.copy(C); } else { cp.lerp(A, 1 - Math.exp(-dt * 7)); cp.x += (c.x - last.x) * .55; cp.z += (c.z - last.z) * .55; ct.lerp(C, 1 - Math.exp(-dt * 14)); ct.x += (c.x - last.x) * .7; ct.z += (c.z - last.z) * .7; }
      if (view === 'car') { const dh = c.h - lastH, k = Math.cos(dh), s = Math.sin(dh); for (const p of tw ? [cam.position, orb.target, tw.p, tw.q, tw.to.p, tw.to.t] : [cam.position, orb.target]) { const x = p.x - last.x, z = p.z - last.z; p.x = c.x + x * k + z * s; p.z = c.z - x * s + z * k; } }
      if (tw) { tw.t = Math.min(1, tw.t + dt / tw.d); const k = ez(tw.t), p = tw.to ? tw.to.p : cp, t = tw.to ? tw.to.t : ct; cam.position.lerpVectors(tw.p, p, k); if (!tw.flat) cam.position.y += Math.sin(k * Math.PI) * .5; orb.target.lerpVectors(tw.q, t, k); cam.fov = tw.f + ((tw.to ? tw.to.f : f) - tw.f) * k; cam.lookAt(orb.target); if (tw.t === 1) { tw = null; orb.enabled = view !== 'drive'; } }
      else if (view === 'drive') { cam.position.copy(cp); orb.target.copy(ct); cam.fov += ((camMode ? 42 : f) - cam.fov) * Math.min(1, dt * 4); cam.lookAt(ct); }
      else { idle += dt; orb.autoRotate = !still && view === 'board' && idle > 6 && !sel && !(talk && talk.i); orb.autoRotateSpeed = .45 * Math.min(1, (idle - 6) / 2); orb.update(); }
      if (view === 'board') { const n = A.set(0, 1, 0).applyQuaternion(board.g.quaternion), dir = cam.getWorldDirection(C), den = n.dot(dir), t = den ? n.dot(tv.copy(board.g.position).sub(cam.position)) / den : -1, r0 = cam.position.distanceTo(orb.target); want = t > .1 && t < r0 * 1.8 ? t : r0; ap = clamp(.62 - r0 * .085, .10, .5); } else if (view === 'car') { want = cam.position.distanceTo(orb.target); ap = .14; } else { want = 7; ap = camMode ? .16 : .04; } blur = view === 'drive' && !tw ? 1 : 0;
    }
    last.set(c.x, 0, c.z); lastH = c.h; snap = false; foc += (want - foc) * (1 - Math.exp(-dt * 7)); post.focus = foc; post.dof += (ap - post.dof) * (film ? 1 : 1 - Math.exp(-dt * 5)); post.blur = still ? 0 : blur * .9;
    shake = 0; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  let calm = 1, selT = 0;
  function placeBoard(dt) {
    inCar = clamp(inCar + (inWant ? 1 : -1) * dt / 2.4, 0, 1); const k = ez(inCar); car.slot.updateWorldMatrix(true, false); car.slot.matrixWorld.decompose(A, Bq, C); const g = board.g, bob = still ? 0 : Math.sin(performance.now() * .0007) * .03 * (calm += ((sel ? 0 : 1) - calm) * Math.min(1, dt * 3));
    g.position.lerpVectors(HOV.p, A, k); g.position.y += (1 - k) * bob + Math.sin(k * Math.PI) * 1.3; g.quaternion.slerpQuaternions(HOV.q, Bq, k); if (inCar > 0 && inCar < 1) g.rotateY(Math.sin(k * Math.PI) * .5); g.scale.setScalar(Math.exp(Math.log(HOV.s) + (Math.log(C.x) - Math.log(HOV.s)) * k)); board.shadows(inCar < 1); board.lod(inCar === 1 && cam.position.distanceTo(A) > 3.4); g.visible = inCar < 1 || car.opened > .02 || car.ghost > .02;
    if (sel) { halo.position.copy(sel.o.position); halo.rotation.copy(sel.o.rotation); const bx = sel.hb ??= (() => { const o = sel.o, p = o.position.clone(), r = o.rotation.clone(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); const par = o.parent; par.remove(o); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); par.add(o); o.position.copy(p); o.rotation.copy(r); return { s: b.getSize(V3(0, 0, 0)).addScalar(.9), c: b.getCenter(V3(0, 0, 0)) }; })(); halo.scale.copy(bx.s); halo.position.add(bx.c.clone().applyEuler(sel.o.rotation)); glowM.opacity = selT = Math.max(0, selT - dt * .6); halo.visible = selT > .01; }
  }
  let vo = { x: 34, y: 34 }, prev = performance.now(), sprayT = 0, slowN = 0; const focus = V3(0, 0, 0), wp = V3(0, 0, 0), wv = V3(0, 0, 0);
  function frame(now, forced, draw = true) {
    const real = forced ?? Math.min((now - prev) / 1000, .1); prev = now; if (forced === undefined && document.hidden) return;
    let want = 1; if (sim.frozen) { if (sim.kickAge < 112) want = .05; else if (cmp) { if (!dropped && !sim.coil) { dropped = true; snd.slam(); log('The watchdog cut the relays.', 'warn'); } } else { want = .3; if (!dropped) { dropped = true; snd.slam(); log('The watchdog cut the relays.', 'warn'); } thaw += real; if (thaw > 2.4) sim.frozen = false; } } slow += (want - slow) * Math.min(1, real * (want < slow ? 20 : 4)); const dt = real * slow;
    if (film) { const f = film; f.t += real; let s = f.shots[f.i]; if (f.t >= s.d) { if (f.i === 6) { if (!post.job) post.melt(() => { if (film === f) nextShot(); }); } else nextShot(); } if (film) { s = film.shots[film.i]; s.tick?.(clamp(film.t / s.d, 0, 1)); const r = film.t; if (film.cap && !film.said && r > .45) { film.said = true; $('cap1').textContent = film.cap[0]; $('cap2').textContent = film.cap[1]; $('cap').classList.add('on'); } if (film.said && r > s.d - .5) $('cap').classList.remove('on'); } }
    cmpTick(real); if (talk) { talk.t += real; if (!post.job) talk.s.tick?.(talk.t); } input(real); sim.step(dt * 1000); const c = sim.car, at0 = [c.x, c.z, c.h]; sim.drive(dt); if (world.inside) [c.x, c.z, c.h] = at0; car.g.visible = !world.inside || inCar > 0 || inWant > 0 || !!(film && film.i > 3); if (Math.abs(c.x) > 330 || Math.abs(c.z) > 300) { home(); log('Off the course. Back at the start line.'); }
    car.update(dt, real, sim); car.g.updateMatrixWorld(true); placeBoard(real); board.g.updateMatrixWorld(true); board.update(Math.max(dt, real * .25), sim, inCar > .99 ? 1.35 : 1); camera(real); world.update(dt, cam); snd.drive(film && film.i < 7 ? 0 : c.v, film && film.i < 7 ? 0 : c.thr);
    sprayT += dt * c.v * 2.1; while (sprayT > 1) { sprayT -= 1; if (!world.inside && c.v > 7 && !film?.still) { car.wheelPos(2 + (Math.random() * 2 | 0), wp); wp.y = .08; wp.x += (Math.random() - .5) * .25; const k = Math.min(1.5, c.v / 22); wv.set(Math.cos(c.h) * c.v * .28 + (Math.random() - .5) * 1.8, .9 + Math.random() * 1.3 * k, -Math.sin(c.h) * c.v * .28 + (Math.random() - .5) * 1.8); world.puff(wp, wv, k * (.6 + Math.random() * .6)); } }
    const inB = inCar < .6; if (inB) { focus.lerpVectors(HOV.p, A.set(c.x, 0, c.z), ez(inCar)); const near = film ? film.i > 3 : false; near ? world.aim(A.set(c.x, 0, c.z), 9) : world.aim(focus, inCar ? 8 : 4.4); } else world.aim(focus.set(c.x + Math.cos(c.h) * 1.2, 0, c.z - Math.sin(c.h) * 1.2), view === 'car' && !film ? 5 : 17);
    const wf = world.inside ? .35 : .5; fill.intensity += (wf - fill.intensity) * Math.min(1, real * 3); fill.position.copy(cam.position).add(V3(0, 2.4, 0)); fill.target.position.copy(orb.target); world.refl.value += ((car.g.visible && world.inside ? 1 : 0) - world.refl.value) * Math.min(1, real * 2); post.bloomK = world.inside ? .13 : .26; post.flare = world.inside ? 0 : .5;
     labels(view === 'car' && !tw && !film && car.ghost > .5 && !menu && (!talk || talk.s.labels) && cam.position.distanceTo(orb.target) > 2.1 ? 1 : 0); const clean = document.body.classList.contains('clean'), chrome = clean ? 0 : performance.now() - act < 4200 || menu || forced !== undefined && !self.T.idle ? 1 : 0; document.body.classList.toggle('idle', !chrome); 
    { const o = film || clean ? [0, 0] : talk && !talk.s.ui ? [0, innerWidth < 760 ? 0 : -34] : innerWidth < 760 ? [0, 150] : { board: [ser ? -46 : 34, 34], car: [ser ? -30 : 64, 44], drive: [-50, 40] }[view], e = film ? 1 : Math.min(1, real * 4); vo.x += (o[0] - vo.x) * e; vo.y += (o[1] - vo.y) * e; if (Math.abs(vo.x) + Math.abs(vo.y) > .1) cam.setViewOffset(innerWidth, innerHeight, -vo.x * hud.K, vo.y * hud.K, innerWidth, innerHeight); else if (cam.view) cam.clearViewOffset(); }
    if (!paired && sim.t > 1200) { paired = true; sim.print('Controller connected'); } if (ser && !film && !clean && draw) mon.draw(sim.t, sim.auto, hud.K);
    pad.update(real, sim.pad, sim, !film && !clean && (!talk || !!talk.s.ui) && !((cmp?.done || ser) && innerWidth < 760)); hud.update(real, { sim, view: clean ? '' : view, film: !!film || clean, chrome, msg, menu, talk, cmp, ser, ex: board.st.explode, apart: board.st.target > .5 || board.st.explode > .5 }); if (!draw && !post.job) return;
    renderer.info.reset(); renderer.setViewport(0, 0, innerWidth, innerHeight); if (inCar > 0 || film || cam.position.y < 12) world.mirror(renderer, cam, post.w, post.h); post.render(real, DISC, car.g.matrixWorld);
    hud.draw(renderer); 
    if (forced === undefined && auto && !Q.has('pr')) { slowN = real > .027 ? slowN + 1 : Math.max(0, slowN - .4); if (slowN > 55) { slowN = 0; if (pr > 1) { pr = Math.max(1, pr * .82); size(); } else if (tier) quality(tier - 1, true); } }
  }
  document.body.dataset.view = 'board'; quality(Q.has('q') ? +Q.get('q') : 2, !Q.has('q')); place2(true); const s0 = shot.board(); cam.position.copy(s0.p); orb.target.copy(s0.t); cam.fov = s0.f; cam.lookAt(s0.t); orb.minDistance = .55; orb.maxDistance = 9; orb.maxPolarAngle = 2.2;
  frame(performance.now(), .016); $('load').classList.add('gone'); setTimeout(() => $('load')?.remove(), 1300); setTimeout(() => board.blow(0, .24), 900); if (still) board.st.explode = 0;
  if (Q.has('test')) { self.T = { serSet, mon, compare, talkStart, talkGo, talkStop, pickPart, get talk() { return talk; }, get cmp() { return cmp; }, sim, board, car, cam, orb, go, frame, estop, freeze, keys, pad, hud, renderer, world, post, playFilm, stopFilm, nextCam, scene, fx, get film() { return film; }, run(s, h = .033) { const n = Math.max(1, Math.ceil(s / h)); for (let i = 0; i < n; i++) frame(performance.now(), h, i >= n - 2); } }; return; }
  prev = performance.now(); renderer.setAnimationLoop(() => frame(performance.now()));
}
start().catch(e => { console.error(e); $('loadt').textContent = 'The 3D view could not start: ' + e.message; });
