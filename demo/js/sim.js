// The same rules as ControllerReaderPCB.ino, plus the board's hardware around it.
// Times are in milliseconds, voltages in millivolts.
export const CH = [
  { id: 'ACC_A', idle: 430, max: 1980 }, { id: 'ACC_B', idle: 790, max: 3900 },
  { id: 'BRK_A', idle: 3520, max: 2090 }, { id: 'BRK_B', idle: 1530, max: 3000 },
  { id: 'STR_A', idle: 2500, left: 1110, right: 4095 }, { id: 'STR_B', idle: 2570, left: 4000, right: 1110 }
];
const mix = (a, b, f) => Math.round(a + (b - a) * f);
const pedal = (c, f) => mix(CH[c].idle, CH[c].max, f);
const steer = (c, d) => d < 0 ? CH[c].left : d > 0 ? CH[c].right : CH[c].idle;

export class Sim {
  constructor(emit) {
    this.emit = emit; this.t = 0; this.acc = 0;
    this.pad = { rt: 0, lt: 0, d: 0, rb: false };
    this.estop = true;               // loop closed
    this.wdog = true;                // false only in the comparison: a board with no watchdog chip
    this.frozen = false; this.lastKick = 0; this.lastLoop = 0; this.coilSince = 0;
    this.auto = false; this.lastRb = false;
    this.gpio = [0, 0, 0]; this.relay = [0, 0, 0]; this.relayAt = [0, 0, 0];
    this.dac = CH.map(c => c.idle); this.sens = CH.map(c => c.idle); this.ecu = CH.map(c => c.idle);
    this.driver = 0; this.manualFor = 0;
    this.car = { x: 0, z: 0, h: 0, v: 0, st: 0, a: 0, thr: 0, brk: 0, dir: 0 };
  }
  get kickAge() { return this.t - this.lastKick; }
  get coil() { return this.estop && (this.kickAge < 100 || !this.wdog); }
  log(m, k) { this.emit('log', m, k); }
  // the firmware's own Serial output, word for word
  print(s) { this.emit('serial', this.t, s); }
  goManual(why) {
    this.gpio = [0, 0, 0];
    if (this.auto) {
      this.log('Back on the real pedals: ' + why + '.', 'warn');
      this.print('MANUAL: ' + (this.t - this.lastLoop > 80 ? 'firmware stalled' : why === 'relay power was cut' ? 'E-stop or watchdog opened relay power' : 'driver request'));
    }
    this.auto = false; this.dac = CH.map(c => c.idle);
  }
  engage() {
    const p = this.pad;
    const no = !this.coilSince || this.t - this.coilSince < 20 ? 'the E-stop is open or the watchdog is not running'
      : p.rt > .02 || p.lt > .02 ? 'release both triggers first' : '';
    if (no) { this.print('REFUSED: ' + (no === 'release both triggers first' ? no : 'E-stop open or watchdog not running')); this.log('Not yet: ' + no + '.', 'warn'); this.emit('refused'); return; }
    this.dac = CH.map(c => c.idle); this.gpio = [1, 1, 1]; this.auto = true; this.lastPlot = 0; this.print('AUTONOMOUS'); this.log('Relays switched. The controller has the car.', 'ok');
  }
  loop() {
    if (this.t - this.lastLoop > 80) this.goManual('the firmware had stalled');
    this.lastLoop = this.t; this.lastKick = this.t;
    if (this.coil) { if (!this.coilSince) this.coilSince = this.t; }
    else { this.coilSince = 0; if (this.auto) this.goManual('relay power was cut'); }
    const p = this.pad;
    if (p.rb && !this.lastRb) this.auto ? this.goManual('you pressed RB') : this.engage();
    this.lastRb = p.rb;
    if (!this.auto) return;
    const gas = p.lt > .04 ? 0 : p.rt;
    this.dac = [pedal(0, gas), pedal(1, gas), pedal(2, p.lt), pedal(3, p.lt), steer(4, p.d), steer(5, p.d)];
    if (this.t - this.lastPlot >= 50) { this.lastPlot = this.t; this.emit('plot', this.t, [0, 2, 4, 5].map(i => this.dac[i] / 1000)); }
  }
  step(ms) {
    this.acc += Math.min(ms, 100);
    while (this.acc >= 2) {
      this.acc -= 2; this.t += 2;
      if (!this.frozen && this.t % 10 === 0) this.loop();
      for (let i = 0; i < 3; i++) {
        const want = this.coil && this.gpio[i] ? 1 : 0;
        if (want === this.relay[i]) this.relayAt[i] = this.t;
        else if (this.t - this.relayAt[i] >= 2 + i) { this.relay[i] = want; this.emit('relay', i, want); }
      }
      this.sens = [CH[0].idle, CH[1].idle, pedal(2, this.driver), pedal(3, this.driver), CH[4].idle, CH[5].idle];
      this.ecu = this.ecu.map((_, i) => this.relay[i >> 1] ? this.dac[i] : this.sens[i]);
    }
  }
  // The car computer reads the six wires, then the car moves.
  drive(dt) {
    const c = this.car, e = this.ecu, f = (i) => Math.max(0, Math.min(1, (e[i] - CH[i].idle) / (CH[i].max - CH[i].idle)));
    c.thr += (f(0) - c.thr) * Math.min(1, dt * 7); c.brk += (f(2) - c.brk) * Math.min(1, dt * 12);
    c.dir = e[4] < 2300 ? -1 : e[4] > 2700 ? 1 : 0;
    const on = this.relay[0] || this.relay[1];
    this.manualFor = on ? 0 : this.manualFor + dt;
    const pressing = on ? this.frozen && !this.wdog && this.kickAge > 550 : this.manualFor > .45;
    this.driver += ((pressing && c.v > .05 ? .62 : 0) - this.driver) * Math.min(1, dt * 6);
    let a = c.thr * 6.2 * Math.max(0, 1 - c.v / 48) - c.brk * 9.5 - .0011 * c.v * c.v - (c.v > .02 ? .22 : 0);
    let v = c.v + a * dt; if (v < 0 || (c.brk > .1 && v < .05)) { v = 0; a = 0; }
    c.a += (a - c.a) * Math.min(1, dt * 8); c.v = v;
    const lim = Math.min(.52, Math.atan(2.75 * 6.2 / Math.max(v * v, 1)));
    c.st += (c.dir * lim - c.st) * Math.min(1, dt * (c.dir ? 2.6 : 4.2));
    c.yaw = v * Math.tan(c.st) / 2.75; c.h -= c.yaw * dt;
    c.x += Math.cos(c.h) * v * dt; c.z -= Math.sin(c.h) * v * dt;
  }
}
