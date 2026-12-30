// The serial monitor. It shows only what ControllerReaderPCB.ino really prints, at the moment it would print it:
// messages as text, and the voltage lines ("Acc_A:1.980,Brk_A:3.520,...", 20 a second while the controller drives) as a graph.
const SER = [['Acc_A', '#ffa033'], ['Brk_A', '#ff6a61'], ['Steer_A', '#5cc4ff'], ['Steer_B', '#c3b1ff']], SPAN = 8000, GAP = 500, $ = i => document.getElementById(i);
const clock = t => `${t / 60000 | 0}:${(t % 60000 / 1000).toFixed(3).padStart(6, '0')}`, ago = d => d < 1000 ? `${Math.round(d / 10) * 10} ms` : `${(d / 1000).toFixed(1)} s`;
export function buildSerial() {
  const log = $('slog'), cv = $('scv'), c = cv.getContext('2d'), val = SER.map(([n, col]) => { const d = document.createElement('div'), v = document.createElement('b'); d.style.setProperty('--c', col); d.append(n, v); $('sval').append(d); return v; });
  let pts = [], held = [], paused = false, off = 0, lastPlot = -1e9, lastRx = 0, W = 0, H = 0, fade = 0; const set = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } };
  const add = ([t, s]) => { const near = log.scrollHeight - log.scrollTop - log.clientHeight < 30, d = document.createElement('div'), i = document.createElement('i'), p = document.createElement('span'); i.textContent = clock(t); s.split(' ').forEach((w, n) => { const q = document.createElement('u'); q.textContent = w; p.append(n ? ' ' : '', q); }); d.append(i, p); log.append(d); while (log.children.length > 300) log.firstChild.remove(); if (near) log.scrollTop = log.scrollHeight; };
  const plot = ([t, v]) => { if (t - lastPlot > 200 && pts.length) { off += t - lastPlot - GAP; pts.push([lastPlot - off + (t - lastPlot - GAP) + 1, null]); } lastPlot = t; pts.push([t - off, v]); while (pts.length && pts[0][0] < t - off - SPAN - 200) pts.shift(); v.forEach((x, i) => set(val[i], x.toFixed(3))); };
  $('spause').onclick = () => { paused = !paused; $('spause').setAttribute('aria-pressed', paused); if (!paused) { held.forEach(([k, x]) => (k ? plot : add)(x)); held = []; log.scrollTop = log.scrollHeight; } };
  $('sclear').onclick = () => { log.textContent = ''; pts = []; held = []; off = 0; lastPlot = -1e9; val.forEach(v => set(v, '')); };
  return {
    line(t, s) { lastRx = t; paused ? held.push([0, [t, s]]) : add([t, s]); },
    plot(t, v) { lastRx = t; if (!paused) plot([t, v]); else { held.push([1, [t, v]]); if (held.length > 600) held.shift(); } },
    end() { log.scrollTop = log.scrollHeight; },
    draw(now, auto, k) {
      const quiet = now - lastRx, live = auto && quiet < 120; set($('sst'), paused ? 'Paused' : live ? 'Receiving' : `Nothing received for ${ago(quiet)}`); $('sdot').style.opacity = paused ? .3 : live ? .55 + .45 * Math.sin(now * .02) : .3; fade += ((live || paused ? 1 : .42) - fade) * .12;
      const w = cv.clientWidth, h = cv.clientHeight, r = Math.min(3, k * (devicePixelRatio || 1)); if (!w) return; if (W !== (w * r | 0) || H !== (h * r | 0)) { cv.width = W = w * r | 0; cv.height = H = h * r | 0; } c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h);
      const y = v => h - 9 - v / 4.2 * (h - 18), L = 32; c.font = '13px Inter,Arial,sans-serif'; c.textBaseline = 'middle'; c.lineWidth = 1; for (const v of [0, 2, 4]) { c.fillStyle = '#ffffffb8'; c.fillText(v + ' V', 0, y(v)); c.strokeStyle = '#ffffff26'; c.beginPath(); c.moveTo(L, y(v)); c.lineTo(w, y(v)); c.stroke(); }
      if (!pts.length) { c.fillStyle = '#ffffffc4'; c.textAlign = 'center'; c.font = '14px Inter,Arial,sans-serif'; c.fillText('Voltages appear when the controller drives', (w + L) / 2, y(1) + 1); c.textAlign = 'left'; return; }
      const end = pts[pts.length - 1][0], x = t => w - 4 - (end - t) / SPAN * (w - L - 4); c.save(); c.beginPath(); c.rect(L, 0, w - L, h); c.clip(); c.globalAlpha = fade; c.lineWidth = 2; c.lineJoin = 'round';
      SER.forEach(([, col], i) => { c.strokeStyle = c.fillStyle = col; c.beginPath(); let pen = false; for (const [t, v] of pts) { if (!v) { pen = false; continue; } pen ? c.lineTo(x(t), y(v[i])) : c.moveTo(x(t), y(v[i])); pen = true; } c.stroke(); const z = pts[pts.length - 1][1]; if (z) { c.beginPath(); c.arc(w - 4, y(z[i]), 3, 0, 7); c.fill(); } }); c.restore();
    }
  };
}
