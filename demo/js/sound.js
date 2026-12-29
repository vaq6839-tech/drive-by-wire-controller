let ac, out, motor, wind, on = true;
export function wake() {
  if (ac) { ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  out = ac.createGain(); out.gain.value = on ? .8 : 0; out.connect(ac.destination);
  const g = ac.createGain(), lp = ac.createBiquadFilter(); g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 500; lp.connect(g).connect(out);
  const o = [1, 1.503, 2.01].map((r, i) => { const x = ac.createOscillator(); x.type = i ? 'triangle' : 'sawtooth'; const q = ac.createGain(); q.gain.value = [.5, .35, .2][i]; x.connect(q).connect(lp); x.start(); return [x, r]; });
  motor = { g, lp, o };
  const n = ac.createBufferSource(); n.buffer = noise(2); n.loop = true; const bp = ac.createBiquadFilter(), ng = ac.createGain(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = .4; ng.gain.value = 0; n.connect(bp).connect(ng).connect(out); n.start(); wind = { bp, ng };
}
function noise(s) { const b = ac.createBuffer(1, ac.sampleRate * s, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
export function mute(m) { on = !m; if (ac) out.gain.setTargetAtTime(on ? .8 : 0, ac.currentTime, .03); }
function burst(freq, q, dur, vol, when = 0) {
  if (!ac) return; const t = ac.currentTime + when, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise(dur + .02); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + dur); s.connect(f).connect(g).connect(out); s.start(t);
}
function tone(f0, f1, dur, vol, type = 'sine') {
  if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
export const relay = (up) => { burst(up ? 3400 : 2500, 5, .035, .9); burst(up ? 5200 : 4100, 8, .02, .5, .006); tone(up ? 420 : 300, 120, .05, .3); };
export const tick = (h) => { burst(2600 + h * 2600, 9, .03, .28); tone(700 + h * 900, 380 + h * 300, .045, .09); };
export const slam = () => { tone(150, 46, .22, .9); burst(900, 1, .09, .7); };
export const button = () => { burst(1900, 4, .025, .3); };
export const whoosh = () => { if (!ac) return; burst(420, .6, .7, .28); };
export const nope = () => { tone(220, 170, .13, .22, 'square'); };
export function drive(v, thr) {
  if (!ac) return; const t = ac.currentTime, f = 46 + v * 9.5;
  motor.o.forEach(([o, r]) => o.frequency.setTargetAtTime(f * r, t, .05)); motor.lp.frequency.setTargetAtTime(260 + thr * 1500 + v * 26, t, .06);
  motor.g.gain.setTargetAtTime(v < .1 && thr < .02 ? 0 : .035 + thr * .12 + Math.min(v, 30) * .0014, t, .08);
  wind.ng.gain.setTargetAtTime(Math.min(v / 40, 1) ** 2 * .32, t, .1); wind.bp.frequency.setTargetAtTime(350 + v * 22, t, .1);
}
