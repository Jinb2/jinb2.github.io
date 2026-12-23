// Full Court: the game simulation. No rendering, no network. The host runs it at 60 steps a second.
// Units are metres and seconds. Team 0 attacks +x, team 1 attacks -x. y is up.
export const HL = 14.325, HW = 7.62, RIMX = 12.73, RIMY = 3.05, RIMR = 0.2286, BR = 0.12, DT = 1 / 60, G = 9.81;
export const BOARDX = RIMX + RIMR + 0.15;
export const ACT = { FREE: 0, SHOT: 1, LAYUP: 2, DUNK: 3, PASS: 4, JUMP: 5, STEAL: 6, MOVE: 7, STUN: 8, FOLLOW: 9 };
const A = ACT, { hypot, abs, min, max, sin, cos, atan2, PI, random: rnd, sign } = Math;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
// Dribble moves: crossover, step-back, spin, hesitation, behind the back, between the legs
export const MOVE_T = [0.3, 0.32, 0.55, 0.45, 0.38, 0.32];
export const STYLE = { JUMPER: 0, FADE: 1, FLOATER: 2, HOOK: 3 };
const FOUL_ARM = 0.3, FOUL_BODY = 0.2; // how often contact on a shot gets called
export const wrap = a => { a = (a + PI) % (2 * PI); return (a < 0 ? a + 2 * PI : a) - PI; };

// spd, mid, thr (three), fin (layup), dnk, pas, stl, blk, reb, hnd (handles); all 0 to 99
export const BUILDS = {
  shooter:   { label: 'Sharpshooter', h: 1.96, spd: 80, mid: 88, thr: 93, fin: 70, dnk: 50, pas: 72, stl: 60, blk: 35, reb: 45, hnd: 76 },
  slasher:   { label: 'Slasher',      h: 1.99, spd: 92, mid: 72, thr: 68, fin: 93, dnk: 95, pas: 68, stl: 66, blk: 50, reb: 55, hnd: 82 },
  playmaker: { label: 'Playmaker',    h: 1.90, spd: 93, mid: 80, thr: 80, fin: 80, dnk: 40, pas: 95, stl: 72, blk: 28, reb: 40, hnd: 96 },
  lockdown:  { label: 'Lockdown',     h: 2.01, spd: 87, mid: 70, thr: 76, fin: 74, dnk: 72, pas: 66, stl: 94, blk: 76, reb: 66, hnd: 66 },
  big:       { label: 'Rim protector',h: 2.11, spd: 74, mid: 68, thr: 50, fin: 88, dnk: 93, pas: 60, stl: 42, blk: 94, reb: 95, hnd: 48 },
};
// One special ability per build. Good plays fill the bar; it then lasts POWER_T seconds.
export const POWER_T = 10;
const ABILITY = {
  shooter: ['Heat Check', 'A much bigger green window, and defenders bother you half as much.'],
  slasher: ['Takeoff', 'More speed, and you can dunk from the free-throw line.'],
  playmaker: ['Ankle Breaker', 'Dribble moves freeze defenders, and nobody can pick off your passes.'],
  lockdown: ['Clamps', 'Faster feet, quicker hands and tougher contests.'],
  big: ['Eraser', 'Jump higher and swat almost anything you reach.'],
};
for (const k in BUILDS) Object.assign(BUILDS[k], { k, ab: ABILITY[k] });
export const hot = (p, k) => p.pon > 0 && p.at_.k === k;
export const POS = ['PG', 'SG', 'SF', 'PF', 'C'];
const CPU = [
  { h: 1.89, spd: 86, mid: 76, thr: 77, fin: 74, dnk: 35, pas: 86, stl: 66, blk: 25, reb: 38, hnd: 85 },
  { h: 1.96, spd: 83, mid: 78, thr: 82, fin: 74, dnk: 62, pas: 72, stl: 62, blk: 35, reb: 45, hnd: 76 },
  { h: 2.01, spd: 82, mid: 75, thr: 75, fin: 80, dnk: 82, pas: 70, stl: 62, blk: 50, reb: 60, hnd: 72 },
  { h: 2.06, spd: 77, mid: 70, thr: 68, fin: 80, dnk: 84, pas: 62, stl: 48, blk: 68, reb: 78, hnd: 58 },
  { h: 2.12, spd: 71, mid: 62, thr: 42, fin: 84, dnk: 90, pas: 58, stl: 40, blk: 84, reb: 90, hnd: 42 },
];
export const TEAMS = [
  { name: 'Harbor Tide', short: 'HBR', main: '#0b4f6c', alt: '#f4f1de', num: '#ffd166' },
  { name: 'Summit Blaze', short: 'SUM', main: '#f4f4f0', alt: '#c1272d', num: '#c1272d' },
];
const NAMES = [['M. Okafor', 'D. Reyes', 'T. Lindqvist', 'J. Baptiste', 'K. Mensah'], ['R. Castellan', 'A. Whitlock', 'S. Dragomir', 'E. Fontaine', 'B. Adeyemi']];
const NUMS = [[3, 11, 24, 32, 50], [1, 8, 23, 34, 55]];
export const noInput = () => ({ mx: 0, mz: 0, spr: 0, sh: 0, d: 0, shn: 0, ps: 0, st: 0, mv: 0, cs: 0, rh: 0, kd: 0, lb: 0, ab: 0, bp: 0, ip: 0, it: 0, hu: 0, tc: 0, dm: 0, dx: 0, dz: 0 });  // kd: which finish was asked for. 0 picks one, 1 layup, 2 dunk, 3 floater, 4 euro step
export const hoopX = team => team === 0 ? RIMX : -RIMX;            // the hoop a team attacks

// How long a jump shot takes to reach its ideal release, and how wide the green window is.
export const idealT = p => p.sk === 2 ? 0.44 : p.sk === 3 ? 0.52 : 0.62 - (p.at_.mid + p.at_.thr) / 2 * 0.0012;
export const is3 = (x, z, team) => { const u = abs(x - hoopX(team)); return abs(z) >= 6.7 || (hypot(u, z) >= 7.24); };
// Shot styles, adapted from Basketball Legends by Carter K (MIT): out of the post it's a hook or a fadeaway, drifting back is a fadeaway, and a floater goes over help at the rim.
export function shotStyle(p, kind, help) {
  const hx = hoopX(p.team), dx = hx - p.x, d = hypot(dx, p.z), v = hypot(p.vx, p.vz), toward = v > 0.5 ? (p.vx * dx - p.vz * p.z) / (v * d + 1e-6) : 0, kd = p.in.kd | 0;
  if (kd === 3) return kind === A.SHOT && d < 5.5 ? 2 : 0; if (kd) return 0;
  if (p.in.d && d > 1.5 && kind !== A.DUNK) return d < 3.6 ? 3 : d < 6.4 ? 1 : 0;
  if (kind === A.LAYUP) return help && d > 2.2 ? 2 : 0;
  return kind === A.SHOT && d > 2.6 && !is3(p.x, p.z, p.team) && (p.sb > 0 || toward < -0.45 && v > 1.3) ? 1 : 0;
}
export const postR = p => p.at_.fin * 0.45 + p.at_.reb * 0.55;
const strong = p => 20 + (p.at_.h - 1.8) * 140 + p.at_.reb * 0.4 + (p.in.d ? 12 : 0);
export function windowHalf(p, contest) {
  if (p.sk) return 0.033 * (0.35 + 0.75 * (p.sk === 1 ? p.at_.mid * 0.9 : p.sk === 2 ? p.at_.fin : postR(p)) / 100) * (hot(p, 'shooter') ? 1.6 : 1) * (0.72 + 0.28 * p.stam) * (1 - 0.45 * contest);
  const d = hypot(p.x - hoopX(p.team), p.z), r = (d > 6.4 ? p.at_.thr : p.at_.mid) / 100;
  const far = d > 8.2 ? max(0.25, 1 - (d - 8.2) * 0.28) : 1, mv = 1 - 0.3 * clamp(p.sv / 6, 0, 1);
  if (hot(p, 'shooter')) return 0.056 * (0.35 + 0.75 * r) * far * mv * (1 - 0.36 * contest);
  return 0.033 * (0.35 + 0.75 * r) * far * mv * (0.72 + 0.28 * p.stam) * (1 - 0.72 * contest);
}
// Free throws: the chance on an average release, and the green window.
export const ftPct = p => 0.33 + (p.at_.mid * 0.6 + p.at_.thr * 0.4) * 0.0061;
export const ftWindow = p => 0.034 + (p.at_.mid * 0.6 + p.at_.thr * 0.4) * 0.00028;
// How far from the rim each finish can start. Builds with a dunk rating under 45 can't dunk.
export const LAYUP_R = 4.6;
export const dunkRange = p => hot(p, 'slasher') ? 5.2 : p.at_.dnk < 45 ? 0 : 2 + (p.at_.dnk - 45) * 0.05;
// What pressing "shoot" would do from here, or -1 if the layup or dunk that was asked for is out of range.
export function shotKind(p) {
  const hx = hoopX(p.team), dx = hx - p.x, d = hypot(dx, p.z), v = hypot(p.vx, p.vz);
  const toward = v > 0.5 ? (p.vx * dx - p.vz * p.z) / (v * d + 1e-6) : 0;
  const kd = p.in.kd | 0; if (kd === 2) return d >= dunkRange(p) ? -1 : d > 0.4 ? A.DUNK : A.LAYUP;
  if (kd === 1 || kd === 4) return d < LAYUP_R ? A.LAYUP : -1; if (kd === 3) return d < 5.5 && d > 1.2 ? A.SHOT : d < 1.3 ? A.LAYUP : -1;
  if (p.ctl && p.in.spr && d > 0.4 && d < min(2.6, dunkRange(p))) return A.DUNK; // sprint and shoot at the rim
  if (d < 1.9) return p.at_.dnk >= 78 && d > 0.5 ? A.DUNK : A.LAYUP;
  if (d < (hot(p, 'slasher') ? 5.2 : 4.0) && toward > 0.55 && v > 3.4 && p.at_.dnk >= 65 && p.in.spr) return A.DUNK;
  if (d < 4.0 && toward > 0.45 && v > 2.2) return A.LAYUP;
  return A.SHOT;
}
export const maxSpeed = (p, ball) => {
  const s = 0.8 + p.at_.spd * 0.0024, spr = p.in.spr && p.stam > 0.04;
  let v = (spr ? 6.5 : p.in.d ? 3.9 : 4.6) * s * (0.86 + 0.14 * p.stam);
  if (ball) { v *= 0.86 + p.at_.hnd * 0.0011; if (p.in.d) v = min(v, 2.3); } // backing someone down, or shielding the ball
  if (hot(p, 'slasher') || hot(p, 'lockdown') || hot(p, 'playmaker')) v *= 1.08;
  return v;
};
// Movement shared by the host and by each player's own prediction.
export function steer(p, ball, dt) {
  let { mx, mz } = p.in; const m = hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  const sp = maxSpeed(p, ball), k = (m > 0.1 ? 11 : 13) * dt, tx = mx * sp, tz = mz * sp;
  const dx = tx - p.vx, dz = tz - p.vz, d = hypot(dx, dz), a = min(1, k / 1.0) * max(d, 1.2);
  if (d > 1e-5) { const s = min(1, a / d); p.vx += dx * s; p.vz += dz * s; }
}

// Who a pass goes to: the teammate you are pointing at, favouring open ones.
export function pickPass(p, all) {
  const { mx, mz } = p.in, m = hypot(mx, mz), fx = m > 0.2 ? mx / m : sin(p.yaw), fz = m > 0.2 ? mz / m : cos(p.yaw); let best = null, bs = -9;
  for (const o of all) {
    if (o.team !== p.team || o === p || o.id === p.id) continue; const dx = o.x - p.x, dz = o.z - p.z, d = hypot(dx, dz), al = (dx * fx + dz * fz) / (d + 1e-6); let open = 3, ln = 0;
    for (const q of all) { if (q.team === p.team) continue; open = min(open, hypot(q.x - o.x, q.z - o.z)); const t = clamp(((q.x - p.x) * dx + (q.z - p.z) * dz) / (d * d + 1e-6), 0, 1); if (t > 0.06 && t < 0.97 && hypot(p.x + dx * t - q.x, p.z + dz * t - q.z) < 0.5) ln++; }
    const s = al * (m > 0.2 ? 3 : 1) + open * 0.25 - d * 0.03 + (o.call ? 0.8 : 0) - ln * 0.35; if (s > bs) { bs = s; best = o; }
  } return best;
}

export class Sim {
  constructor(opt = {}) {
    this.n = opt.n || 5; this.qlen = opt.qlen || 120; this.diff = opt.diff ?? 1; // 0 rookie, 1 pro, 2 all-star
    this.t = 0; this.score = [0, 0]; this.q = 1; this.clock = this.qlen; this.sc = 24; this.ev = []; this.eid = 0; this.tf = [0, 0]; this.fc = null; this.ft = null; this.ftl = false; this.front = false; this.bt = 0; this.tipWin = 0;
    this.phase = 'tip'; this.pt = 0; this.poss = 0; this.over = false;
    this.p = [];
    for (let t = 0; t < 2; t++) for (let s = 0; s < this.n; s++) {
      const slot = this.n === 3 ? [0, 2, 4][s] : s;
      this.p.push({ id: this.p.length, team: t, slot, pos: POS[slot], cpuName: NAMES[t][slot], name: NAMES[t][slot], num: NUMS[t][slot], ctl: null,
        cpuAt: CPU[slot], at_: CPU[slot], look: { skin: (t * 3 + slot * 2) % 5, hair: (slot + t) % 4, acc: (slot * 3 + t) % 4 },
        x: 0, z: 0, y: 0, vy: 0, vx: 0, vz: 0, yaw: t ? -PI / 2 : PI / 2, act: 0, at: 0, stam: 1, side: 1, sv: 0, in: noInput(), last: noInput(), cd: 0, contest: 0, pw: 0, pon: 0, mk: 0, wl: 0,
        ai: { t: rnd() * 0.1, tx: 0, tz: 0, react: 0, cut: 0, scr: 0, hold: 0, jump: 0, roll: 0 }, call: 0,
        st: { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, pf: 0 } });
    }
    this.b = { x: 0, y: 1.5, z: 0, vx: 0, vy: 0, vz: 0, st: 'loose', h: -1, spin: 0 };
    this.tip();
  }
  emit(k, d) { this.ev.push({ i: ++this.eid, t: this.t, k, ...d }); if (this.ev.length > 10) this.ev.shift(); }
  mates(p) { return this.p.filter(o => o.team === p.team && o !== p); }
  foes(t) { return this.p.filter(o => o.team !== t); }
  mark(p) { return this.p[(p.id + this.n) % (2 * this.n)]; }
  holder() { return this.b.h >= 0 ? this.p[this.b.h] : null; }
  // ---- people joining and leaving
  claim(id, ctl, prof) {
    const p = this.p[id]; if (!p || (p.ctl && p.ctl !== ctl)) return false;
    this.release(ctl); const b = BUILDS[prof.build] || BUILDS.shooter;
    p.ctl = ctl; p.name = prof.name || 'Player'; p.num = prof.num ?? p.num; p.at_ = b; p.build = prof.build; p.in = noInput(); p.last = noInput(); p.fresh = true;
    p.look = { skin: prof.skin | 0, hair: prof.hair | 0, acc: prof.acc | 0 }; return true;
  }
  release(ctl) { for (const p of this.p) if (p.ctl === ctl) { p.ctl = null; p.name = p.cpuName; p.at_ = p.cpuAt; p.in = noInput(); p.last = noInput(); } }
  rename(ctl, name) { const p = this.p.find(o => o.ctl === ctl); if (p) p.name = name; }
  input(ctl, i) { const p = this.p.find(o => o.ctl === ctl); if (!p) return; p.in = i; if (p.fresh) { p.fresh = false; p.last = { ...i }; } }

  // ---- restarts
  tip() {
    this.phase = 'tip'; this.pt = 0; this.sc = 24;
    const f = [[-1.2, 0], [-3, 4.4], [-3, -4.4], [-6, 0], [-0.55, 0]];
    for (const p of this.p) { const [x, z] = p.slot === 4 ? f[4] : p.slot === 0 ? [-5.2, 1] : f[p.slot]; const s = p.team ? -1 : 1; Object.assign(p, { x: x * s, z: z * s, vx: 0, vz: 0, y: 0, vy: 0, act: 0, yaw: p.team ? -PI / 2 : PI / 2 }); }
    Object.assign(this.b, { x: 0, y: 1.6, z: 0, vx: 0, vy: 0, vz: 0, st: 'dead', h: -1 });
  }
  dead(team, x, z, wait, sc = 24) { // team gets the ball at (x,z) on the line
    this.front = false; this.bt = 0; for (const p of this.p) p.l3 = 0;
    this.phase = 'dead'; this.fc = this.ft = null; this.ftl = false; this.nsc = sc; this.pt = 0; this.wait = wait; this.poss = team; this.sc = sc; this.spot = { x: clamp(x, -HL - 0.35, HL + 0.35), z: clamp(z, -HW - 0.35, HW + 0.35) };
    const c = this.p.filter(p => p.team === team && p.slot !== 0); const cpu = c.filter(p => !p.ctl); const pool = cpu.length ? cpu : c;
    pool.sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z)); this.inb = pool[0].id;
    for (const p of this.p) { p.ai.cut = p.ai.scr = p.ai.roll = 0; p.call = 0; }
  }
  give(p) {
    const b = this.b, was = this.poss; this.ftl = false; b.st = 'held'; b.h = p.id; b.vx = b.vy = b.vz = 0; p.ai.hold = 0; p.ai.reactShot = 0; p.call = 0;
    if (was !== p.team) { this.sc = 24; this.lastPass = null; this.front = false; this.bt = 0; for (const q of this.p) q.l3 = 0; } this.poss = p.team; this.touch = p.id;
  }
  // ---- main step
  step() {
    const dt = DT; this.t += dt; if (this.over) { this.idle(dt); return; }
    this.pt += dt; const live = this.phase === 'live';
    if (live && this.fc) this.foulStep(); // the whistle has gone: let the shot finish, then line up
    else if (live && !this.ftl) {
      this.clock = max(0, this.clock - dt); const b = this.b;
      if (b.st !== 'shot') this.sc = max(0, this.sc - dt);
      if (this.clock <= 0 && b.st !== 'shot' && !(b.st === 'held' && [2, 3].includes(this.p[b.h].act)) && !(b.st === 'loose' && b.y > 2.4 && this.t - b.touchRim < 1.5)) { this.endQ(); return; }
      if (this.sc <= 0 && b.st !== 'shot' && this.clock > 0) { this.emit('whistle', { txt: 'Shot clock violation' }); const o = 1 - this.poss; b.st = 'dead'; b.h = -1; this.dead(o, clamp(b.x, -11, 11), b.z > 0 ? HW + 0.3 : -HW - 0.3, 1.2); }
    }
    if (this.phase === 'live' && !this.fc && !this.ftl) this.violations(dt);
    if (this.phase === 'ft') this.ftStep(dt); else { for (const p of this.p) if (!p.ctl || (this.phase === 'dead' && p.id === this.inb)) this.think(p, dt); for (const p of this.p) this.move(p, dt); }
    this.collide(); this.ball(dt);
    if (this.phase === 'tip') this.tipStep(); else if (this.phase === 'dead') this.deadStep(); else if (this.phase === 'brk' && this.pt > 4) { if (this.q > 4) this.tip(); else { this.phase = 'dead'; this.dead(this.q === 4 ? this.tipWin : 1 - this.tipWin, 0, HW + 0.3, 0.6); } // whoever lost the tip starts the 2nd and 3rd; overtime is a new jump ball
      this.clock = this.q > 4 ? min(60, this.qlen) : this.qlen; }
  }
  idle(dt) { for (const p of this.p) { p.vx = p.vz = 0; if (p.act) { p.at += dt; if (p.at > 1.2) p.act = 0; } p.y = max(0, p.y - dt * 3); } }
  endQ() {
    this.emit('buzzer', {}); this.b.st = 'dead'; this.b.h = -1; this.b.vy = 0;
    if (this.q >= 4 && this.score[0] !== this.score[1]) { this.over = true; this.phase = 'over'; this.emit('final', {}); return; }
    this.q++; this.tf = [0, 0]; this.fc = this.ft = null; this.ftl = false; this.phase = 'brk'; this.pt = 0; for (const p of this.p) p.stam = 1;
  }
  tipStep() {
    const b = this.b, t = this.pt; if (t < 1) { b.y = 1.6; b.st = 'dead'; return; }
    b.y = 1.6 + 6.6 * (t - 1) - G / 2 * (t - 1) ** 2;
    for (const p of this.p) if (p.slot === 4 && t > 1.35 && p.act === 0 && p.y === 0) { p.act = A.JUMP; p.at = 0; p.vy = 4.1; }
    if (t > 1.72) { const w = rnd() < 0.5 ? 0 : 1, g = this.p.find(p => p.team === w && p.slot === 0); this.phase = 'live'; if (this.q === 1) this.tipWin = w; this.poss = w; this.sc = 24; this.front = false; this.bt = 0; this.throwTo(this.p.find(p => p.team === w && p.slot === 4), g, 0.6, true); }
  }
  deadStep() {
    const p = this.p[this.inb], b = this.b, d = hypot(p.x - this.spot.x, p.z - this.spot.z);
    if (b.h !== p.id && this.pt > this.wait && (d < 0.5 || this.pt > this.wait + 2.2)) { p.x = this.spot.x; p.z = this.spot.z; p.vx = p.vz = 0; p.act = 0; p.y = 0; b.st = 'held'; b.h = p.id; this.it = this.pt; this.lastPass = null; }
    if (b.h === p.id) {
      p.vx = p.vz = 0; p.x = this.spot.x; p.z = this.spot.z; const w = this.pt - this.it;
      const c = this.mates(p).map(m => ({ m, s: (m.slot === 0 ? 0.9 : 0) + (m.call > 0 ? 3 : 0) + (m.ctl ? 0.5 : 0) + min(2.5, this.open(m)) - max(0, hypot(m.x - p.x, m.z - p.z) - 5) * 0.4 })).sort((a, b) => b.s - a.s)[0];
      p.yaw = atan2(c.m.x - p.x, c.m.z - p.z);
      if (w > 0.7 && (c.s > 1.4 || w > 2.2)) { this.phase = 'live'; this.sc = this.nsc || 24; this.throwTo(p, c.m, 0, true); }
    }
  }
  // ---- NBA timing rules: 8 seconds to cross half court, no going back over it, and no camping in the lane for 3 seconds
  violations(dt) {
    const b = this.b, s = sign(hoopX(this.poss)), h = this.holder();
    if (b.st === 'shot') { for (const p of this.p) p.l3 = 0; return; }
    if (h && h.team === this.poss) {
      const back = h.x * s < 0;
      if (this.front && back && h.y === 0) return this.turnover('Backcourt violation', h.x, h.z);
      if (!back) this.front = true; else if (!this.front) { this.bt += dt; if (this.bt > 8) return this.turnover('8-second violation', h.x, h.z); }
    } else if (b.st === 'loose' && this.touch != null && this.p[this.touch].team !== this.poss) this.front = false; // the defense knocked it back
    for (const p of this.p) {
      const inLane = p.team === this.poss && this.front && b.st !== 'loose' && abs(p.z) < 2.44 && p.x * s > HL - 5.79 && !(p.act >= 1 && p.act <= 3); p.l3 = inLane ? (p.l3 || 0) + dt : 0;
      if (p.l3 > 3.2) return this.turnover('3 seconds in the key', p.x, p.z, p.id);
    }
  }
  turnover(txt, x, z, p = -1) { this.emit('whistle', { txt, p }); const o = 1 - this.poss, b = this.b; b.st = 'dead'; b.h = -1; b.vx = b.vz = 0; this.dead(o, clamp(x, -11, 11), (z < 0 ? -1 : 1) * (HW + 0.3), 1.2); }
  goaltend(s) { // touching a shot on its way down, above the rim, gives them the basket
    const b = this.b; if (b.vy >= 0 || b.y < RIMY + 0.1 || b.hit || ['ft', 'dunk'].includes(b.kind) || hypot(b.x - hoopX(s.team), b.z) > 1.6) return false;
    for (const o of this.foes(s.team)) { if (o.act !== A.JUMP || o.y < 0.15 || o.gt === this.eidShot(s)) continue; const hy = o.at_.h * 1.29 + o.y; if (hypot(o.x - b.x, o.z - b.z) > 0.5 || b.y - hy > 0.12) continue; o.gt = this.eidShot(s); if (rnd() > (o.ctl ? 0.8 : 0.12)) continue; this.emit('whistle', { txt: 'Goaltending', p: o.id }); b.kind = 'goaltend'; this.scored(sign(hoopX(s.team))); return true; }
    return false;
  }
  // ---- fouls and free throws
  foul(o, s, shooting) { // o fouls s
    if (this.fc || this.ftl || this.phase !== 'live') return; o.st.pf++; const n = ++this.tf[o.team], bonus = n > this.bonusAt();
    if (shooting) { this.fc = { s: s.id, o: o.id, t: this.t, n: s.act === A.SHOT && is3(s.x, s.z, s.team) ? 3 : 2, up: false }; this.emit('foul', { p: o.id, s: s.id, how: 'shot' }); return; }
    this.emit('foul', { p: o.id, s: s.id, how: bonus ? 'bonus' : 'reach' }); if (bonus) { this.startFT(s, 2); return; }
    const b = this.b, sc = max(14, this.sc); b.st = 'dead'; b.h = -1; b.vx = b.vz = 0; this.dead(s.team, clamp(s.x, -11, 11), (s.z < 0 ? -1 : 1) * (HW + 0.3), 1.1, sc);
  }
  bonusAt() { return this.qlen > 200 ? 4 : this.qlen > 130 ? 3 : 2; } // team fouls a quarter before every foul means free throws
  foulStep() {
    const f = this.fc, b = this.b, s = this.p[f.s]; if (b.st === 'shot') { f.up = true; return; } if (b.st === 'held' && b.h === f.s && s.act >= 1 && s.act <= 3 && !s.done && this.t - f.t < 2) return;
    if (b.st === 'loose' && b.y > 2.3 && this.t - f.t < 4) return;
    if (f.up) { s.st.fga--; if (f.n === 3) s.st.tpa--; } this.startFT(s, f.n); // a miss on a foul is not a shot attempt
  }
  startFT(p, n) {
    const b = this.b, s = sign(hoopX(p.team)), hx = hoopX(p.team); this.fc = null; this.ftl = false; this.phase = 'ft'; this.pt = 0; this.poss = p.team; this.shooter = null; this.lastPass = null; b.st = 'dead'; b.h = -1; b.make = b.hit = false; b.vx *= 0.3; b.vz *= 0.3; b.oop = 0;
    this.ft = { p: p.id, n, k: 0, st: 'walk', t: 0, shn: p.in.shn };
    for (const q of this.p) { q.call = q.wl = 0; q.ai.cut = q.ai.scr = q.ai.roll = q.ai.jump = 0; q.oop = 0; if (q.act >= 1 && q.act <= 3 && !q.done) { q.act = A.JUMP; q.done = true; q.vy = min(0, q.vy); q.y = max(q.y, 0.01); } }
    p.fx = hx - s * 4.32; p.fz = 0; // the defense gets the two spots by the rim, then the lane alternates
    const near = t => this.p.filter(q => q.team === t && q !== p).sort((a, c) => c.at_.reb - a.at_.reb), low = HL - 1.62, put = (q, u, z) => { if (q) { q.fx = s * u; q.fz = z; } }, D = near(1 - p.team), O = near(p.team);
    put(D[0], low, 2.9); put(D[1], low, -2.9); put(O[0], low - 0.95, 2.9); put(O[1], low - 0.95, -2.9); put(D[2], low - 1.9, 2.9); put(D[3], hx * s - 8.2, 3.4); put(D[4], hx * s - 8.6, -3.4); put(O[2], hx * s - 8.4, 1.2); put(O[3], hx * s - 8.4, -1.6);
  }
  ftStep(dt) {
    const f = this.ft, p = this.p[f.p], b = this.b; f.t += dt; let there = true;
    for (const q of this.p) { // everyone walks to a spot by themselves; the shooter keeps the shoot button
      const real = q.in, i = q.in = noInput(); Object.assign(i, { shn: real.shn, ps: real.ps, st: real.st, mv: real.mv, cs: real.cs, lb: real.lb, ab: real.ab }); if (q === p) { i.sh = real.sh; i.rh = real.rh; }
      const d = hypot(q.fx - q.x, q.fz - q.z); if (q.act === A.FREE) { if (d > 0.12) this.go(q, q.fx, q.fz, { r: 0.08, spr: d > 3 ? 1 : 0 }); } if (d > 0.45 || q.y > 0) there = false;
      this.move(q, dt); q.in = real;
    }
    if (f.st === 'walk') {
      if (!(f.t > 1.3 && there) && f.t < 3.4) return;
      for (const q of this.p) if (hypot(q.fx - q.x, q.fz - q.z) > 0.5) Object.assign(q, { x: q.fx, z: q.fz }); for (const q of this.p) Object.assign(q, { y: 0, vx: 0, vz: 0, vy: 0, act: 0 });
      this.ftAim();
    } else if (f.st === 'aim') {
      if (p.act === A.SHOT) return; if (p.act === A.FREE) p.fts = 0;
      if (p.ctl ? p.in.shn !== f.shn || f.t > 10 : f.t > 1.5) { p.act = A.SHOT; p.at = 0; p.sv = 0; p.sk = 0; p.done = false; p.contest = 0; p.fts = 1; p.auto = !p.ctl || p.in.shn === f.shn; f.shn = p.in.shn; }
    } else if (f.t > 1.7) this.ftAim();
  }
  ftAim() { const f = this.ft, p = this.p[f.p]; this.give(p); p.act = 0; p.fts = 0; f.k++; f.st = 'aim'; f.t = 0; f.shn = p.in.shn; this.emit('ftup', { p: p.id, f: f.k, n: f.n }); }
  ftShot(p, dt) { // the shooter's feet stay on the floor
    const T = idealT(p), t = p.at; p.vx = p.vz = p.y = 0; if (p.done) { if (t > T + 0.5) { p.act = A.FREE; p.fts = 0; } return; }
    let hold = null; if (p.auto || !p.ctl) { if (t < T) return; } else { const up = !p.in.sh; hold = up ? p.in.rh || t : t; if (up && hold < 0.2) { p.act = A.FREE; p.fts = 0; return; } if (!up && t <= T * 1.42) return; }
    const f = this.ft, last = f.k >= f.n; let make, err = (rnd() - 0.5) * 0.1; const base = ftPct(p); p.done = true; p.sk = 0;
    if (hold == null) make = rnd() < base; else { err = hold - T; const w = ftWindow(p), e = abs(err); let txt = 'Green'; if (e <= w) make = true; else { make = rnd() < base * clamp(1 - (e - w) / 0.16, 0, 1); txt = err < 0 ? 'Early' : 'Late'; } this.emit('rel', { p: p.id, txt, c: 0, g: txt === 'Green' ? 1 : 0, f: f.k, n: f.n }); }
    this.launch(p, make, 1, hypot(p.x - hoopX(p.team), p.z), err, p.at_.h * 1.2, 0.3, 'ft'); f.st = 'air'; f.t = 0;
    if (last) { this.phase = 'live'; this.ft = null; this.ftl = true; this.sc = 14; } // a miss is a live ball; the clock waits for a touch
  }
  // ---- helpers
  open(p) { let d = 9; for (const o of this.foes(p.team)) d = min(d, hypot(o.x - p.x, o.z - p.z)); return d; }
  calcContest(p) {
    const hx = hoopX(p.team), ux = hx - p.x, uz = -p.z, ul = hypot(ux, uz) + 1e-6; let c = 0;
    for (const o of this.foes(p.team)) {
      const dx = o.x - p.x, dz = o.z - p.z, d = hypot(dx, dz); if (d > 2.3) continue;
      const front = 0.45 + 0.55 * clamp(((dx * ux + dz * uz) / (d * ul + 1e-6) + 0.35) / 1.0, 0, 1);
      const up = o.act === A.JUMP ? 1 : o.in.hu ? 0.86 : o.in.d ? 0.72 : 0.5, tall = 1 + (o.at_.h - p.at_.h) * 0.8;
      c = max(c, clamp((2.3 - d) / 1.45, 0, 1) * front * up * tall * (hot(o, 'lockdown') ? 1.3 : 1));
    }
    return clamp(hot(p, 'shooter') ? c * 0.5 : c, 0, 1);
  }
  basePct(p, d, c) { // chance of an average release
    const r = d > 6.4 ? p.at_.thr : p.at_.mid; let b = d < 2 ? 0.64 : d < 6.4 ? 0.19 + r * 0.0042 : 0.035 + r * 0.0053;
    if (d > 8) b *= max(0.05, 1 - (d - 8) * 0.22);
    return b * (1 - 0.1 * c - 0.2 * c * c) * (0.86 + 0.14 * p.stam);
  }
  lane(ax, az, bx, bz, team, r) { // how many of the other team stand on this line
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz + 1e-6; let n = 0;
    for (const o of this.foes(team)) { const t = ((o.x - ax) * dx + (o.z - az) * dz) / l2; if (t < 0.06 || t > 0.97) continue; if (hypot(ax + dx * t - o.x, az + dz * t - o.z) < r) n++; }
    return n;
  }
  // ---- one player
  move(p, dt) {
    const i = p.in, l = p.last, b = this.b, has = b.h === p.id, live = this.phase === 'live', off = this.poss === p.team;
    const edge = k => i[k] !== l[k], shDown = p.ctl ? i.shn !== l.shn : i.sh && !l.sh;
    p.at += dt; p.cd = max(0, p.cd - dt); p.call = max(0, p.call - dt); p.wl = max(0, p.wl - dt); p.sb = max(0, (p.sb || 0) - dt); p.pon = max(0, p.pon - dt);
    if (p.ctl && live && !p.pon) p.pw = min(1, p.pw + dt * 0.008);
    if (edge('ab') && p.ctl && p.pw >= 1 && live) { p.pw = 0; p.pon = POWER_T; p.stam = 1; this.emit('power', { p: p.id }); }
    const spd = hypot(p.vx, p.vz); p.stam = clamp(p.stam + (i.spr && spd > 4 ? -0.045 : 0.06) * dt, 0, 1);
    const inbounding = this.phase === 'dead' && p.id === this.inb && has;
    if (live && !inbounding) {
      if (p.act === A.FREE || p.act === A.MOVE || p.act === A.FOLLOW && p.y === 0 && p.at > 0.35) {
        if (has) {
          if (shDown) this.startShot(p);
          else if (edge('ps')) this.pass(p);
          else if (edge('bp')) this.pass(p, 1);
          else if (edge('ip')) { const o = this.p[i.it]; if (o && o !== p && o.team === p.team) this.throwTo(p, o); }
          else if (edge('lb')) this.lob(p);
          else if (edge('mv') && p.act === A.FREE && p.cd <= 0) this.dribbleMove(p);
          else if (edge('cs')) this.callScreen(p);
        } else {
          if (shDown && p.y === 0 && p.act !== A.MOVE) { p.act = A.JUMP; p.at = 0; p.vy = 3.35 + p.at_.blk * 0.006 + p.at_.dnk * 0.003 + (hot(p, 'big') ? 0.8 : 0); }
          else if (edge('st') && !off && p.cd <= 0) this.steal(p);
          else if (edge('lb') && off) { p.call = p.wl = 1.6; this.emit('call', { p: p.id }); }
          else if (edge('ps') && off) { p.call = 1.3; this.emit('call', { p: p.id }); }
        }
      }
    }
    // actions
    if (p.act === A.SHOT) p.fts ? this.ftShot(p, dt) : this.jumper(p, dt);
    else if (p.act === A.LAYUP || p.act === A.DUNK) this.rimAttack(p, dt);
    else {
      if (p.act === A.FREE || p.act === A.PASS && p.at > 0.18) steer(p, has, dt);
      else if (p.act === A.MOVE) { if (p.at > MOVE_T[p.mk]) { p.act = A.FREE; if (p.mk === 1) p.sb = 0.45; } const g = p.mk === 3 ? p.at < 0.2 ? 0.2 : 1.15 : 1; p.vx = lerp(p.vx, p.mvx * g, 0.3); p.vz = lerp(p.vz, p.mvz * g, 0.3); } // a hesitation stalls, then goes
      else if (p.act === A.STEAL) { steer(p, false, dt); p.vx *= 0.97; p.vz *= 0.97; if (p.at > 0.34) p.act = A.FREE; }
      else if (p.act === A.STUN) { p.vx *= 0.9; p.vz *= 0.9; if (p.at > p.stunT) p.act = A.FREE; }
      else if (p.act === A.JUMP) { p.vx *= 0.985; p.vz *= 0.985; }
      else { p.vx *= 0.9; p.vz *= 0.9; }
      if (p.act === A.PASS && p.at > 0.32) p.act = A.FREE;
      if (p.y > 0 || p.vy > 0) { p.y += p.vy * dt; p.vy -= G * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; if (p.act === A.JUMP) { p.act = A.FOLLOW; p.at = 0.12; } } }
      if (p.act === A.FOLLOW && p.y === 0 && p.at > 0.42) p.act = A.FREE;
    }
    p.x += p.vx * dt; p.z += p.vz * dt;
    if (!(this.phase === 'dead' && p.id === this.inb)) { p.x = clamp(p.x, -HL - 0.9, HL + 0.9); p.z = clamp(p.z, -HW - 0.9, HW + 0.9); }
    if (i.tc && !off && live && p.act === A.FREE) { p.vx *= 0.8; p.vz *= 0.8; }
    if (has && live && (abs(p.x) > HL || abs(p.z) > HW) && p.y === 0 && p.act !== A.LAYUP && p.act !== A.DUNK) this.oob(1 - p.team, p.x, p.z);
    // facing
    let want = p.yaw, rate = 12; const hx = hoopX(p.team);
    if (p.act === A.SHOT || p.act === A.LAYUP || p.act === A.DUNK) { want = atan2(hx - p.x, -p.z); rate = 16; }
    else if (p.act === A.PASS || p.act === A.STUN) rate = 0;
    else if (has && i.d && live) { want = atan2(p.x - hx, p.z); rate = 9; } // back to the basket
    else if (has) { const near = this.open(p) < 3; want = spd > 2.2 ? atan2(p.vx, p.vz) : atan2(hx - p.x, -p.z); if (near && spd < 3.4) want = atan2(hx - p.x, -p.z); }
    else if (spd > 4.7) want = atan2(p.vx, p.vz);
    else if (!off && live) { const m = i.d || spd < 3 ? this.holder() || b : b; want = atan2(m.x - p.x, m.z - p.z); }
    else if (spd > 1.6) want = atan2(p.vx, p.vz); else want = atan2(b.x - p.x, b.z - p.z);
    p.yaw = wrap(p.yaw + clamp(wrap(want - p.yaw), -rate * dt, rate * dt));
    p.last = { ...i };
  }
  oob(team, x, z) {
    if (this.fc) { this.startFT(this.p[this.fc.s], this.fc.n); return; } this.emit('whistle', { txt: 'Out of bounds' }); this.b.st = 'dead'; this.b.h = -1; this.b.vy = 0;
    let sx = x, sz = z; if (abs(z) >= HW - 0.05) sz = sign(z) * (HW + 0.3); else { sx = sign(x) * (HL + 0.3); if (abs(z) < 1.6) sz = 1.9 * (sign(z) || 1); }
    this.dead(team, sx, sz, 1.1);
  }
  // ---- offense
  startShot(p) {
    let kind = shotKind(p); if (kind < 0) return; const hx0 = hoopX(p.team); p.sk = shotStyle(p, kind, !p.ctl && this.foes(p.team).some(o => hypot(o.x - hx0, o.z) < 1.8)); if (p.sk) kind = A.SHOT; p.act = kind;
    p.eu = 0; // euro step: one step each way around the defender
    if (p.sk === 1) { const d = hypot(p.x - hx0, p.z) + 1e-6; p.vx = (p.x - hx0) / d * 1.5; p.vz = p.z / d * 1.5; } p.at = 0; p.fts = 0; p.sv = hypot(p.vx, p.vz); p.done = false; p.contest = this.calcContest(p); p.need = !p.ctl ? (p.ai.err = 0) : 0;
    if (p.act !== A.SHOT) {
      const s = p.team ? -1 : 1, d = hypot(p.x - hoopX(p.team), p.z), k = p.act === A.DUNK ? 0.42 : 0.62; p.dur = clamp(d / 5.2, 0.4, d > 4.4 ? 0.8 : 0.66); p.oop = 0;
      const ux = (p.x - hoopX(p.team)) / (d + 1e-6), uz = p.z / (d + 1e-6); const back = ux * s > 0.2; // from behind the rim
      p.sx = p.x; p.sz = p.z; p.ex = hoopX(p.team) + (back ? -s * 0.25 : ux) * k; p.ez = (back ? sign(p.z || 1) : uz) * k; if (p.act === A.LAYUP && d > 2 && (p.in.kd === 4 || !p.ctl && rnd() < 0.3)) { const w = -(p.ez - p.sz) * p.in.dx + (p.ex - p.sx) * p.in.dz; p.eu = sign(p.ctl ? w || 1 : rnd() - 0.5); p.dur = min(0.8, p.dur + 0.1); } p.apex = p.act === A.DUNK ? max(0.5, 3.18 - p.at_.h * 1.27) : 0.55;
    }
    for (const o of this.foes(p.team)) if (!o.ctl) o.ai.react = 0.1 + rnd() * (0.34 - this.diff * 0.07);
  }
  jumper(p, dt) {
    const T = idealT(p), t = p.at; const slow = [5, 0.8, 1.6, 4][p.sk || 0]; p.vx *= 1 - slow * dt; p.vz *= 1 - slow * dt;
    const j = (t - 0.45 * T) / (0.62 * T * 2); p.y = j > 0 && j < 1 ? 4 * j * (1 - j) * 0.52 : 0;
    if (!p.done) {
      p.contest = this.calcContest(p);
      if (!p.ctl) { if (t >= T) this.releaseShot(p, null); return; }
      const up = !p.in.sh, hold = p.in.rh > 0 ? p.in.rh : t;
      if (up && hold < 0.2) { p.act = A.FOLLOW; p.at = 0.15; p.y = 0; this.emit('fake', { p: p.id }); for (const o of this.foes(p.team)) if (!o.ctl && hypot(o.x - p.x, o.z - p.z) < 2 && rnd() < 0.42 - this.diff * 0.1) { o.ai.jump = 0.12; } return; }
      if (up || t > T * 1.42) this.releaseShot(p, up ? hold : T * 1.42);
    } else if (j >= 1) { p.act = A.FOLLOW; p.at = 0.2; p.y = 0; }
  }
  releaseShot(p, hold) {
    p.done = true; const hx = hoopX(p.team), d = hypot(p.x - hx, p.z), c = p.contest, sk = p.sk || 0, three = !sk && is3(p.x, p.z, p.team), T = idealT(p); let make, err = 0, txt = '', base = (sk ? this.stylePct(p, d, c) : this.basePct(p, d, c)) * this.hurt(p, 0.5);
    if (hold == null) { make = rnd() < base * [0.88, 1, 1.1][this.diff]; err = (rnd() - 0.5) * 0.12; }
    else {
      err = hold - T; const w = windowHalf(p, c), e = abs(err);
      if (e <= w) { make = c < 0.9 || rnd() < 0.7; txt = make ? 'Green' : 'Smothered'; } else { const k = clamp(1 - (e - w) / 0.13, 0, 1); make = rnd() < base * k; txt = (e < w + 0.045 ? 'Slightly ' : '') + (err < 0 ? 'early' : 'late'); txt = txt[0].toUpperCase() + txt.slice(1); }
      this.emit('rel', { p: p.id, txt, c: Math.round(c * 100), g: txt === 'Green' ? 1 : 0 }); if (txt === 'Green') this.charge(p, 0.08);
    }
    this.launch(p, make, three ? 3 : 2, d, err, p.at_.h * 1.2 + p.y, 0.3, ['jump', 'fade', 'floater', 'hook'][sk]);
  }
  stylePct(p, d, c) { // numbers from Basketball Legends (MIT), fitted to our ratings
    const b = p.sk === 1 ? this.basePct(p, d, 0) * 0.92 : p.sk === 2 ? 0.42 + (p.at_.fin - 50) * 0.0044 - max(0, d - 4) * 0.05 : 0.38 + (postR(p) - 50) * 0.005; return b * (1 - 0.3 * c) * (0.86 + 0.14 * p.stam);
  }
  hurt(p, k) { return this.fc && this.fc.s === p.id ? k : 1; } // a foul makes the shot harder
  launch(p, make, val, d, err, h, fwd, kind = 'jump') {
    const b = this.b, hx = hoopX(p.team), ux = (hx - p.x) / (hypot(hx - p.x, p.z) + 1e-6), uz = -p.z / (hypot(hx - p.x, p.z) + 1e-6);
    b.x = p.x + ux * fwd; b.z = p.z + uz * fwd; b.y = h; b.h = -1; b.st = 'shot'; b.make = make; b.by = p.id; b.val = val; b.hit = false; b.ft = 0; b.kind = kind; b.tried = {}; b.low = false;
    let tx = hx, tz = 0;
    if (!make) { const off = 0.2 + rnd() * 0.13 + (abs(err) > 0.16 ? 0.25 * rnd() : 0), s = (err < 0 ? -1 : 1) * (rnd() < 0.8 ? 1 : -1), side = (rnd() - 0.5) * 1.3; tx += (ux * cos(side) - uz * sin(side)) * off * s; tz += (uz * cos(side) + ux * sin(side)) * off * s; }
    const ap = max(RIMY, h) + (kind === 'jump' || kind === 'ft' ? 0.75 + 0.13 * d : kind === 'fade' ? 0.95 + 0.13 * d : kind === 'floater' ? 1.3 + 0.1 * d : kind === 'hook' ? 1.0 + 0.1 * d : 0.42), vy = Math.sqrt(2 * G * (ap - h)), T = vy / G + Math.sqrt(2 * (ap - RIMY) / G);
    b.vx = (tx - b.x) / T; b.vz = (tz - b.z) / T; b.vy = vy; b.T = T; if (val === 1) p.st.fta++; else p.st.fga++; if (val === 3) p.st.tpa++;
    this.shooter = p.id; this.emit('shot', { p: p.id });
  }
  rimAttack(p, dt) {
    const k = clamp(p.at / p.dur, 0, 1), e = p.oop ? k : k * k * (3 - 2 * k) * 0.35 + k * 0.65, ox = p.x, oz = p.z;
    if (!p.done) {
      p.x = lerp(p.sx, p.ex, e); p.z = lerp(p.sz, p.ez, e); if (p.eu) { const ax = p.ex - p.sx, az = p.ez - p.sz, l = hypot(ax, az) + 1e-6, w = p.eu * 0.62 * sin(min(1, k / 0.8) * PI); p.x -= az / l * w; p.z += ax / l * w; } p.vx = p.vz = 0; const j = p.oop ? clamp((p.at - p.dur + 0.42) / 0.42, 0, 1) : clamp((k - 0.2) / 0.8, 0, 1); p.y = p.apex * sin(j * PI / 2);
      this.bumpK = 0; p.contest = max(p.contest * 0.985, this.calcContest(p) * (p.eu ? 0.8 : 1));
      if (k >= 1) {
        p.done = true; p.vy = 0; p.vx = (p.x - ox) / dt * 0.12; p.vz = (p.z - oz) / dt * 0.12; const c = p.contest, d = hypot(p.x - hoopX(p.team), p.z), oop = p.oop, B0 = this.b; p.oop = 0;
        if (oop) { // an alley-oop only counts if the ball got here too
          if (B0.st !== 'pass' || !B0.oop || B0.to !== p.id) return; const from = this.p[B0.from], good = hot(from, 'playmaker') || rnd() < 0.7 + from.at_.pas * 0.0024, make = good && rnd() < 0.97 - 0.34 * c; this.touch = p.id;
          this.launch(p, make, 2, d, make ? 0 : 0.2, RIMY + 0.2, 0.2, p.act === A.DUNK ? 'dunk' : 'layup'); if (make) { if (p.act === A.DUNK) { Object.assign(this.b, { x: hoopX(p.team), z: 0, y: RIMY + 0.15, vx: 0, vz: 0, vy: -5 }); this.emit('dunk', { p: p.id }); } this.emit('oop', { p: p.id, o: from.id }); } return;
        }
        if (p.act === A.DUNK) {
          const make = rnd() < this.hurt(p, 0.6) * (0.98 - max(0, 75 - p.at_.dnk) * 0.006 - 0.32 * c * (1.15 - p.at_.dnk * 0.005) * (hot(p, 'slasher') ? 0.4 : 1)); this.launch(p, make, 2, d, make ? 0 : 0.2, RIMY + 0.2, 0.2, 'dunk');
          if (make) { Object.assign(this.b, { x: hoopX(p.team), z: 0, y: RIMY + 0.15, vx: 0, vz: 0, vy: -5 }); this.emit('dunk', { p: p.id }); }
        } else {
          let q = (0.58 + p.at_.fin * 0.0026) * (1 - 0.4 * c) * [0.92, 1, 1.05][p.ctl ? 1 : this.diff] * this.hurt(p, 0.5), txt = '';
          if (p.ctl) { const h = p.in.sh ? 9 : p.in.rh || 9, err = h - p.dur * 0.8; if (abs(err) < 0.075) { q = min(0.98, q + 0.3); txt = 'Green'; } else txt = h > 8 ? 'Layup' : err < 0 ? 'Early' : 'Late'; this.emit('rel', { p: p.id, txt, c: Math.round(c * 100), g: txt === 'Green' ? 1 : 0 }); }
          this.launch(p, rnd() < q, 2, d, (rnd() - 0.5) * 0.2, max(2.5, p.at_.h * 1.24 + p.y), 0.22, 'layup');
        }
      }
    } else {
      p.vy -= G * dt * (p.act === A.DUNK && p.at < p.dur + 0.28 ? 0.05 : 1); p.y += p.vy * dt; p.vx *= 0.97; p.vz *= 0.97;
      if (p.y <= 0) { p.y = 0; p.vy = 0; p.act = A.FOLLOW; p.at = 0.1; }
    }
  }
  dribbleMove(p) {
    const q = p.in.dm | 0; let { mx, mz } = p.in; if (q) { mx = p.in.dx; mz = p.in.dz; } const m = hypot(mx, mz), hx = hoopX(p.team), a = atan2(hx - p.x, -p.z); let dx, dz;
    if (m > 0.2) { dx = mx / m; dz = mz / m; } else { dx = cos(a) * p.side; dz = -sin(a) * p.side; }
    const toward = dx * sin(a) + dz * cos(a), deep = hot(p, 'playmaker'); p.mk = q ? clamp(q - 1, 0, 5) : m > 0.2 && toward < -0.5 ? 1 : m > 0.2 && p.in.spr ? 2 : m > 0.2 && toward > 0.75 ? 3 : !p.ctl && rnd() < 0.4 ? 4 + (rnd() < 0.5 ? 1 : 0) : 0; // without a named move: away from the hoop is a step-back, sprinting a spin, straight at it a hesitation
    const v = [5.4, 5.0, 4.4, 5.3, 5.0, 3.8][p.mk] + p.at_.hnd * 0.021; p.mvx = dx * v; p.mvz = dz * v; if (p.mk !== 3) p.side *= -1; p.act = A.MOVE; p.at = 0; p.cd = [0.62, 0.7, 1.0, 0.8, 0.7, 0.5][p.mk]; p.stam = max(0, p.stam - 0.05); this.emit('move', { p: p.id, m: p.mk });
    for (const o of this.foes(p.team)) {
      const ox = o.x - p.x, oz = o.z - p.z, d = hypot(ox, oz); if (d > 2) continue;
      const against = p.mk === 1 ? (o.vx * dx + o.vz * dz) < -1.6 : (o.vx * dx + o.vz * dz) < -0.6, pw = p.at_.hnd / 100 - this.diff * 0.06;
      if (rnd() < (deep ? 0.6 : (against ? 0.14 : 0.022) * [1, 1, 1.25, 1.4, 1, 0.7][p.mk]) * pw) { o.act = A.STUN; o.at = 0; o.stunT = 0.95; this.emit('ankle', { p: p.id, o: o.id }); }
      else if (!o.ctl) o.ai.lag = 0.12 + rnd() * 0.42 * pw;
    }
  }
  callScreen(p) { const big = this.mates(p).filter(m => !m.ctl).sort((a, b) => b.at_.h - a.at_.h)[0]; if (big) { big.ai.scr = 3.2; big.ai.roll = 0; } this.emit('screen', { p: p.id }); }
  pass(p, bounce) { const o = pickPass(p, this.p); if (!o) return; this.throwTo(p, o); if (bounce) { this.b.bo = 1; this.b.T *= 1.2; } }
  // An alley-oop: the teammate runs to the rim and meets the ball there.
  canOop(p, o) { const hx = hoopX(p.team), R = hypot(hx - o.x, o.z), d = hypot(o.x - p.x, o.z - p.z); return o.team === p.team && o !== p && o.act === A.FREE && o.y === 0 && R > 1.3 && R < 7.5 && (hx - o.x) * sign(hx) > 0.2 && d > 1.8 && hypot(hx - p.x, p.z) < 13 && this.lane(o.x, o.z, hx, 0, p.team, 0.55) <= 1; }
  lob(p, to) {
    const { mx, mz } = p.in, m = hypot(mx, mz); let best = to || null, bs = -1e9;
    if (!to) for (const o of this.mates(p)) { if (!this.canOop(p, o)) continue; const d = hypot(o.x - p.x, o.z - p.z), al = m > 0.2 ? ((o.x - p.x) * mx + (o.z - p.z) * mz) / (d * m + 1e-6) : 0, s = al * 2 + o.at_.dnk * 0.02 - hypot(hoopX(p.team) - o.x, o.z) * 0.18 + min(this.open(o), 2.5) * 0.5 + (o.wl > 0 ? 3 : 0) + (o.ai.cut > 0 || o.ai.roll > 0 ? 1 : 0); if (s > bs) { bs = s; best = o; } }
    if (!best) { const o = pickPass(p, this.p); if (o) { this.throwTo(p, o, 0.3); this.b.lob = 1.7; this.b.T *= 1.35; } return; } // nobody can go get one, so float it over the defense
    const o = best, hx = hoopX(p.team), R = hypot(o.x - hx, o.z), d = hypot(hx - p.x, p.z), T = clamp(max(R / 6.2, d / 11), 0.75, 1.45), ux = (o.x - hx) / R, uz = o.z / R, k = o.at_.dnk >= 45 ? 0.42 : 0.6;
    this.throwTo(p, o, 0.35); Object.assign(this.b, { oop: 1, T, lob: 1.1 + d * 0.1, ex: hx + ux * 0.35, ez: uz * 0.35 });
    Object.assign(o, { act: o.at_.dnk >= 45 ? A.DUNK : A.LAYUP, at: 0, done: false, oop: 1, dur: T, sx: o.x, sz: o.z, ex: hx + ux * k, ez: uz * k, apex: max(0.5, 3.18 - o.at_.h * 1.27), call: 0, wl: 0, vx: 0, vz: 0 }); o.ovx = (o.ex - o.sx) / T; o.ovz = (o.ez - o.sz) / T;
    this.emit('lob', { p: p.id, o: o.id }); for (const q of this.foes(p.team)) if (!q.ctl) q.ai.lag = max(q.ai.lag || 0, 0.15 + rnd() * 0.3);
  }
  throwTo(p, o, h = 0, safe = false) {
    if (hot(p, 'playmaker')) safe = true;
    const b = this.b, d = hypot(o.x - p.x, o.z - p.z), v = 12.5 + p.at_.pas * 0.045; p.act = A.PASS; p.at = 0; p.yaw = atan2(o.x - p.x, o.z - p.z);
    Object.assign(b, { st: 'pass', h: -1, to: o.id, from: p.id, sx: p.x + sin(p.yaw) * 0.4, sz: p.z + cos(p.yaw) * 0.4, sy: 1.35 + h * 2, x: p.x, z: p.z, y: 1.35 + h * 2, ft: 0, T: clamp(d / v, 0.16, 1.4), tried: {}, safe, oop: 0, bo: 0, lob: d > 9 ? 1.3 : d > 5 ? 0.35 : 0.05 }); this.lastPass = { from: p.id, to: o.id, t: this.t }; this.emit('pass', { p: p.id });
  }
  // ---- defense
  steal(p) {
    p.act = A.STEAL; p.at = 0; p.cd = 0.9; const h = this.holder(); if (!h || h.team === p.team || h.act > 3 && h.act !== A.MOVE && h.act !== A.FOLLOW) return;
    const d = hypot(h.x - p.x, h.z - p.z); if (d > 1.45 || this.fc) return; const up = h.act >= 1 && h.act <= 3;
    const fr = (sin(h.yaw) * (p.x - h.x) + cos(h.yaw) * (p.z - h.z)) / (d + 1e-6); let q = 0.05 + p.at_.stl * 0.0024 - h.at_.hnd * 0.0011; q *= fr > 0.2 ? 1.3 : fr > -0.4 ? 0.85 : 0.3; if (h.act === A.MOVE) q *= [1.9, 1.4, 1.6, 1.4, 1.1, 1.2][h.mk]; else if (h.in.d) q *= 0.55; // the body is in the way if (h.act === A.SHOT && h.at < 0.2) q *= 1.3; if (h.act === A.LAYUP || h.act === A.DUNK) q *= 0.35; if (hot(p, 'lockdown')) q *= 2.4;
    if (rnd() < q) { this.knock(h, p); p.st.stl++; this.charge(p, 0.3); this.emit('steal', { p: p.id }); } else if (!h.done && rnd() < (up ? 0.3 : 0.07) * (fr < -0.4 ? 2 : 1) * (hot(p, 'lockdown') ? 0.4 : 1)) this.foul(p, h, up); else if (rnd() < (hot(p, 'lockdown') ? 0.1 : 0.42)) { p.act = A.STUN; p.at = 0; p.stunT = 0.5; }
  }
  knock(h, p) { const b = this.b; b.h = -1; b.st = 'loose'; b.x = (h.x + p.x) / 2; b.z = (h.z + p.z) / 2; b.y = 0.9; const a = atan2(p.x - h.x, p.z - h.z) + (rnd() - 0.5) * 1.2; b.vx = sin(a) * 3.2; b.vz = cos(a) * 3.2; b.vy = 1.5; h.act = A.FOLLOW; h.at = 0; h.y = 0; this.touch = p.id; this.noGrab = { id: h.id, t: this.t + 0.5 }; }
  // ---- ball
  ball(dt) {
    const b = this.b;
    if (b.st === 'held') { const p = this.p[b.h], up = p.act >= 1 && p.act <= 3; b.x = p.x + sin(p.yaw) * 0.35; b.z = p.z + cos(p.yaw) * 0.35; b.y = up ? p.at_.h * (p.act === A.SHOT && p.at > idealT(p) * 0.6 ? 1.2 : 1.1) + p.y : 0.9; if (up) this.tryBlock(p); return; }
    if (b.st === 'dead') { if (this.phase !== 'tip') this.fly(dt); return; }
    b.ft += dt;
    if (b.st === 'pass' && b.oop) {
      const k = min(1, b.ft / b.T); b.x = lerp(b.sx, b.ex, k); b.z = lerp(b.sz, b.ez, k); b.y = lerp(b.sy, RIMY + 0.12, k) + 4 * k * (1 - k) * b.lob;
      if (b.ft > b.T + 0.04) { Object.assign(b, { st: 'loose', oop: 0, vx: (b.ex - b.sx) / b.T * 0.5, vz: (b.ez - b.sz) / b.T * 0.5, vy: -1 }); this.touch = b.from; return; }
    }
    if (b.st === 'pass') {
      const o = this.p[b.to], k = min(1, b.ft / b.T), tx = o.x + sin(o.yaw) * 0.3, tz = o.z + cos(o.yaw) * 0.3; if (!b.oop) { b.x = lerp(b.sx, tx, k); b.z = lerp(b.sz, tz, k); b.y = lerp(b.sy, 1.3, k) + 4 * k * (1 - k) * b.lob; if (b.bo) { b.y = k < 0.6 ? lerp(b.sy, BR, k / 0.6) : lerp(BR, 1.05, (k - 0.6) / 0.4); if (k > 0.6 && b.bo === 1) { b.bo = 2; this.emit('bounce', { v: 3 }); } } }
      if (k >= 1 && !b.oop) { this.give(o); if (o.act === A.JUMP || o.act === A.STEAL) o.act = o.y > 0 ? A.JUMP : A.FREE; return; }
      if (!b.safe && k > 0.1) for (const q of this.p) { if (q.team === o.team || b.tried[q.id] || b.y > q.at_.h * 1.15 + q.y) continue; if (hypot(q.x - b.x, q.z - b.z) < 0.55) { b.tried[q.id] = 1; if (rnd() < (0.04 + q.at_.stl * 0.002) * (b.bo ? 0.45 : 1)) { q.st.stl++; this.charge(q, 0.3); this.give(q); q.act = A.FREE; this.emit('steal', { p: q.id }); return; } } }
      return;
    }
    if (b.st === 'shot') { if (b.ft < 0.22 && b.kind !== 'dunk' && b.kind !== 'ft') this.tryBlock(this.p[b.by]); if (b.st !== 'shot') return; if (!this.fc && this.goaltend(this.p[b.by])) return; }
    this.fly(dt);
    if (b.st === 'shot' && !b.make && b.vy < 0 && b.y < 2.4) { b.st = 'loose'; }
    if (this.phase !== 'live' || this.fc) return;
    if (b.st === 'shot') return;
    if (abs(b.x) > HL + 0.1 || abs(b.z) > HW + 0.1) { if (b.y < 0.35 || abs(b.x) > HL + 1.6 || abs(b.z) > HW + 1.6) { this.oob(1 - this.p[this.touch ?? 0].team, b.x, b.z); return; } }
    // grabs and rebounds
    let best = null, bs = 1e9;
    for (const p of this.p) {
      if (p.act === A.STUN || p.act === A.SHOT || p.act === A.PASS || (this.noGrab && this.noGrab.id === p.id && this.t < this.noGrab.t)) continue;
      const d = hypot(p.x - b.x, p.z - b.z), reach = p.at_.h * 1.27 + p.y; if (d > 0.62 + p.at_.reb * 0.0022 + (hot(p, 'big') ? 0.4 : 0) || b.y > reach) continue;
      if (b.y > 1.9 && b.vy > 1) continue; const s = d - p.at_.reb * 0.005 - p.y * 0.35 + rnd() * 0.22; if (s < bs) { bs = s; best = p; }
    }
    if (best) {
      const p = best, shotReb = this.shooter != null && b.hit; if (shotReb) { p.st.reb++; this.charge(p, 0.15); this.emit('reb', { p: p.id, o: this.p[this.shooter].team === p.team ? 1 : 0 }); if (this.p[this.shooter].team === p.team) this.sc = max(this.sc, 14); }
      this.shooter = null; b.hit = false; this.lastPass = null; this.give(p); if (p.act === A.STEAL) p.act = A.FREE;
    }
  }
  charge(p, a) { if (p.ctl && !(p.pon > 0)) p.pw = min(1, p.pw + a); }
  // A block needs a real hand on the ball: the raised hand has to reach it in the air, before it starts down.
  tryBlock(s) {
    if (this.fc) return; const b = this.b, held = b.st !== 'shot'; if (s.act === A.SHOT && s.at < idealT(s) * 0.62) return; if (!held && b.vy <= 0) return;
    for (const o of this.foes(s.team)) {
      if (o.act !== A.JUMP || o.y < 0.12 || o.blk === this.eidShot(s)) continue; const fx = sin(o.yaw), fz = cos(o.yaw), hx = o.x + fx * 0.34, hz = o.z + fz * 0.34, hy = o.at_.h * 1.29 + o.y, up = b.y - hy;
      const gap = hypot(hx - b.x, hz - b.z, up > 0 ? up : max(0, -up - 0.55)), R = 0.46 + (hot(o, 'big') ? 0.16 : 0); if (gap > R) continue; o.blk = this.eidShot(s);
      let q = (0.16 + o.at_.blk * 0.0062) * (1.1 - gap / R * 0.5); q *= s.act === A.SHOT ? [0.2, 0.13, 0.26, 0.16][s.sk || 0] : s.act === A.DUNK ? 0.42 : 0.62; if (!held) q *= 0.75; if (o.ctl) q *= 1.7; if (hot(o, 'big')) q = max(q * 1.7, 0.75); if (rnd() > q) { if (held && !s.oop && rnd() < FOUL_ARM * (s.act === A.SHOT ? 0.35 : 1)) { this.foul(o, s, true); return; } continue; }
      if (held) { s.st.fga++; if (is3(s.x, s.z, s.team)) s.st.tpa++; } o.st.blk++; this.charge(o, 0.3); this.touch = o.id; this.shooter = null; s.done = true; s.oop = 0; if (s.act >= 1 && s.act <= 3) { s.act = A.JUMP; s.at = 0; s.vy = 0; s.y = max(s.y, 0.01); }
      const run = hypot(o.vx, o.vz), how = held && o.at_.blk > 74 && rnd() < 0.22 ? 'snatch' : !held ? 'tip' : run > 2.6 ? 'chase' : 'swat';
      if (how === 'snatch') { this.give(o); } else { // the ball leaves the hand the way the hand was going
        const a = o.yaw + (rnd() - 0.5) * 1.5, v = how === 'tip' ? 2.2 + rnd() * 1.5 : 3.6 + rnd() * 3, keep = how === 'tip' ? 0.35 : 0;
        Object.assign(b, { h: -1, st: 'loose', hit: false, x: (b.x + hx) / 2, z: (b.z + hz) / 2, y: min(b.y, hy + 0.08), vx: b.vx * keep + sin(a) * v, vz: b.vz * keep + cos(a) * v, vy: how === 'tip' ? 1.6 : 0.4 + rnd() * 1.8 }); this.noGrab = { id: s.id, t: this.t + 0.45 };
      }
      this.emit('block', { p: o.id, s: s.id, how }); return;
    }
  }
  eidShot(s) { return s.id * 1000 + s.st.fga; }
  fly(dt) {
    const b = this.b, py = b.y; for (let n = 0; n < 2; n++) {
      const h = dt / 2; b.vy -= G * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      const s = sign(b.x), hx = s * RIMX, rx = b.x - hx, rz = b.z, rr = hypot(rx, rz);
      if (!b.make || b.st !== 'shot') {
        if (abs(b.y - RIMY) < 0.3 && rr < 0.6) { // rim
          const kx = hx + rx / (rr + 1e-9) * RIMR, kz = rz / (rr + 1e-9) * RIMR, nx = b.x - kx, ny = b.y - RIMY, nz = b.z - kz, nl = hypot(nx, ny, nz);
          if (nl < BR + 0.012) { const ux = nx / nl, uy = ny / nl, uz = nz / nl, vn = b.vx * ux + b.vy * uy + b.vz * uz; if (vn < 0) { const e = 1.52 + rnd() * 0.14; b.vx -= e * vn * ux; b.vy -= e * vn * uy; b.vz -= e * vn * uz; if (!b.hit || vn < -1.2) this.emit('rim', { v: +(-vn).toFixed(1) }); this.rimHit(); } const pen = BR + 0.012 - nl; b.x += ux * pen; b.y += uy * pen; b.z += uz * pen; }
        }
        if (abs(b.z) < 0.915 + 0.05 && b.y > 2.88 && b.y < 3.98) { // backboard
          const pl = abs(b.x) - BOARDX; if (pl > -BR && pl < 0.1 && b.vx * s > 0) { b.vx *= -0.68; b.x = s * (BOARDX - BR); this.emit('board', {}); this.rimHit(); } else if (pl > 0.1 && pl < 0.3 && b.vx * s < 0) b.vx *= -0.6;
        }
      }
      if (b.y < BR) { b.y = BR; if (b.vy < -0.7) { this.emit('bounce', { v: +(-b.vy).toFixed(1) }); b.vy *= -0.72; } else b.vy = 0; b.vx *= 0.86; b.vz *= 0.86; if (b.st === 'shot') b.st = 'loose'; }
      if (py > RIMY - 0.02 && b.y <= RIMY - 0.02 && !b.low && rr < RIMR - 0.02) { b.low = true; this.scored(s); b.vx = -s * 0.2 + b.vx * 0.15; b.vz *= 0.15; b.vy *= 0.45; }
    }
    if (b.y > RIMY + 0.3) b.low = false;
  }
  rimHit() { const b = this.b; b.hit = true; if (b.st === 'shot' && b.vy > -9) { b.st = 'loose'; b.touchRim = this.t; } }
  scored(s) {
    if (this.phase !== 'live' && this.phase !== 'ft') return; const b = this.b, team = s > 0 ? 0 : 1, p = this.shooter != null ? this.p[this.shooter] : null, v = p && p.team === team ? b.val : 2;
    const fc = this.fc; this.score[team] += v; let as = -1;
    if (p && v === 1) { p.st.pts++; p.st.ftm++; this.charge(p, 0.06); }
    else if (p && p.team === team) { p.st.pts += v; p.st.fgm++; this.charge(p, v === 3 ? 0.3 : 0.22); if (v === 3) p.st.tpm++; const lp = this.lastPass; if (lp && lp.to === p.id && this.t - lp.t < 5) { this.p[lp.from].st.ast++; this.charge(this.p[lp.from], 0.25); as = lp.from; } }
    this.emit('score', { p: p ? p.id : -1, team, v, as, sw: b.hit ? 0 : 1, kind: b.kind, a1: fc && p && fc.s === p.id ? 1 : 0 }); this.shooter = null; b.st = 'dead'; b.make = false; b.hit = false;
    if (this.phase === 'ft') return; if (fc) { this.startFT(this.p[fc.s], 1); return; } if (this.clock <= 0) { this.endQ(); return; } this.dead(1 - team, s * (HL + 0.35), (rnd() < 0.5 ? 1 : -1) * 1.7, 1.15);
  }
  // ---- bodies
  collide() {
    const ps = this.p; for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j], dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz), R = a.team === b.team ? 0.62 : 0.68; if (d >= R || d < 1e-6 || abs(a.y - b.y) > 0.9) continue;
      if (this.phase === 'dead' && (a.id === this.inb || b.id === this.inb)) continue;
      if (this.phase === 'live' && a.team !== b.team && !this.fc) { this.bump(a, b); this.bump(b, a); this.runOver(a, b); this.runOver(b, a); if (this.phase !== 'live') return; }
      const nx = dx / d, nz = dz / d, pen = R - d, ra = a.act === 2 || a.act === 3, rb = b.act === 2 || b.act === 3, sa = strong(a), sb = strong(b), wa = ra ? 0.12 : rb ? 0.88 : a.team === b.team ? 0.5 : sb / (sa + sb); // the stronger player gives less ground
      a.x -= nx * pen * wa; a.z -= nz * pen * wa; b.x += nx * pen * (1 - wa); b.z += nz * pen * (1 - wa); if (ra) { a.sx -= nx * pen * wa; a.sz -= nz * pen * wa; } if (rb) { b.sx += nx * pen * (1 - wa); b.sz += nz * pen * (1 - wa); }
      const va = a.vx * nx + a.vz * nz, vb = b.vx * nx + b.vz * nz; if (va - vb > 0) { const m = (va + vb) / 2; a.vx += (m - va) * nx * 0.9; a.vz += (m - va) * nz * 0.9; b.vx += (m - vb) * nx * 0.9; b.vz += (m - vb) * nz * 0.9; }
    }
  }
  runOver(h, d) { // a charge: the ball handler runs into someone who got there first and stood still. After Basketball Legends (MIT)
    if (this.b.h !== h.id || h.y > 0 || h.in.d || (h.act !== A.FREE && h.act !== A.MOVE) || hypot(h.vx, h.vz) < 4.2 || d.act !== A.FREE || d.y > 0 || d.ch > this.t) return;
    if (!(d.ctl ? d.in.tc : d.in.d) || hypot(d.vx, d.vz) > 0.9 || hypot(d.x - hoopX(h.team), d.z) < 1.22 || cos(wrap(atan2(h.x - d.x, h.z - d.z) - d.yaw)) < 0.5) return;
    d.ch = this.t + 1.5; if (rnd() > (d.ctl ? 0.75 : 0.25)) return;
    d.act = A.STUN; d.at = 0; d.stunT = 1.1; h.st.pf++; this.charge(d, 0.3); this.emit('foul', { p: h.id, s: d.id, how: 'charge' }); const b = this.b; b.st = 'dead'; b.h = -1; b.vx = b.vz = 0; this.dead(d.team, clamp(h.x, -11, 11), (h.z < 0 ? -1 : 1) * (HW + 0.3), 1.3);
  }
  bump(s, o) { // running or jumping into someone who is finishing at the rim; standing still is clean
    if ((s.act !== A.LAYUP && s.act !== A.DUNK) || s.done || s.oop || s.at < s.dur * 0.3 || this.b.h !== s.id || o.bmp === this.eidShot(s)) return; o.bmp = this.eidShot(s);
    if ((o.y > 0.05 || hypot(o.vx, o.vz) > 1.2) && rnd() < FOUL_BODY) this.foul(o, s, true);
  }
  // ---- CPU players: they press the same buttons people do
  go(p, x, z, o = {}) {
    const dx = x - p.x, dz = z - p.z, d = hypot(dx, dz), i = p.in; if (d < (o.r ?? 0.25)) { i.mx = i.mz = 0; i.spr = 0; return d; }
    const s = clamp(d / 0.9, 0.25, 1) * (o.s ?? 1); i.mx = dx / d * s; i.mz = dz / d * s; i.spr = o.spr ?? d > 4.5 ? 1 : 0; return d;
  }
  think(p, dt) {
    const a = p.ai, b = this.b, i = p.in; a.t -= dt; a.react = max(0, a.react - dt); a.scr = max(0, a.scr - dt); a.lag = max(0, (a.lag || 0) - dt); a.cut = max(0, a.cut - dt); a.roll = max(0, a.roll - dt);
    if (i.sh && p.act !== A.SHOT) i.sh = 0; if (b.h === p.id) a.hold += dt;
    if (a.jump > 0) { a.jump -= dt; if (a.jump <= 0 && p.act === A.FREE && b.h !== p.id) i.sh = 1; }
    if (a.t > 0) return; a.t = 0.09 + rnd() * 0.05; i.d = 0; i.spr = 0;
    if (this.phase === 'dead' && p.id === this.inb) { if (b.h !== p.id && this.pt > 0.35) this.go(p, this.spot.x, this.spot.z, { r: 0.2 }); else i.mx = i.mz = 0; return; }
    if (this.phase === 'tip' || this.phase === 'brk' || this.phase === 'over') { i.mx = i.mz = 0; return; }
    if (b.st === 'loose' || b.st === 'shot') return this.aiLoose(p);
    if (b.h === p.id) return this.aiBall(p);
    if (b.st === 'pass' && b.to === p.id) { this.go(p, p.x + (b.sx - p.x) * 0.12, p.z + (b.sz - p.z) * 0.12, { r: 0.1, s: 0.5 }); return; }
    if (this.poss === p.team) this.aiOff(p); else this.aiDef(p);
  }
  land() { // where a flying ball will come down to about 2.4 m
    const b = this.b; if (b.st === 'shot') { const s = b.vx >= 0 ? 1 : -1; return { x: s * (RIMX - 1.3), z: b.vz * 0.25, t: 1 }; }
    const y = 2.2, D = b.vy * b.vy + 2 * G * max(0, b.y - y), t = b.y > y ? (b.vy + Math.sqrt(D)) / G : 0.12; return { x: clamp(b.x + b.vx * t, -HL, HL), z: clamp(b.z + b.vz * t, -HW, HW), t };
  }
  aiLoose(p) {
    const b = this.b, l = this.land(), d = hypot(l.x - p.x, l.z - p.z), rank = this.p.filter(o => o.team === p.team && hypot(l.x - o.x, l.z - o.z) < d - 0.01).length, off = this.poss === p.team;
    const m = this.mark(p), contesting = b.st === 'shot' && b.ft < 0.25;
    if (contesting) { p.in.mx *= 0.5; p.in.mz *= 0.5; return; }
    if (b.st === 'loose' && b.y < 1.6 ? rank < 2 : rank < (off ? 2 : 3)) {
      let x = l.x, z = l.z; if (b.st === 'shot') { const s = sign(l.x), ang = (p.id % this.n) / this.n * 2.4 - 1.2; x = s * RIMX - s * cos(ang) * 1.55; z = sin(ang) * 1.9 + l.z * 0.3; if (!off) { const ax = s * RIMX - m.x, l2 = hypot(ax, m.z) + 1e-6, k = min(0.8, max(0.75 / l2, l2 > 5 ? 0.45 : 0)); x = m.x + ax * k; z = m.z * (1 - k); if (hypot(x - s * RIMX, z) < 1) x = s * (RIMX - 1.1); } }
      this.go(p, x, z, { r: 0.12, spr: d > 1.6 ? 1 : 0 });
      if (b.st === 'loose' && b.y > 2.2 && b.vy < 1.5 && d < 1.15 && l.t < 0.42 && rnd() < 0.45 + this.diff * 0.1) p.in.sh = 1;
    } else if (off) this.go(p, sign(p.x) * (rank > 3 ? 1 : 4.5), p.z * 0.6); else this.go(p, lerp(m.x, -hoopX(p.team), 0.3), m.z * 0.75);
  }
  spots(team, n) { const s = hoopX(team) > 0 ? 1 : -1, L = [[8.0, 0], [5.4, 5.35], [5.4, -5.35], [0.5, 6.85], [0.5, -6.85], [1.4, 3.05], [1.4, -3.05]]; return L.map(([u, z]) => ({ x: s * (RIMX - u), z, post: u === 1.4 })); }
  aiOff(p) {
    if (p.l3 > 1.9) { const s0 = sign(hoopX(p.team)), z = p.z >= 0 ? 3.4 : -3.4; p.ai.scr = p.ai.roll = p.ai.cut = 0; this.go(p, p.x - s0 * 0.3, z, { r: 0.1, spr: 1 }); return; } // clear the lane before the count is up
    const a = p.ai, h = this.holder() || this.p[this.b.to] || p, s = hoopX(p.team) > 0 ? 1 : -1, hx = hoopX(p.team), big = p.slot === 4;
    const back = this.phase === 'dead' || h.x * s < 0.5;
    if (this.phase === 'dead') { const sp = this.spot, near = p.slot === 0; if (near) { const inx = clamp(sp.x, -HL + 2.4, HL - 2.4), inz = clamp(sp.z, -4, 4); this.go(p, inx + s * 1.6, inz * 0.7, { r: 0.4 }); return; } }
    if (a.scr > 0 && !back) { const dfn = this.p.filter(o => o.team !== p.team).sort((q, r) => hypot(q.x - h.x, q.z - h.z) - hypot(r.x - h.x, r.z - h.z))[0]; const zz = h.z > 0 ? -1 : 1, d = this.go(p, dfn.x + (dfn.x - h.x) * 0.1, dfn.z + zz * 0.72, { r: 0.18, spr: 1 }); if (d < 0.4 && !a.set) a.set = this.t; if (a.set && this.t - a.set > 1.1 || a.scr < 0.1) { a.scr = 0; a.set = 0; a.roll = 1.8; } return; }
    if (a.roll > 0) { this.go(p, hx - s * 1.2, p.z * 0.3, { r: 0.5, spr: 1 }); return; }
    if (a.cut > 0) { this.go(p, hx - s * 0.9, -sign(p.z || 1) * 0.6, { r: 0.4, spr: 1 }); return; }
    if (!(a.re > this.t) || a.spot == null) { // choose a spot nobody else is using, away from the ball
      a.re = this.t + 1.6 + rnd() * 2.2; const L = this.spots(p.team), used = this.mates(p).filter(m => m !== h && m.ai.spot != null && !m.ctl).map(m => m.ai.spot); const human = this.mates(p).filter(m => m.ctl);
      let bs = 1e9; L.forEach((q, k) => { if (used.includes(k)) return; let c = hypot(q.x - p.x, q.z - p.z) * 0.6 + (hypot(q.x - h.x, q.z - h.z) < 3.4 ? 9 : 0) + rnd() * 2.6; for (const m of human) if (hypot(q.x - m.x, q.z - m.z) < 2.6) c += 6; if (q.post) c += big ? -5 : p.slot === 3 ? 2 : 9; else if (big) c += 5; if (c < bs) { bs = c; a.spot = k; } });
      if (!back && !big && rnd() < 0.2 && this.lane(p.x, p.z, hx, 0, p.team, 0.8) === 0) a.cut = 1.35;
    }
    const q = this.spots(p.team)[a.spot]; this.go(p, back && this.phase === 'live' ? q.x : back ? q.x * 0.6 : q.x, q.z + sin(this.t * 0.8 + p.id) * 0.5, { r: 0.35, spr: hypot(q.x - p.x, q.z - p.z) > 5 ? 1 : 0 });
  }
  aiBall(p) {
    const a = p.ai, i = p.in, s = hoopX(p.team) > 0 ? 1 : -1, hx = hoopX(p.team), d = hypot(hx - p.x, p.z), op = this.open(p), sc = min(this.sc, this.clock);
    if (p.act !== A.FREE) { return; }
    const con = p => clamp((2.4 - this.open(p)) / 1.5, 0, 1) * 0.85, val = (o, D) => this.basePct(o, D, con(o)) * (D > 7.0 ? 3 : 2);
    const mine = d < 8.4 ? val(p, d) : 0, laneN = this.lane(p.x, p.z, hx - s * 0.4, 0, p.team, 0.85), called = this.mates(p).find(m => m.call > 0);
    if (p.l3 > 2.2 && d < 5) { i.sh = 1; return; }
    if (this.front && p.x * s < 1.4) { this.go(p, hx - s * 8.6, p.z * 0.8, { r: 0.3, spr: 0 }); if (p.x * s < 0.6) return; }
    // pass?
    let best = null, bv = 0;
    for (const m of this.mates(p)) { const D = hypot(hx - m.x, m.z), dist = hypot(m.x - p.x, m.z - p.z); if (dist < 1.8 || dist > 14 || this.front && m.x * s < 0.8) continue; const ln = this.lane(p.x, p.z, m.x, m.z, p.team, 0.62); let v = (D < 8.6 ? (D < 2.6 ? 1.2 * (1 - con(m) * 0.75) : val(m, D)) : 0.35 + (m.x * s > p.x * s + 4 ? 0.5 : 0)) - ln * 0.42 + (m.ctl ? 0.14 : 0) + (m === called ? 1.1 : 0); if (v > bv) { bv = v; best = m; } }
    const want = this.mates(p).find(m => m.wl > 0 && this.canOop(p, m)), cutter = want || (rnd() < 0.16 ? this.mates(p).find(m => (m.ai.cut > 0 || m.ai.roll > 0) && m.at_.dnk > 70 && this.canOop(p, m) && this.lane(m.x, m.z, hx, 0, p.team, 0.8) === 0) : null);
    if (cutter && a.hold > 0.2) { i.mx = i.mz = 0; this.lob(p, cutter); return; }
    const urg = clamp((sc - 4) / 14, 0, 1), need = 0.66 + (p.ctl ? 0 : 0.56) * urg;
    if (best && a.hold > 0.35 && (best === called && bv > 0.75 || bv > max(mine, laneN === 0 && d < 9 ? 1.1 : 0.6) + 0.12 && rnd() < 0.42 || (best.ctl && p.slot !== 0 && a.hold > 1.2 && bv > 0.45 && rnd() < 0.18))) { i.mx = i.mz = 0; this.throwTo(p, best); return; }
    if (postR(p) > 66 && d < 6 && d > 1.8 && a.hold > 0.3 && op < 2 && !(a.pst > this.t) && !(a.pno > this.t) && rnd() < 0.09) { a.pst = this.t + 1.2 + rnd(); a.pno = this.t + 6; } // back somebody down, then hook or fade
    if (a.pst > this.t && d < 7) { i.d = 1; this.go(p, hx - s * 1.6, clamp(p.z, -1.5, 1.5), { r: 0.2, spr: 0 }); if (d < 3.2 && rnd() < 0.2 || a.pst - this.t < 0.2) { i.sh = 1; a.pst = 0; } return; }
    if (d < 3.6 && laneN <= 1 && (shotKind(p) !== A.SHOT || d < 2) && (op > 0.9 || d < 1.9 || rnd() < 0.4)) { i.sh = 1; i.spr = p.at_.dnk > 70 ? 1 : 0; return; }
    if (a.hold > 0.25 && (mine > need || (sc < 2.2 && d < 11))) { i.mx = i.mz = 0; i.sh = 1; return; }
    if (p.x * s < 0 || d > 10.5) { const push = laneN === 0 || op > 4; this.go(p, hx - s * 8.6, clamp(p.z * 0.6 + (op < 1.6 ? sin(this.t * 2.2 + p.id) * 3.5 : 0), -6, 6), { r: 0.4, spr: push ? 1 : 0, s: push ? 1 : 0.85 }); if (op < 1.3 && rnd() < 0.12) i.mv++; return; }
    if (a.drive > this.t || (laneN === 0 && d > 2 && rnd() < 0.26) || (op < 1.6 && rnd() < 0.045 + p.at_.hnd * 0.0005)) { if (!(a.drive > this.t)) { a.drive = this.t + 1.5; if (op < 1.8 && rnd() < 0.55) { i.mv++; } a.dz = (rnd() < 0.5 ? 1 : -1) * 0.9; } this.go(p, hx - s * 0.5, d > 4 ? a.dz : 0, { r: 0.2, spr: 1 }); return; }
    if (rnd() < 0.03 && a.hold > 1) this.callScreen(p);
    if (rnd() < 0.05 && op < 2) i.mv++;
    if (!(a.wt > this.t)) { a.wt = this.t + 0.7 + rnd(); const g = rnd() * 2.4 - 1.2; a.wx = hx - s * cos(g) * 7.9; a.wz = clamp(sin(g) * 7.4, -6.6, 6.6); } this.go(p, a.wx, a.wz, { r: 0.4, s: 0.62, spr: 0 });
  }
  aiDef(p) {
    const a = p.ai, i = p.in, b = this.b, m = this.mark(p), h = this.holder(), own = -hoopX(p.team), s = sign(own), D = hypot(own - m.x, m.z), onBall = h === m || (b.st === 'pass' && b.to === m.id);
    if (a.lag > 0) { i.mx *= 0.7; i.mz *= 0.7; return; }
    // contest a shot
    const sh = h && h.act >= 1 && h.act <= 3 ? h : null;
    if (sh && p.act === A.FREE) { const d = hypot(sh.x - p.x, sh.z - p.z); if (d < 2.6 && (sh === m || d < 1.7)) { this.go(p, sh.x + (own - sh.x) * 0.06, sh.z * 0.95, { r: 0.55, spr: 1 }); i.d = 1; if (a.react <= 0 && sh.at > 0.14 && !sh.done && d < 1.9 && rnd() < 0.36 + this.diff * 0.1) i.sh = 1; return; } }
    const ux = own - m.x, uz = -m.z, ul = hypot(ux, uz) + 1e-6;
    // help on a drive
    if (h && !onBall && hypot(own - h.x, h.z) < 6.2 && hypot(own - h.x, h.z) > 0.8) {
      const g = this.mark(h), hd = hypot(own - h.x, h.z), beaten = hypot(own - g.x, g.z) > hd - 0.55 || g.act === A.STUN;
      if (beaten) { const cx = lerp(h.x, own, 0.45), cz = h.z * 0.55, c = hypot(cx - p.x, cz - p.z), first = !this.mates(p).some(q => q !== g && hypot(cx - q.x, cz - q.z) < c - 0.05); if (first) { this.go(p, cx, cz, { r: 0.2, spr: 1 }); i.d = 1; return; } }
    }
    if (D > 11.5 && this.phase === 'live') { this.go(p, lerp(m.x, own, 0.42), m.z * 0.6, { r: 0.5 }); return; }
    let x, z;
    if (onBall) { const thr = m.at_.thr > 60 || D < 6 ? 1.0 : 1.7, gap = min(D * 0.5, thr + (2 - this.diff) * 0.18), ld = 0.16 + this.diff * 0.05; x = m.x + ux / ul * gap + m.vx * ld; z = m.z + uz / ul * gap + m.vz * ld; i.d = 1;
      if (h && rnd() < 0.004 + this.diff * 0.003 + p.at_.stl * 0.00008 && hypot(h.x - p.x, h.z - p.z) < 1.3) i.st++;
    } else { const hb = h || b, bd = hypot(hb.x - m.x, hb.z - m.z), k = clamp(0.14 + (bd - 3) * 0.035, 0.12, 0.42); x = lerp(m.x, own - s * 0.6, k); z = lerp(m.z, 0, k); x += (hb.x - x) * 0.07; z += (hb.z - z) * 0.07; if (D < 3) { x = m.x + ux / ul * 0.75; z = m.z + uz / ul * 0.75; } }
    const d = this.go(p, x, z, { r: onBall ? 0.12 : 0.3 }); i.spr = d > (onBall ? 1.0 : 2.6) ? 1 : 0;
  }

  // ---- network form
  snap() {
    const r = v => Math.round(v * 100), m = v => Math.round(v * 1000), b = this.b;
    return { t: m(this.t), ph: this.phase, s: this.score, q: this.q, c: Math.round(this.clock * 10), sc: Math.ceil(this.sc), po: this.poss, inb: this.phase === 'dead' ? this.inb : -1, f: this.ft ? [this.ft.p, this.ft.k, this.ft.n] : 0,
      b: [m(b.x), m(b.y), m(b.z), b.st === 'held' ? b.h : -1, b.st === 'pass' ? b.to : -1, b.st === 'shot' ? 1 : 0],
      p: this.p.map(p => [m(p.x), m(p.z), m(p.y), r(p.yaw), r(p.oop && !p.done ? p.ovx : p.vx), r(p.oop && !p.done ? p.ovz : p.vz), p.act, r(p.at), r(p.stam), (p.side > 0 ? 1 : 0) | (p.in.d ? 2 : 0) | (p.in.spr ? 4 : 0) | (p.done ? 8 : 0) | (p.call > 0 ? 16 : 0) | (p.act === A.MOVE ? (p.mk & 3) << 5 | (p.mk > 3 ? 512 : 0) : p.act === A.SHOT ? p.fts ? 512 : (p.sk || 0) << 5 : 0) | (p.in.hu ? 1024 : 0) | (p.in.tc ? 2048 : 0) | (p.l3 > 1.8 ? 4096 : 0) | (p.oop && !p.done ? 128 : 0) | (p.wl > 0 ? 256 : 0), r(p.contest), r(p.dur || 0.5), r(p.sv || 0), p.pon > 0 ? 100 + Math.ceil(p.pon * 10) : Math.floor(p.pw * 100)]),
      e: this.ev.filter(e => this.t - e.t < 1.6).map(({ t, ...e }) => e) };
  }
  roster() { return this.p.map(p => ({ n: p.name, u: p.num, c: p.ctl || 0, b: p.build || 0, l: [p.look.skin, p.look.hair, p.look.acc], s: p.pos, h: p.at_.h })); }
  stats() { return this.p.map(p => { const s = p.st; return [s.pts, s.reb, s.ast, s.stl, s.blk, s.fgm, s.fga, s.tpm, s.tpa, s.ftm, s.fta, s.pf]; }); }
}
export const cpuAttrs = pos => CPU[POS.indexOf(pos)];
