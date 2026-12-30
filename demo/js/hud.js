import * as THREE from 'three';
// The interface is one material: clear frosted glass. The panels are drawn here, in the 3D engine, so they blur and bend the
// live scene behind them like a lens. The words, numbers and buttons on top are ordinary HTML, moved by the same springs.
const $ = i => document.getElementById(i), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), C = { gas: '#ffa033', brake: '#ff5b52', steer: '#5cc4ff' }, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FS = body => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, u: { value: null }, px: { value: new THREE.Vector2() }, f: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D t,u;uniform vec2 px;uniform float f;' + body });
// a spring that settles in about a third of a second with a touch of overshoot
export class Spring { constructor(x = 0, k = 210, d = 23) { Object.assign(this, { x, v: 0, t: x, k, d }); } step(dt) { if (still) { this.x = this.t; this.v = 0; return this.x; } for (let n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; n--;) { this.v += ((this.t - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h; } if (Math.abs(this.t - this.x) < .0005 && Math.abs(this.v) < .0005) { this.x = this.t; this.v = 0; } return this.x; } set(x) { this.x = this.t = x; this.v = 0; } }

export function buildHud() {
  // ---------- glass
  const quad = new THREE.PlaneGeometry(1, 1), full = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), fs = new THREE.Scene(), oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), gs = new THREE.Scene(), gc = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1); full.frustumCulled = false; fs.add(full);
  const down = FS('void main(){vec3 c=texture2D(t,v).rgb*4.;for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=texture2D(t,v+o*px).rgb;}c/=8.;gl_FragColor=vec4(f>.5?c*c:c,1.);}'), up = FS('void main(){vec3 c=vec3(0.);c+=texture2D(t,v+vec2(-2.,0.)*px).rgb+texture2D(t,v+vec2(2.,0.)*px).rgb+texture2D(t,v+vec2(0.,2.)*px).rgb+texture2D(t,v+vec2(0.,-2.)*px).rgb;c+=2.*(texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb);gl_FragColor=vec4(c/12.,1.);}');
  let copy = null, lv = [], W = 1440, H = 810, K = 1, nar = false; const shared = { raw: { value: null }, mid: { value: null }, soft: { value: null }, S: { value: new THREE.Vector2(1, 1) }, sun: { value: new THREE.Vector2(.6, -.8) }, one: { value: 1 } };
  const glassM = map => new THREE.ShaderMaterial({ defines: map ? { SHAPE: 1 } : {},
    side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, uniforms: { ...shared, c: { value: new THREE.Vector2() }, h: { value: new THREE.Vector2() }, r: { value: 1 }, o: { value: 0 }, tint: { value: new THREE.Vector4(1, .16, .12, 0) }, gl: { value: new THREE.Vector4() }, map: { value: map || null }, mu: { value: new THREE.Vector3(1, 1, 1) }, rot: { value: 0 }, shk: { value: .3 }, lift: { value: 0 } },
    vertexShader: 'varying vec2 p;uniform vec2 c,h;void main(){p=position.xy*(h*2.+120.);gl_Position=projectionMatrix*viewMatrix*vec4(p+c,0.,1.);}',
    fragmentShader: `varying vec2 p;uniform vec2 c,h,S,sun;uniform float r,o,one;uniform float shk,lift;uniform vec4 tint,gl;uniform sampler2D raw,mid,soft;
      uniform sampler2D map;uniform vec3 mu;uniform float rot;
      #ifdef SHAPE
      float sd(vec2 q){float k=cos(rot),s=sin(rot);q=vec2(q.x*k+q.y*s,q.y*k-q.x*s)/mu.z;return texture2D(map,q/mu.xy+.5).r*mu.z;}
      #else
      float sd(vec2 q){float n=r>min(h.x,h.y)-1.?2.:2.5;q=abs(q)-h+r;vec2 m=max(q,0.);return pow(pow(m.x,n)+pow(m.y,n)+1e-6,1./n)+min(max(q.x,q.y),0.)-r;}
      #endif
      vec2 at(vec2 q){vec2 s=(c+q)/S;return vec2(s.x,1.-s.y);}
      vec3 look(vec2 q,float e){vec2 s=at(q);vec3 a=sqrt(texture2D(soft,s).rgb),b=sqrt(texture2D(mid,s).rgb),k=texture2D(raw,s).rgb;return mix(mix(a,b,smoothstep(.1,.6,e)),k,smoothstep(.55,1.,e)*.75);}
      void main(){float d=sd(p),cov=smoothstep(.6*one,-.6*one,d);float sh=shk*pow(smoothstep(lift>0.?15.:44.,lift>0.?-8.:-20.,sd(p-vec2(0.,lift>0.?5.:12.))),1.6)*(1.-cov);if(cov+sh<.003)discard;
        vec2 n=normalize(vec2(sd(p+vec2(.5,0.))-sd(p-vec2(.5,0.)),sd(p+vec2(0.,.5))-sd(p-vec2(0.,.5)))+1e-5);
        
      #ifdef SHAPE
      float T=15.*mu.z;
      #else
      float T=min(19.,min(h.x,h.y)*.62);
      #endif
      float e=clamp(1.+d/T,0.,1.),bend=(1.-sqrt(max(0.,1.-e*e)))*o;vec2 off=-n*bend*34.;
        vec3 x=vec3(look(p+off*.90,e).r,look(p+off,e).g,look(p+off*1.10,e).b);float L=dot(sqrt(texture2D(soft,at(p)).rgb),vec3(.3,.59,.11));x=mix(vec3(dot(x,vec3(.3,.59,.11))),x,1.32);
        x=mix(x,vec3(.075,.072,.088),mix(.24,.60,smoothstep(.28,.86,L))*(1.-.35*e*e));x+=lift*(1.-smoothstep(-h.y,h.y,p.y));x+=.045*(1.-smoothstep(-h.y,h.y*.4,p.y));
        x=mix(x,tint.rgb*(.86+.18*smoothstep(h.y,-h.y,p.y)),tint.a);x+=gl.w*gl.z*vec3(1.,.98,.95)*exp(-dot(p-gl.xy,p-gl.xy)/7000.);
        float a=dot(n,sun),line=smoothstep(1.15,.25,abs(d+.75));x+=line*(.10+.66*pow(abs(a),3.2)*(a>0.?1.:.55));x+=exp(d*.22)*.13*pow(max(a,0.),1.5);
        x+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5)/170.;float A=cov*o;gl_FragColor=vec4(clamp(x,0.,1.)*A,A+sh*o);}` });
  const panes = []; class Pane { // x, y is the centre in screen pixels; w, h, r are in design units, multiplied by the scale s
    constructor(el, o = {}) { this.el = el; Object.assign(this, o); this.m = new THREE.Mesh(quad, glassM(this.map)); this.m.frustumCulled = false; gs.add(this.m); this.u = this.m.material.uniforms; if (this.low) { this.u.shk.value = .55; this.u.lift.value = .13; } this.q = Object.fromEntries(['x', 'y', 'w', 'h', 'r', 's', 'o', 'p', 'g', 't'].map(k => [k, new Spring(k === 'r' ? 27 : k === 's' ? 1 : 0, k === 'o' ? 190 : k === 'p' ? 420 : 210, k === 'o' ? 27 : k === 'p' ? 24 : 23)])); this.fresh = true; panes.push(this);
      if (el) { el.addEventListener('pointermove', e => { this.mx = e.clientX; this.my = e.clientY; }); el.addEventListener('pointerenter', () => { this.over = true; }); el.addEventListener('pointerleave', () => { this.over = this.dn = false; }); el.addEventListener('pointerdown', e => { this.dn = true; this.mx = e.clientX; this.my = e.clientY; }); addEventListener('pointerup', () => { this.dn = false; }); } }
    to(t, now) { for (const k in t) if (now || this.fresh && k !== 'o') this.q[k].set(t[k]); else this.q[k].t = t[k]; this.fresh = false; }
    step(dt) { const q = this.q; q.p.t = this.dn ? 1 : 0; q.g.t = this.dn ? 1 : this.over ? .38 : 0; for (const k in q) q[k].step(dt); const o = clamp(q.o.x, 0, 1), vis = o > .004, s = q.s.x * (1 + q.p.x * .025) * (.9 + .1 * o) * 1, w = Math.max(8, q.w.x), h = Math.max(8, q.h.x), r = Math.min(q.r.x, w / 2, h / 2); this.m.visible = vis; const e = this.el; if (e) { if (e._v !== vis) { e._v = vis; e.style.visibility = vis ? 'visible' : 'hidden'; } if (e._p !== (q.o.t > .5)) { e._p = q.o.t > .5; e.style.pointerEvents = e._p ? 'auto' : 'none'; } if (vis) { e.style.opacity = o; e.style.transform = `translate(${(q.x.x - w * s / 2).toFixed(2)}px,${(q.y.x - h * s / 2).toFixed(2)}px) scale(${s.toFixed(4)})`; if (this.sized) { e.style.width = w + 'px'; e.style.height = h + 'px'; e.style.borderRadius = r + 'px'; } } }
      if (!vis) return; const u = this.u; u.c.value.set(q.x.x, q.y.x); u.h.value.set(w * s / 2, h * s / 2); u.r.value = r * s; if (this.map) { u.mu.value.set(this.units[0], this.units[1], s); u.rot.value = this.rot || 0; } u.o.value = o; u.tint.value.w = clamp(q.t.x, 0, 1); u.gl.value.set((this.mx ?? 0) - q.x.x, (this.my ?? 0) - q.y.x, clamp(q.g.x, 0, 1), .22); } }

  // ---------- content
  const NAV = $('nav'), arc = (r, a, b) => { const P = d => [r * Math.cos(d * Math.PI / 180), r * Math.sin(d * Math.PI / 180)].map(v => v.toFixed(2)).join(' '); return `M${P(a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${P(b)}`; };
  let tk = ''; for (let i = 0; i <= 10; i++) { const a = (140 + 26 * i) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); tk += `M${(c * 75).toFixed(1)} ${(s * 75).toFixed(1)}L${(c * 80).toFixed(1)} ${(s * 80).toFixed(1)}`; }
  const bar = (n, l, mid) => `<div class="bar" id="b-${n}"><p><b>${l}</b><span></span><span></span></p><i class="${mid ? 'mid' : ''}"><u></u></i></div>`;
  $('drv').innerHTML = `<div class="l">${bar('gas', 'Gas')}${bar('brake', 'Brake')}</div><div class="dial"><svg viewBox="-94 -94 188 188" aria-hidden="true"><path d="${arc(86, 140, 400)}" class="trk"/><path d="${arc(86, 140, 400)}" class="val" id="spA" pathLength="100"/><path d="${tk}" class="tk"/></svg><strong id="sp">0</strong><em>km/h</em></div><div class="r">${bar('steer', 'Steering', 1)}<div class="who"><b></b><span></span></div></div>`;
  const LY = [108, 162, 216], SY = ['gas', 'brake', 'steer'], T = (x, y, c, t, e = '') => `<text x="${x}" y="${y}" class="${c}"${e}>${t}</text>`, E = ' text-anchor="end"';
  $('cir').innerHTML = '<div class="who"><b></b><span></span></div><svg width="452" height="250" aria-hidden="true">' + LY.map((y, i) => `<g id="n${i}">${T(28, y + 5, 'k', ['Gas', 'Brake', 'Steering'][i])}${T(152, y - 8, 'a', 'Pedal', E)}${T(152, y + 18, 'b', 'Board', E)}<path class="off pa" d="M164 ${y - 13}h50"/><path class="off pb" d="M164 ${y + 13}h50"/><path class="on in"/><path class="on arm"/><path class="on out" d="M250 ${y}h62"/><path class="flow"/><circle class="pin" cx="214" cy="${y - 13}" r="3.6"/><circle class="pin" cx="214" cy="${y + 13}" r="3.6"/><circle class="piv" cx="250" cy="${y}" r="4"/>${T(374, y + 5, 'v', '', E)}${T(428, y + 5, 'v', '', E)}</g>`).join('') + '</svg>';
  const q$ = (r, s) => r.querySelector(s), bars = SY.map(n => { const e = $('b-' + n); return { e, v: e.querySelectorAll('span'), u: q$(e, 'u'), s: new Spring(0, 260, 26) }; }), lanes = LY.map((y, i) => { const g = $('n' + i); return { g, y, in: q$(g, '.in'), arm: q$(g, '.arm'), flow: q$(g, '.flow'), v: g.querySelectorAll('.v'), s: new Spring(-1, 520, 26), f: 0 }; }), who = [...document.querySelectorAll('.who')], navB = [...NAV.querySelectorAll('button')], thumb = $('thumb'), tx = new Spring(0, 260, 24), tw = new Spring(80, 260, 24), spd = new Spring(0, 90, 19);
  for (const l of lanes) l.g.style.setProperty('--c', C[SY[lanes.indexOf(l)]]); bars.forEach((b, i) => b.e.style.setProperty('--c', C[SY[i]]));
  const P = { nav: new Pane(NAV), menu: new Pane($('mp'), { sized: true }), safe: new Pane($('safe')), main: new Pane($('main'), { sized: true }), fade: new Pane($('fade')), card: new Pane($('card')), wd: new Pane($('wd'), { sized: true }) }, tags = []; Object.assign(P.fade.q.o, { k: 520, d: 46 });
  const txt = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } }, cls = (e, c, v) => { if (e['_' + c] !== v) { e['_' + c] = v; e.classList.toggle(c, v); } }; let S = {}, lx = 0, ly = 0, first = true, hidT = 0;
  const api = {
    get K() { return K; }, Pane, panes: P, card: false,
    tag(el) { const p = new Pane(null); p.el2 = el; tags.push(p); return (x, y, w, h, o) => { p.to({ x: x + w / 2, y: y + h / 2, w, h, r: 15, s: 1 }, true); p.q.o.t = o; p.q.o.x = o; }; },
    layout(w, h) {
      W = w; H = h; nar = w < 760; K = nar ? clamp(w / 1010, .36, 1) : clamp(Math.min(w / 1440, h / 810), .5, 2); document.body.classList.toggle('nar', nar); gc.left = 0; gc.right = w; gc.top = 0; gc.bottom = h; gc.updateProjectionMatrix(); shared.S.value.set(w, h);
      const n = [NAV.offsetWidth, NAV.offsetHeight], f = [$('safe').offsetWidth, $('safe').offsetHeight], g = [$('fade').offsetWidth, $('fade').offsetHeight], kn = nar ? Math.min(1, (w - 20) / n[0]) : K, k2 = nar ? .92 : K, y1 = nar ? 12 + n[1] * kn / 2 : 53 * K, y2 = nar ? y1 + n[1] * kn / 2 + 10 + 25 : y1;
      S = { nav: { x: w / 2, y: y1, w: n[0], h: n[1], r: 27, s: kn }, safe: { x: w - (nar ? 10 : 28 * K) - f[0] * k2 / 2, y: y2, w: f[0], h: f[1], r: 27, s: k2 }, menu: { x: (nar ? 10 : 28 * K) + 27 * k2, y: y2, w: 54, h: 54, r: 27, s: k2 }, fade: { x: nar ? w / 2 : w / 2 + 36 * K, y: nar ? y2 + 60 : h - 53 * K, w: g[0], h: g[1], r: 27, s: nar ? Math.min(.92, (w - 20) / g[0]) : K } };
      const kd = nar ? Math.min(1, (w - 20) / 380) : K, kc = nar ? Math.min(1, (w - 20) / 452) : K; S.drive = { w: nar ? 380 : 704, h: 204, r: 44, s: kd }; S.drive.x = nar ? w / 2 : w / 2 - 50 * K; S.drive.y = h - (nar ? 10 : 26 * K) - 102 * kd; S.cir = { w: 452, h: 250, r: 38, s: kc, x: nar ? w / 2 : 28 * K + 226 * K, y: h - (nar ? 10 : 26 * K) - 125 * kc }; S.floor = nar ? Math.max(204 * kd, 250 * kc) + 22 : 0; first = true;
    },
    get floor() { return S.floor; }, look(x, y) { lx = x; ly = y; },
    update(dt, st) {
      const { sim, view, film, chrome, menu, msg, ex, apart } = st, e = sim.ecu, now = first; first = false; dt = Math.min(dt, .1); const vis = !film && !!view, c = vis && chrome ? 1 : 0, f = (i, a, b) => clamp((e[i] - a) / (b - a), 0, 1), gas = f(0, 430, 1980), brk = f(2, 3520, 2090), str = clamp(e[4] < 2500 ? (e[4] - 2500) / 1390 : (e[4] - 2500) / 1595, -1, 1), on = sim.auto || !!sim.relay[0], val = [gas, brk, str];
      shared.sun.value.set(.62 + lx * .5, -.78 + ly * .25).normalize();
      P.nav.to({ ...S.nav, o: c }, now); P.safe.to({ ...S.safe, o: vis ? 1 : 0, t: !sim.estop ? .66 : $('stop').matches(':hover,:focus-visible') ? .34 : 0 }, now); P.fade.to({ ...S.fade, o: view === 'board' && !(nar && menu) ? c : 0 }, now); P.main.to({ ...(view === 'drive' ? S.drive : S.cir), o: vis ? 1 : 0 }, now);
      { const m = S.menu, b = $('menuBox'), h = menu ? b.offsetHeight + 16 : 54, w = menu ? 300 : 54; P.menu.to({ s: m.s, w, h, r: menu ? 30 : 27, x: m.x + (w - 54) / 2 * m.s, y: m.y + (h - 54) / 2 * m.s + (menu && nar ? 58 : 0), o: c }, now); }
      { const w = $('card').offsetWidth, h = $('card').offsetHeight, k = Math.max(1, K); P.card.to({ x: (nar ? 10 : 28 * K) + w * k / 2, y: (nar ? 190 : 112 * K) + h * k / 2, w, h, r: 26, s: k }, true); P.card.q.o.t = vis && api.card ? 1 : 0; }
      { const s = S.safe, z = $('freeze'), k = s.s, a = sim.frozen && !(!vis && !film); if (a) hidT = 0; const open = { x: film ? W - 230 * K : W / 2, y: film ? H - 200 * K : nar ? 250 : 184 * K, w: 372, h: 148, r: 38, s: nar ? .92 : K, o: 1 }, shut = { x: s.x + s.w * k / 2 - z.offsetWidth * k / 2 - 6 * k, y: s.y, w: z.offsetWidth, h: 42, r: 21, s: k, o: 0 }; if (film && !a) Object.assign(shut, { x: open.x, y: open.y }); if (a && P.wd.q.o.x < .02) P.wd.to({ ...shut }, true); P.wd.to(a ? open : shut); }
      for (const k in P) P[k].step(dt); for (const p of panes) if (!p.el) p.step(tags.includes(p) ? 0 : dt);
      // view switch: the white pill slides and stretches as it moves
      const b = navB.find(b => b.dataset.v === view) || navB[0]; tx.t = b.offsetLeft; tw.t = b.offsetWidth; if (now) { tx.set(tx.t); tw.set(tw.t); } tx.step(dt); tw.step(dt); const z = Math.min(26, Math.abs(tx.v) * .022); thumb.style.width = tw.x + z + 'px'; thumb.style.transform = `translateX(${tx.x - z / 2}px) scaleY(${1 - z * .0035})`;
      cls($('mp'), 'open', !!menu); cls($('main'), 'd', view === 'drive'); cls($('safe'), 'hit', !sim.estop); txt($('stopt'), sim.estop ? 'Stop' : 'Reset'); cls($('freeze'), 'ice', sim.frozen); $('beat').style.opacity = sim.frozen ? .25 : sim.t % 1000 < 480 ? 1 : .35;
      const V = i => (e[i] / 1000).toFixed(2) + ' V', head = on ? 'Controller is driving' : 'Real pedals are driving'; for (const w of who) { txt(w.children[0], head); txt(w.children[1], msg.t); }
      if (P.main.q.o.x > .01) {
        if (view === 'drive') { bars.forEach((b, i) => { const v = b.s; v.t = val[i]; v.step(dt); const x = v.x; b.u.style.transform = i < 2 ? `scaleX(${clamp(x, 0, 1).toFixed(4)})` : `scaleX(${clamp(x, -1, 1).toFixed(4)})`; cls(b.e, 'live', Math.abs(val[i]) > .02); txt(b.v[0], V(i * 2)); txt(b.v[1], V(i * 2 + 1)); }); spd.t = sim.car.v * 3.6; spd.step(dt); const k = clamp(spd.x / 200, 0, 1) * 100; $('spA').style.strokeDasharray = k.toFixed(2) + ' 200'; $('spA').style.opacity = k > .15 ? 1 : 0; txt($('sp'), String(Math.max(0, Math.round(spd.x)))); }
        else lanes.forEach((l, i) => { const r = sim.relay[i]; l.s.t = r ? 1 : -1; l.s.step(dt); const x = l.s.x, y = l.y, s = r ? 13 : -13, live = Math.abs(val[i]) > .02, dx = 36, py = clamp(x, -1.15, 1.15) * 13; l.in.setAttribute('d', `M164 ${y + s}h50`); l.arm.setAttribute('d', `M250 ${y}L${250 - dx} ${(y + py).toFixed(2)}`); l.flow.setAttribute('d', `M164 ${y + s}h50L250 ${y}h62`); l.f -= dt * (16 + 70 * Math.abs(val[i])); l.flow.style.strokeDashoffset = (l.f % 26).toFixed(1); cls(l.g, 'live', live); cls(l.g, 'brd', !!r); txt(l.v[0], V(i * 2)); txt(l.v[1], V(i * 2 + 1)); });
      }
      const x = $('ex'); if (document.activeElement !== x || !x._d) { x.value = ex * 100; } x.style.setProperty('--v', x.value + '%'); txt($('blow'), apart ? 'Put it back' : 'Blow it apart');
      if (P.wd.q.o.x > .01 && sim.frozen) { const a = Math.min(sim.kickAge, 100), cut = !sim.coil; txt($('wdn'), String(Math.round(a))); $('wdb').style.transform = `scaleX(${a / 100})`; txt($('wdh'), cut ? 'Relays cut' : 'Chip frozen'); txt($('wdt'), cut ? 'The real pedals are back in control.' : 'The pulses have stopped. The watchdog cuts in at 100 ms.'); }
    },
    draw(r) { // copy the finished picture, blur it, then draw the glass over it
      if (!panes.some(p => p.m.visible)) return; const w = r.domElement.width, h = r.domElement.height, ac = r.autoClear;
      if (!copy || copy.image.width !== w || copy.image.height !== h) { copy?.dispose(); lv.forEach(l => l.dispose()); copy = new THREE.FramebufferTexture(w, h); copy.minFilter = copy.magFilter = THREE.LinearFilter; copy.generateMipmaps = false; lv = []; const base = Math.max(1, h / 810); let a = w / base / 2, b = h / base / 2; for (let i = 0; i < 5; i++) { lv.push(new THREE.WebGLRenderTarget(Math.max(4, a | 0), Math.max(4, b | 0), { type: THREE.HalfFloatType, depthBuffer: false })); a /= 2; b /= 2; } for (let i = 0; i < 3; i++) lv.push(new THREE.WebGLRenderTarget(lv[3 - i].width, lv[3 - i].height, { type: THREE.HalfFloatType, depthBuffer: false })); }
      r.setRenderTarget(null); r.copyFramebufferToTexture(copy); r.autoClear = false; const pass = (m, src, sw, sh, dst, f = 0) => { m.uniforms.t.value = src; m.uniforms.px.value.set(1 / sw, 1 / sh); m.uniforms.f.value = f; full.material = m; r.setRenderTarget(dst); r.render(fs, oc); };
      pass(down, copy, w, h, lv[0], 1); for (let i = 1; i < 5; i++) pass(down, lv[i - 1].texture, lv[i - 1].width, lv[i - 1].height, lv[i]); let s = lv[4]; for (let i = 5; i < 8; i++) { pass(up, s.texture, s.width * 2, s.height * 2, lv[i]); s = lv[i]; }
      shared.raw.value = copy; shared.mid.value = lv[1].texture; shared.soft.value = lv[7].texture; shared.one.value = W / w; r.setRenderTarget(null); r.setViewport(0, 0, W, H); r.render(gs, gc); r.autoClear = ac;
    }
  };
  $('ex').addEventListener('pointerdown', () => { $('ex')._d = true; }); $('ex').addEventListener('pointerup', () => { $('ex')._d = false; $('ex').blur(); }); $('ex').addEventListener('blur', () => { $('ex')._d = false; }); $('ex').addEventListener('keydown', () => { $('ex')._d = true; });
  return api;
}
