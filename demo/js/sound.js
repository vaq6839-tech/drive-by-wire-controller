// All sound is made here, live. Rules: nothing starts abruptly, every note belongs to the film music's chord (A, C, E, G),
// everything goes through the same soft room, and small clicks stay silent.
let ac, out, room, hum, road, on = true, last = 0;
const N = { A2: 110, E3: 164.81, G3: 196, A3: 220, C4: 261.63, E4: 329.63, G4: 392, A4: 440, C5: 523.25, E5: 659.26, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5 }, LEVEL = .7;
export function wake(ctx) {
  if (ac && !ctx) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = ctx instanceof BaseAudioContext ? ctx : new AudioContext(); } catch { return; }
  const lim = ac.createDynamicsCompressor(); lim.threshold.value = -16; lim.knee.value = 14; lim.ratio.value = 5; lim.attack.value = .006; lim.release.value = .25; lim.connect(ac.destination);
  out = ac.createGain(); out.gain.value = on ? LEVEL : 0; out.connect(lim);
  // the room: two seconds of fading, darkened echo
  const n = ac.sampleRate * 2.2 | 0, b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n, k = .32 * (1 - t) ** 1.5 + .03; y += ((Math.random() * 2 - 1) - y) * k; d[i] = y * (1 - t) ** 3.2 * Math.min(1, i / (ac.sampleRate * .012)); } }
  const cv = ac.createConvolver(), wet = ac.createGain(); cv.buffer = b; wet.gain.value = .55; room = ac.createGain(); room.connect(cv).connect(wet).connect(out);
  // the electric hum: a few pure tones, slightly apart so they breathe, behind a soft filter
  const lp = ac.createBiquadFilter(), g = ac.createGain(); lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = .3; g.gain.value = 0; lp.connect(g).connect(out);
  hum = { g, lp, o: [[1, .8, -5], [1.003, .09, 5], [2, .26, -4], [3, .10, 3], [6, .018, 0]].map(([r, v, d]) => { const o = ac.createOscillator(), q = ac.createGain(); o.frequency.value = 60 * r; o.detune.value = d; q.gain.value = v; o.connect(q).connect(lp); o.start(); return [o, r]; }) };
  // wind and wet road: soft brown noise, different in each ear
  const m = ac.sampleRate * 5, r = ac.createBuffer(2, m, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = r.getChannelData(c); let y = 0; for (let i = 0; i < m; i++) { y = (y + .035 * (Math.random() * 2 - 1)) / 1.035; d[i] = y * 3; } const f = 2400; for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[m - f + i] * (1 - k); } }
  const src = ac.createBufferSource(), rl = ac.createBiquadFilter(), rg = ac.createGain(); src.buffer = r; src.loop = true; src.loopEnd = (m - 2400) / ac.sampleRate; rl.type = 'lowpass'; rl.frequency.value = 400; rg.gain.value = 0; const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 130; src.connect(hp).connect(rl).connect(rg).connect(out); src.start(); road = { rl, rg };
  if (typeof document !== 'undefined' && !ctx) document.addEventListener('visibilitychange', level);
}
const level = () => { if (ac) out.gain.setTargetAtTime(on && !document.hidden ? LEVEL : 0, ac.currentTime, .12); };
export function mute(m) { on = !m; level(); }
// one glassy note: fades in, rings, fades out
function note(f, { at = 0, vol = .1, rise = .014, ring = .5, pan = 0, wet = .8, dark = 2200 } = {}) {
  if (!ac) return; const t = ac.currentTime + at + .005, g = ac.createGain(), l = ac.createBiquadFilter(), p = ac.createStereoPanner(); l.type = 'lowpass'; l.frequency.value = dark; p.pan.value = pan; l.connect(g).connect(p); p.connect(out); const w = ac.createGain(); w.gain.value = wet; p.connect(w).connect(room);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + rise); g.gain.setTargetAtTime(0, t + rise, ring / 3); const end = t + rise + ring * 2.2;
  for (const [r, v] of [[1, 1], [2, .22], [3.01, .05]]) { const o = ac.createOscillator(), q = ac.createGain(); o.frequency.value = f * r; q.gain.value = v; o.connect(q).connect(l); o.start(t); o.stop(end); } setTimeout(() => p.disconnect(), (at + rise + ring * 2.2 + .3) * 1000);
}
// a low, padded thump that you feel more than hear
function thump(vol) { if (!ac) return; const t = ac.currentTime + .005, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(58, t + .18); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.setTargetAtTime(0, t + .03, .085); o.connect(g); g.connect(out); g.connect(room); o.start(t); o.stop(t + .8); }
// taking control climbs three notes, one per relay; giving it back falls
export const relay = (up, i = 0) => { const f = up ? [N.G4, N.C5, N.E5][i] : [N.E5, N.C5, N.G4][i]; note(f, { at: i * .075, vol: up ? .12 : .10, rise: .012, ring: .42, pan: (i - 1) * .35 }); if (!i) thump(up ? .10 : .08); };
export const slam = () => { thump(.42); note(N.A2, { vol: .16, rise: .02, ring: .7, dark: 700 }); note(N.E3, { vol: .08, rise: .03, ring: .7, dark: 800 }); };
export const reset = () => { note(N.G4, { vol: .07, rise: .02, ring: .4 }); note(N.C5, { at: .10, vol: .07, rise: .02, ring: .6 }); };
export const ice = () => { note(N.E5, { vol: .055, rise: .05, ring: 1.3, pan: -.3, dark: 1800 }); note(N.A5, { at: .05, vol: .035, rise: .07, ring: 1.5, pan: .3, dark: 1800 }); };
export const nope = () => { note(N.A3, { vol: .10, rise: .02, ring: .2, dark: 900 }); note(N.G3, { at: .13, vol: .10, rise: .02, ring: .3, dark: 900 }); };
export const button = () => { };
// parts landing: tiny drops of glass, never two at once
export const tick = h => { if (!ac || ac.currentTime - last < .055) return; last = ac.currentTime; const s = [N.A4, N.C5, N.E5, N.G5, N.A5, N.C6, N.E6]; note(s[Math.min(6, Math.max(0, h * 5 + Math.random() * 2 | 0))], { vol: .022, rise: .008, ring: .22, pan: Math.random() * 1.2 - .6, dark: 1900 }); };
// changing place or lifting the parts: a chord that swells and melts away
let sw = -9;
export const whoosh = () => { if (!ac || ac.currentTime - sw < .5) return; sw = ac.currentTime; [[N.A3, -.4], [N.E4, .4], [N.G4, -.2], [N.C5, .2]].forEach(([f, pan], i) => note(f, { at: i * .05, vol: .031 - i * .004, rise: .42, ring: .95, pan, wet: 1.1, dark: 1300 })); };
export function drive(v, thr) {
  if (!ac) return; const t = ac.currentTime, f = 62 + Math.min(v, 50) * 2.3, go = v > .15 ? 1 : 0;
  hum.o.forEach(([o, r]) => o.frequency.setTargetAtTime(f * r, t, .22)); hum.lp.frequency.setTargetAtTime(260 + v * 9 + thr * 260, t, .35);
  const a = go * (.020 + Math.min(v, 34) * .0010 + thr * .022); hum.g.gain.setTargetAtTime(a, t, a > hum.a ? .45 : .6); hum.a = a;
  road.rg.gain.setTargetAtTime(Math.min(v / 38, 1) ** 1.5 * .20, t, .4); road.rl.frequency.setTargetAtTime(280 + v * 16, t, .4);
}

// film score: slow chords, a soft pulse and low hits, all synthesised
let sc = null;
export function score(play) {
  if (sc) { const o = sc; sc = null; clearInterval(o.id); o.g.gain.setTargetAtTime(0, ac.currentTime, .7); setTimeout(() => o.g.disconnect(), 4000); } if (!play || !ac) return;
  const g = ac.createGain(), lp = ac.createBiquadFilter(), dl = ac.createDelay(1), fb = ac.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(.57, ac.currentTime, 1.2); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = .6; lp.frequency.linearRampToValueAtTime(2600, ac.currentTime + 34); dl.delayTime.value = .41; fb.gain.value = .42; lp.connect(g); lp.connect(dl); dl.connect(fb).connect(dl); dl.connect(g); g.connect(out);
  const C = [[45, 57, 60, 64, 71], [41, 53, 60, 64, 69], [48, 55, 60, 67, 71], [43, 55, 59, 62, 69]], hz = m => 440 * 2 ** ((m - 69) / 12); let bar = 0, next = ac.currentTime + .05; const BL = 3.6;
  const note = (f, t, d, v, ty) => { for (const k of [-4, 4]) { const o = ac.createOscillator(), q = ac.createGain(); o.type = ty; o.frequency.value = f; o.detune.value = k; q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(v, t + d * .3); q.gain.linearRampToValueAtTime(0, t + d); o.connect(q).connect(lp); o.start(t); o.stop(t + d + .05); } };
  const tickf = () => { while (next < ac.currentTime + 1) { const c = C[bar % 4]; c.forEach((m, i) => note(hz(m), next, BL * 1.25, i ? .035 : .075, i ? 'sawtooth' : 'triangle')); if (bar > 1) for (let i = 0; i < 12; i++) { const t = next + i * BL / 12, o = ac.createOscillator(), q = ac.createGain(); o.type = 'triangle'; o.frequency.value = hz(c[1 + i % 4] + 12); q.gain.setValueAtTime(.055, t); q.gain.exponentialRampToValueAtTime(.0005, t + .28); o.connect(q).connect(lp); o.start(t); o.stop(t + .3); } if (bar > 0) { const o = ac.createOscillator(), q = ac.createGain(); o.frequency.setValueAtTime(92, next); o.frequency.exponentialRampToValueAtTime(34, next + .5); q.gain.setValueAtTime(.55, next); q.gain.exponentialRampToValueAtTime(.001, next + 1.1); o.connect(q).connect(g); o.start(next); o.stop(next + 1.2); } next += BL; bar++; } }; tickf(); sc = { g, id: setInterval(tickf, 300) };
}
