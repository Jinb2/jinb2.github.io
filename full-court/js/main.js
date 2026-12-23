import * as THREE from 'three';
import { Sim, DT, ACT, BUILDS, TEAMS, POS, noInput, idealT, windowHalf, ftWindow, shotKind, shotStyle, LAYUP_R, dunkRange, hot, POWER_T, steer, pickPass, wrap, clamp, hoopX, HL, HW, cpuAttrs, RIMY } from './sim.js';
import { loadKit, Baller, SKIN } from './players.js';
import { Arena } from './arena.js';
import { openRoom, newCode, onClaude, platformRoom } from './net.js';
import * as snd from './sound.js';
const $ = i => document.getElementById(i), { sin, cos, hypot, atan2, min, max, abs, PI } = Math, lerp = (a, b, t) => a + (b - a) * t, BASE = new URL('..', import.meta.url).href;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), str = (s, n) => String(s ?? '').replace(/[^\p{L}\p{N} .'_-]/gu, '').slice(0, n);
const store = { get(k, d) { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const prof = store.get('fc-prof', { name: '', num: 7, build: 'shooter', skin: 2, hair: 0, acc: 1 }), opt = store.get('fc-opt', { cam: 'player', hi: 1, muted: false, n: 5, qlen: 120, diff: 1 });
const touch = matchMedia('(pointer:coarse)').matches; if (touch && !localStorage.getItem('fc-opt')) opt.hi = 0;

// ---------- scene
const gl = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' }); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.1, 110), fx = $('fx'), g = fx.getContext('2d'); let arena, W = 1, H = 1, dpr = 1, quality = 1, slow = 0;
cam.layers.enable(1); function size() { W = innerWidth; H = innerHeight; dpr = min(devicePixelRatio || 1, touch ? 1.5 : 2) * quality; gl.setPixelRatio(dpr); gl.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); const d = min(devicePixelRatio || 1, 2); fx.width = W * d; fx.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); } addEventListener('resize', size);
const ringM = c => { const m = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthWrite: false })); m.visible = false; m.position.y = 0.012; m.renderOrder = 2; return m; };
const myRing = ringM('#ffd166'), markRing = ringM('#ff5a4f'), passRing = ringM('#ffffff'); let men = [], hero = null;

// ---------- game state. The host owns `sim`; everyone draws from `view`, built out of snapshots.
let screen = 'load', room = null, code = '', sim = null, running = false, solo = false, paused = false, roster = [], stats = [], sets = { n: 5, qlen: 120, diff: 1 }, me = 'me', mySlot = -1, match = 0, hostSeen = 0;
let snaps = [], off = null, lastEv = 0, view = null, evInit = false; const inp = noInput(), guests = new Map(); let sentR = '', sentS = '', lastSend = 0, tickN = 0;
const isHost = () => !room || room.isHost;
function makeSim() { sim = new Sim(sets); match++; snaps = []; off = null; lastEv = 0; evInit = true; running = false; }
const cleanProf = p => ({ name: str(p?.name, 14) || 'Guest', num: clamp(parseInt(p?.num) || 0, 0, 99), build: BUILDS[p?.build] ? p.build : 'shooter', skin: clamp(p?.skin | 0, 0, 4), hair: clamp(p?.hair | 0, 0, 3), acc: clamp(p?.acc | 0, 0, 3) });
function syncRoster() { if (!sim) return; roster = sim.roster(); stats = sim.stats(); mySlot = sim.p.findIndex(p => p.ctl === me); }
function freeSlot(prefer) { const c = t => sim.p.filter(p => p.team === t && p.ctl).length, t = prefer ?? (c(0) <= c(1) ? 0 : 1); return (sim.p.find(p => !p.ctl && p.team === t) || sim.p.find(p => !p.ctl))?.id ?? -1; }

// host: take in a guest's state
function onGuest(id, s) {
  let q = guests.get(id); if (!q) guests.set(id, q = { want: null }); const seat = sim?.p.find(p => p.ctl === id);
  if (s.pf) { q.pf = cleanProf(s.pf); if (seat && seat.name !== q.pf.name) { feed(`${seat.name} is now ${q.pf.name}`); sim.rename(id, q.pf.name); pushRoster(); } }
  if (sim && s.want !== undefined && q.pf) { const w = s.want, k = w && `${w[0]}:${w[1]}`; if (k !== q.want && w) { q.want = k; const slot = w[1] === -1 ? (seat ? -2 : freeSlot()) : w[1] | 0; if (slot >= 0 && sim.claim(slot, id, q.pf)) { feed(`${q.pf.name} joined ${TEAMS[sim.p[slot].team].name}`); pushRoster(); } } }
  if (s.in && Array.isArray(s.in) && s.in.every(Number.isFinite)) { const [mx, mz, spr, sh, d, shn, ps, st, mv, cs, rh, kd, lb, ab, bp, ip, it, hu, tc, dm, dx, dz] = s.in; sim?.input(id, { mx: clamp(mx, -1, 1), mz: clamp(mz, -1, 1), spr, sh, d, shn, ps, st, mv, cs, rh: clamp(rh, 0, 3), kd: clamp(kd | 0, 0, 4), lb: lb | 0, ab: ab | 0, bp: bp | 0, ip: ip | 0, it: it | 0, hu: hu ? 1 : 0, tc: tc ? 1 : 0, dm: clamp(dm | 0, 0, 6), dx: clamp(+dx || 0, -1, 1), dz: clamp(+dz || 0, -1, 1) }); }
}
function onGone(id) { guests.delete(id); if (sim) { const p = sim.p.find(o => o.ctl === id); if (p) { feed(`${p.name} left. A CPU takes over.`); sim.release(id); pushRoster(); } } }
function pushRoster() { syncRoster(); const s = JSON.stringify(roster); if (s !== sentR) { sentR = s; } room?.set({ k: 'h', r: roster, st: stats, set: sets, run: running, m: match }); if (screen === 'lobby') drawLobby(); }
// guest: take in the host's state
function onHost(id, s) {
  if (id !== room.hostId) return; hostSeen = performance.now();
  if (s.m !== undefined && s.m !== match) { match = s.m; snaps = []; off = null; evInit = false; lastEv = 0; }
  if (s.set) sets = s.set; if (Array.isArray(s.r)) { roster = s.r; mySlot = roster.findIndex(p => p.c === me); if (screen === 'lobby') drawLobby(); } if (Array.isArray(s.st)) stats = s.st;
  if (s.run !== undefined && s.run !== running) { running = s.run; if (running && screen === 'lobby') show('game'); if (!running && screen === 'game') show('lobby'); }
  if (s.sn && (!snaps.length || s.sn.t > snaps[snaps.length - 1].t)) feedSnap(s.sn);
}
function feedSnap(s) {
  const now = performance.now(); s.rt = now; snaps.push(s); if (snaps.length > 40) snaps.shift(); const o = now - s.t; off = off == null || abs(o - off) > 400 ? o : o < off ? lerp(off, o, 0.2) : lerp(off, o, 0.02);
  if (!evInit) { evInit = true; lastEv = max(0, ...s.e.map(e => e.i)); } for (const e of s.e) if (e.i > lastEv) { lastEv = e.i; const wait = isHost() ? 0 : 90; wait ? setTimeout(() => onEvent(e), wait) : onEvent(e); }
}
// the clock runs in a worker so the host's game keeps going when the tab is in the background
const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),8)'], { type: 'text/javascript' }))); let lastT = performance.now(), acc = 0;
ticker.onmessage = () => {
  const now = performance.now(), dt = min(0.25, (now - lastT) / 1000); lastT = now;
  if (sim && running && !paused && isHost()) { if (mySlot >= 0) sim.input(me, { ...inp }); acc += dt; let n = 0; while (acc >= DT && n++ < 16) { acc -= DT; sim.step(); } if (n) { const s = sim.snap(); feedSnap(s); if (room && ++tickN % 2 === 0) room.set({ sn: s }); if (tickN % 30 === 0 || !room && sim.eid !== sim._se) { sim._se = sim.eid; stats = sim.stats(); if (room && JSON.stringify(stats) !== sentS) { sentS = JSON.stringify(stats); room.set({ st: stats }); } } } }
  else if (room && !isHost()) { const a = [+inp.mx.toFixed(2), +inp.mz.toFixed(2), inp.spr, inp.sh, inp.d, inp.shn, inp.ps, inp.st, inp.mv, inp.cs, +inp.rh.toFixed(3), inp.kd, inp.lb, inp.ab, inp.bp, inp.ip, inp.it, inp.hu, inp.tc, inp.dm, +inp.dx.toFixed(2), +inp.dz.toFixed(2)], k = a.join(); if (now - lastSend > (k !== room.lk ? 30 : 200)) { room.lk = k; lastSend = now; room.set({ in: a }); } }
};

// ---------- interpolate snapshots into what we draw
const REG = ['x', 'z', 'y', 'yaw', 'vx', 'vz', 'act', 'at', 'stam', 'fl', 'contest', 'dur', 'sv', 'pw'], DIV = [1000, 1000, 1000, 100, 100, 100, 1, 100, 100, 1, 100, 100, 100, 1];
const pred = { x: 0, z: 0, vx: 0, vz: 0, on: false, yaw: 0 };
const attrsOf = i => { const r = roster[i]; return r?.b && BUILDS[r.b] ? BUILDS[r.b] : cpuAttrs(r?.s || 'PG'); };
function sample(now, dt) {
  if (!snaps.length || !roster.length) return null; const t = now - off - (isHost() ? 18 : 95); let i = snaps.length - 1; while (i > 0 && snaps[i].t > t) i--; const a = snaps[i], b = snaps[min(i + 1, snaps.length - 1)], k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1.0) : 0, N = snaps[snaps.length - 1];
  const p = b.p.map((q, j) => { const o = a.p[j] || q, r = {}; REG.forEach((n, m) => { r[n] = (n === 'act' || n === 'fl' || n === 'pw' ? q[m] : n === 'yaw' ? o[m] + wrap((q[m] - o[m]) / 100) * 100 * k : n === 'at' && o[6] !== q[6] ? q[m] : lerp(o[m], q[m], k)) / DIV[m]; }); if (hypot(q[0] - o[0], q[1] - o[1]) > 1500) { r.x = q[0] / 1000; r.z = q[1] / 1000; } const f = r.fl; return Object.assign(r, { id: j, team: j < b.p.length / 2 ? 0 : 1, side: f & 1, d: f & 2, spr: f & 4, done: f & 8, call: f & 16, mk: f >> 5 & 3 | f >> 7 & 4, hu: f & 1024, tc: f & 2048, key: f & 4096, oop: f & 128, wl: f & 256, pon: r.pw > 100 ? (r.pw - 100) / 10 : 0, inb: b.inb === j, attrs: attrsOf(j), at_: attrsOf(j) }); });
  const o = a.b, q = b.b, far = abs(q[0] - o[0]) + abs(q[2] - o[2]) > 2500, B = { x: (far ? q[0] : lerp(o[0], q[0], k)) / 1000, y: (far ? q[1] : lerp(o[1], q[1], k)) / 1000, z: (far ? q[2] : lerp(o[2], q[2], k)) / 1000, h: q[3], to: q[4], shot: q[5] };
  if (!isHost() && mySlot >= 0 && p[mySlot]) { // move my own player right away instead of waiting for the host
    const s = p[mySlot], L = N.p[mySlot], free = L[6] === 0 || L[6] === 7, lag = min(0.25, (now - N.rt) / 1000 + 0.03); if (free && !s.inb && b.ph === 'live') { if (!pred.on) Object.assign(pred, { x: s.x, z: s.z, vx: s.vx, vz: s.vz, on: true }); const tx = L[0] / 1000 + L[4] / 100 * lag, tz = L[1] / 1000 + L[5] / 100 * lag; if (L[6] === 7) { pred.vx = L[4] / 100; pred.vz = L[5] / 100; } else steer({ in: inp, vx: pred.vx, vz: pred.vz, at_: s.at_, stam: s.stam, pon: s.pon, set: 0 }, B.h === mySlot, 0); const o2 = { in: inp, vx: pred.vx, vz: pred.vz, at_: s.at_, stam: s.stam, pon: s.pon }; if (L[6] !== 7) steer(o2, B.h === mySlot, dt); pred.vx = o2.vx; pred.vz = o2.vz; pred.x += pred.vx * dt; pred.z += pred.vz * dt; const e = hypot(tx - pred.x, tz - pred.z), c = e > 1.6 ? 1 : min(1, dt * (2.5 + e * 4)); pred.x = lerp(pred.x, tx, c); pred.z = lerp(pred.z, tz, c); Object.assign(s, { x: pred.x, z: pred.z, vx: pred.vx, vz: pred.vz }); } else if (pred.on) { const c = min(1, dt * 9); pred.x = lerp(pred.x, s.x, c); pred.z = lerp(pred.z, s.z, c); if (hypot(pred.x - s.x, pred.z - s.z) < 0.05) pred.on = false; else { s.x = pred.x; s.z = pred.z; } }
  }
  return { p, b: B, ph: b.ph, s: b.s, q: b.q, c: b.c / 10, sc: b.sc, po: b.po, inb: b.inb, f: b.f || 0, pass: B.to, bounce: (s, v) => { const d = hypot(s.x - cam.position.x, s.z - cam.position.z); snd.sfx('bounce', clamp(1.2 - d / 26, 0.12, 0.85)); } };
}

// ---------- camera
const cp = new THREE.Vector3(0, 4, 12), cl = new THREE.Vector3(0, 1, 0); let cyaw = PI / 2, cdir = 0, shake = 0;
function camera(v, dt) {
  const m = v.p[mySlot] || null, b = v.b; let T, L, fov = 44;
  if (opt.cam === 'player' && m) {
    const team = m.team, poss = v.po, want = poss === team ? (team ? -PI / 2 : PI / 2) : (team ? PI / 2 : -PI / 2); if (!cdir) { cyaw = want; cdir = 1; } cyaw = wrap(cyaw + clamp(wrap(want - cyaw), -1, 1) * min(1, dt * 3.4)); const fx = sin(cyaw), fz = cos(cyaw), hx = Math.sign(fx) * 12.7;
    const bx = clamp(b.x, m.x - 9, m.x + 9), w = b.h === mySlot ? 0 : 0.28, X = lerp(m.x, bx, w), Z = lerp(m.z, b.z, w), beh = (b.x - m.x) * fx < -1 ? min(6, -(b.x - m.x) * fx) : 0, D = 7.9 + beh * 0.55;
    T = [m.x - fx * D, 3.75 + beh * 0.2, lerp(m.z, Z, 0.35) * 0.95 - fz * D]; const toH = clamp(1 - abs(hx - m.x) / 15, 0, 1); L = [lerp(X + fx * 4.2, hx, toH * 0.3), 1.2 + toH * 0.4, lerp(m.z, Z * 0.6, 0.5)]; fov = W < H ? 64 : 46;
  } else { const x = clamp(b.x * 0.8, -9.2, 9.2); T = [x, 6.6, HW + 9.4]; L = [x * 1.04, 0.9, -0.6]; fov = W < H ? 60 : 36; cyaw = PI; }
  const k = min(1, dt * 5.5); cp.lerp(new THREE.Vector3(...T), k); cl.lerp(new THREE.Vector3(...L), min(1, dt * 6.5)); cam.position.copy(cp); if (shake > 0.002) { cam.position.y += sin(performance.now() * 0.07) * shake; shake *= Math.exp(-dt * 7); } cam.lookAt(cl); cam.updateMatrixWorld(); if (abs(cam.fov - fov) > 0.1) { cam.fov = lerp(cam.fov, fov, min(1, dt * 4)); cam.updateProjectionMatrix(); }
}

// ---------- controls
const keys = {}; let pad = { on: false }, tm = { x: 0, z: 0, spr: 0, sh: 0 }, shT = 0, shDown = false, meter = null;
const camVec = (r, f) => { const s = sin(cyaw), c = cos(cyaw); return [f * s - r * c, f * c + r * s]; }; // right and forward on screen to court directions
function finish(kd) { // the layup and dunk buttons
  const m = view?.p[mySlot]; if (shDown || !m || view.b.h !== mySlot || view.ph !== 'live') return;
  if (shotKind({ ...m, in: { ...inp, kd } }) < 0) return callout(kd !== 2 ? 'Too far for that shot' : dunkRange(m) ? 'Too far to dunk' : 'This build can\'t dunk', kd !== 2 || dunkRange(m) ? 'Get closer to the rim' : 'Try a layup');
  pressShoot(kd);
}
function pressShoot(kd = 0) { if (shDown) return; inp.kd = kd; shDown = true; shT = performance.now(); inp.sh = 1; inp.rh = 0; inp.shn++; const m = view?.p[mySlot]; meter = null; if (m && view.ph === 'ft') { if (view.f[0] === mySlot && view.f[1] && view.b.h === mySlot && m.act === 0) meter = { k: ACT.SHOT, ft: 1, t0: shT, T: idealT(m), sv: 0 }; } else if (m && view.b.h === mySlot && view.ph === 'live' && (m.act === 0 || m.act === 7)) { const o = { ...m, in: inp, sv: hypot(m.vx, m.vz) }, k0 = shotKind(o), k = k0 >= 0 && shotStyle(o, k0) ? ACT.SHOT : k0, D = hypot(m.x - hoopX(m.team), m.z); meter = k === ACT.SHOT ? { k, t0: shT, T: idealT(o), sv: o.sv } : k === ACT.LAYUP ? { k, t0: shT, T: clamp(D / 5.2, 0.4, 0.66) * 0.8 } : null; } }
function liftShoot() { if (!shDown) return; shDown = false; inp.rh = max(0.001, (performance.now() - shT) / 1000); inp.sh = 0; if (meter && !meter.end) { meter.end = inp.rh; meter.tEnd = performance.now(); } }
const tap = { pass() { inp.ps++; }, move() { view && view.b.h === mySlot ? inp.mv++ : view && view.po !== view.p[mySlot]?.team ? inp.st++ : inp.ps++; }, steal() { inp.st++; }, screen() { inp.cs++; }, lob() { inp.lb++; }, power() { const m = view?.p[mySlot]; if (!m) return; if (m.pw === 100) inp.ab++; else if (!m.pon) callout('Not ready yet', 'Good plays fill the bar'); } };
function act(k) { const has = view?.b.h === mySlot, off = view && view.po === view.p[mySlot]?.team; if (k === 'e') off ? tap.pass() : tap.steal(); else if (k === 'q') has ? inp.mv++ : 0; else if (k === 'r') tap.screen(); else if (k === 'v') tap.lob(); else if (k === 'x') tap.power(); }
// The buttons as NBA 2K lays them out. What each one does depends on who has the ball.
const twoK = () => opt.keys !== 'simple', mine = () => view?.b.h === mySlot, offense = () => view && view.po === view.p[mySlot]?.team, loose = () => view && view.b.h < 0 && view.b.to < 0;
let iconT = 0, shiftOff = 0; const iconOn = () => iconT > performance.now() && mine(), ICON = ['A', 'B', 'X', 'Y'], iconMates = v => v.p.filter(q => q.team === v.p[mySlot]?.team && q.id !== mySlot);
function icon(k) { const o = view && iconMates(view)[k]; if (o && mine()) { inp.it = o.id; inp.ip++; } iconT = 0; }
const btn = {
  shoot() { const m = view?.p[mySlot]; if (!m) return; if (mine()) { const d = hypot(m.x - hoopX(m.team), m.z); pressShoot(view.ph === 'live' && inp.spr && d < dunkRange(m) ? 2 : 0); } else if (!offense()) tap.steal(); },
  pass() { if (offense() || mine()) tap.pass(); }, bounce() { if (mine()) inp.bp++; },
  lob() { if (mine()) tap.lob(); else if (loose() || !offense()) pressShoot(); else tap.lob(); }, icon() { iconT = iconOn() ? 0 : performance.now() + 3000; }
};
// The dribble stick: flick it for a move, hold it to shoot. Keys and the right stick both feed it.
const rs = { on: 0, t: 0, x: 0, y: 0, m: 0, a: 0, sw: 0, held: 0 };
function move(kind, dx, dz) { const l = hypot(dx, dz) || 1; inp.dm = kind + 1; inp.dx = dx / l; inp.dz = dz / l; inp.mv++; }
function flick(x, y) {
  const m = view.p[mySlot], hx = hoopX(m.team), out = (m.side ? 1 : -1) * x, l = hypot(x, y), u = y / l, o = out / l; // out > 0 is the ball-hand side
  if (abs(o) < 0.42) return u < 0 ? move(1, m.x - hx, m.z) : move(3, hx - m.x, -m.z); if (o > 0) return move(3, ...camVec(x * 0.35, 1));
  move(u > 0.35 ? 0 : u < -0.35 ? 4 : 5, ...camVec(Math.sign(x), 0.3));
}
function holdStick(x, y) {
  const m = view.p[mySlot], d = hypot(m.x - hoopX(m.team), m.z), l = hypot(x, y); if (view.ph !== 'live') return pressShoot(); if (inp.d) return pressShoot(); if (inp.spr && d < dunkRange(m)) return finish(2);
  if (y / l < -0.5) return finish2(d < 5.5 && d > 1.2 && hypot(m.vx, m.vz) > 1.8 ? 3 : 0); if (d >= LAYUP_R) return pressShoot(); if (abs(x) / l > 0.75) { [inp.dx, inp.dz] = camVec(Math.sign(x), 0); return finish(4); } finish(1);
}
const finish2 = kd => kd ? finish(kd) : pressShoot();
function stick(x, y, now) {
  const m = hypot(x, y); inp.hu = !mine() && !offense() && y > 0.45 ? 1 : 0;
  if (m > 0.55) {
    const a = atan2(x, y); if (!rs.on) Object.assign(rs, { on: 1, t: now, x, y, m, a, sw: 0, held: mine() ? 0 : 3 }); else { rs.sw += wrap(a - rs.a); rs.a = a; if (m >= rs.m - 0.05) Object.assign(rs, { x, y, m }); }
    if (!rs.held && mine()) { if (abs(rs.sw) > 2.2) { rs.held = 2; move(2, ...camVec(Math.sign(rs.sw) * 0.6, 1)); } else if (now - rs.t > 190) { rs.held = 1; holdStick(rs.x, rs.y); } }
  } else if (rs.on) { rs.on = 0; if (rs.held === 1) liftShoot(); else if (!rs.held && mine() && view.ph === 'live') flick(rs.x, rs.y); }
}
const codeOf = e => e.code || (e.key === ' ' ? 'Space' : e.key.length === 1 ? 'Key' + e.key.toUpperCase() : e.key === 'Shift' || e.key === 'shift' ? 'ShiftLeft' : e.key), on = (...c) => c.some(k => keys[k]);
const UP = ['Numpad8', 'KeyI'], LEFT = ['Numpad4', 'KeyJ'], RIGHT = ['Numpad6', 'KeyL'], DOWN = ['Numpad2', 'Comma'];
const DOWN2K = { Numpad5: btn.shoot, KeyK: btn.shoot, Space: btn.pass, Numpad1: btn.bounce, KeyU: btn.bounce, Numpad3: btn.lob, KeyO: btn.lob, NumpadAdd: btn.icon, KeyP: btn.icon, Tab: tap.screen, KeyX: tap.power, KeyF: () => finish(1), KeyG: () => finish(2), KeyT: () => $('box').hidden ? showBox() : hideBox(), Digit1: () => icon(0), Digit2: () => icon(1), Digit3: () => icon(2), Digit4: () => icon(3) };
const SIMPLE = { Space: () => pressShoot(), KeyF: () => finish(1), KeyG: () => finish(2), Tab: DOWN2K.KeyT, KeyE: () => act('e'), KeyQ: () => { if (mine()) { inp.dm = 0; act('q'); } }, KeyR: () => act('r'), KeyV: () => act('v'), KeyX: tap.power };
const HOLD = ['Numpad5', 'KeyK', 'Space', 'Numpad3', 'KeyO', 'KeyF', 'KeyG']; let shiftT = 0;
addEventListener('keydown', e => {
  if (e.target.matches?.('input:not([type=checkbox]),select')) return; const k = codeOf(e); if (screen !== 'game') return; if (k.startsWith('Numpad') || ['Space', 'Tab', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k) && (k !== 'Enter' || $('menu').hidden && $('box').hidden)) e.preventDefault(); if (e.repeat) return;
  if (k.startsWith('Numpad') && shiftT) { clearTimeout(shiftT); shiftT = 0; keys.ShiftLeft = 1; shiftOff = 1; } // Windows lets go of Shift when a number pad key goes down
  keys[k] = 1; if (k === 'Escape') return togMenu(); if (!$('menu').hidden) return; if (k === 'KeyC') return swapCam(); if (k === 'KeyM') return mute(); (twoK() ? DOWN2K : SIMPLE)[k]?.();
});
addEventListener('keyup', e => { const k = codeOf(e); if (k === 'ShiftLeft' && twoK()) { clearTimeout(shiftT); shiftT = setTimeout(() => { shiftT = 0; if (!['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad8', 'NumpadAdd'].some(q => keys[q])) keys.ShiftLeft = 0; else shiftOff = 1; }, 50); return; } keys[k] = 0; if (shiftOff && k.startsWith('Numpad')) setTimeout(() => { if (shiftOff) { shiftOff = 0; keys.ShiftLeft = 0; } }, 60); if (HOLD.includes(k) && !on(...HOLD)) liftShoot(); });
addEventListener('keydown', e => { if (codeOf(e) === 'ShiftLeft') { shiftOff = 0; clearTimeout(shiftT); shiftT = 0; } }, true);
addEventListener('blur', () => { for (const k in keys) keys[k] = 0; rs.on = 0; liftShoot(); });
function gamepad() {
  const p = [...(navigator.getGamepads?.() || [])].find(q => q && q.connected && q.buttons.length > 9); if (!p) { pad.on = false; return; } const b = i => p.buttons[i]?.pressed, dz = v => abs(v) < 0.18 ? 0 : v, was = pad.b || {}, e = i => b(i) && !was[i]; pad.x = dz(p.axes[0]); pad.y = dz(p.axes[1]); pad.rx = dz(p.axes[2] || 0); pad.ry = -dz(p.axes[3] || 0);
  if (abs(pad.x) + abs(pad.y) + abs(pad.rx) + abs(pad.ry) > 0 || p.buttons.some(q => q.pressed)) pad.on = true; pad.spr = b(7); pad.d = b(6); pad.tc = b(1);
  if (screen === 'game' && $('menu').hidden) {
    if (iconOn() && [0, 1, 2, 3].some(e)) icon([0, 1, 2, 3].find(e)); else { if (e(0)) btn.pass(); if (e(1)) btn.bounce(); if (e(2)) btn.shoot(); if (e(3)) btn.lob(); }
    if (was[2] && !b(2) || was[3] && !b(3)) liftShoot(); if (e(4)) tap.screen(); if (e(5)) btn.icon(); if (e(10) || e(11)) tap.power(); if (e(12)) swapCam(); if (e(8)) $('box').hidden ? showBox() : hideBox();
  }
  if (e(9) && screen === 'game') togMenu(); pad.b = Object.fromEntries(p.buttons.map((q, i) => [i, q.pressed]));
}
function readMove() {
  let r = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0), f = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0); const l = hypot(r, f), k2 = twoK(); if (l > 1) { r /= l; f /= l; } if (pad.on && !r && !f) { r = pad.x; f = -pad.y; } if (!r && !f) { r = tm.x; f = -tm.z; } if (!$('menu').hidden) r = f = 0; [inp.mx, inp.mz] = camVec(r, f);
  inp.spr = (k2 ? on('NumpadEnter', 'Enter', 'ShiftRight') : on('ShiftLeft', 'ShiftRight')) || pad.on && pad.spr || tm.spr ? 1 : 0; const off = offense(), guard = k2 ? on('ShiftLeft') : on('KeyQ'), post = k2 ? on('ShiftLeft') : on('KeyZ');
  inp.tc = !off && !mine() && (k2 && on('Numpad1', 'KeyU') || pad.on && pad.tc) ? 1 : 0; inp.d = off ? mine() && (post || pad.on && pad.d) ? 1 : 0 : guard || inp.tc || pad.on && pad.d || touch && !tm.spr ? 1 : 0;
  let x = k2 ? (on(...RIGHT) ? 1 : 0) - (on(...LEFT) ? 1 : 0) : 0, y = k2 ? (on(...UP) ? 1 : 0) - (on(...DOWN) ? 1 : 0) : 0; if (!x && !y && pad.on) { x = pad.rx; y = pad.ry; } if (!$('menu').hidden) x = y = 0; stick(x, y, performance.now());
}
if (touch) {
  $('touch').hidden = false; const st = $('stick'), nub = st.firstElementChild; const mv = e => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), z = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = max(1, hypot(x, z)); tm.x = x / l; tm.z = z / l; nub.style.transform = `translate(${tm.x * 40}px,${tm.z * 40}px)`; }, end = () => { tm.x = tm.z = 0; nub.style.transform = ''; };
  st.onpointerdown = e => { st.setPointerCapture(e.pointerId); mv(e); }; st.onpointermove = e => { if (st.hasPointerCapture(e.pointerId)) mv(e); }; st.onpointerup = st.onpointercancel = end;
  const hold = (id, d, u) => { const b = $(id); b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); d(); }; b.onpointerup = b.onpointercancel = () => u?.(); }; hold('tS', () => pressShoot(), liftShoot); hold('tL', () => finish(1), liftShoot); hold('tD', () => finish(2), liftShoot); hold('tO', tap.lob); hold('tX', tap.power); hold('tP', () => act('e')); hold('tM', () => act('q')); hold('tR', () => tm.spr = 1, () => tm.spr = 0);
}

// ---------- events: sounds, callouts, feed
let exc = 0.12; const nm = i => roster[i]?.n || 'Player'; let relTxt = null, oopT = -1e9;
function callout(t, s) { const c = $('call'); c.replaceChildren(t); if (s) { const e = document.createElement('small'); e.textContent = s; c.append(e); } c.classList.remove('go'); void c.offsetWidth; c.classList.add('go'); }
function feed(t) { const d = document.createElement('div'); d.textContent = t; $('feed').append(d); while ($('feed').children.length > 4) $('feed').firstChild.remove(); setTimeout(() => d.remove(), 5000); }
function onEvent(e) {
  if (screen !== 'game') return; const mine = e.p === mySlot && mySlot >= 0, home = e.team === 0 || roster[e.p] && e.p < roster.length / 2;
  switch (e.k) {
    case 'bounce': snd.sfx('bounce', clamp(e.v / 7, 0.1, 1)); break; case 'rim': snd.sfx('rim', clamp(e.v / 6, 0.2, 1)); shake = max(shake, 0.004); break; case 'board': snd.sfx('board', 0.8); break; case 'pass': snd.sfx('pass'); break; case 'move': snd.sfx('squeak', 1.4); break;
    case 'score': arena.swish(e.team ? -1 : 1, e.kind === 'dunk' ? 1.5 : 1); snd.sfx('net', e.sw ? 1 : 0.6); exc = home && e.v > 1 ? (e.v === 3 || e.kind === 'dunk' ? 0.75 : 0.45) : 0.15; setTimeout(() => exc = 0.12, 3200); snd.crowd(home && e.v > 1 ? 0.42 : 0.12); setTimeout(() => snd.crowd(0.16), 3500); if (home && (e.v === 3 || e.kind === 'dunk')) snd.clip(Math.random() < 0.5 ? 'roar1' : 'roar2', 0.55); else if (home) snd.clip('clap', 0.28);
      if (e.p >= 0) feed(`${nm(e.p)}  +${e.v}${['dunk', 'hook', 'floater'].includes(e.kind) ? '  ' + e.kind : e.kind === 'fade' ? '  fadeaway' : ''}${e.as >= 0 ? `  (${nm(e.as)} assist)` : ''}`); if (performance.now() - oopT < 1500) { /* the alley-oop call is still up */ } else if (mine) callout(e.a1 ? 'And one!' : e.v === 1 ? 'Good!' : e.v === 3 ? 'Three!' : e.kind === 'dunk' ? 'Slam!' : 'Bucket!', e.as >= 0 ? `From ${nm(e.as)}` : ''); else if (e.as === mySlot && mySlot >= 0) callout('Dime!', `${nm(e.p)} finishes`); break;
    case 'dunk': snd.sfx('slam'); shake = 0.07; break; case 'block': snd.sfx('slap'); snd.clip('ooh1', 0.7); callout({ snatch: 'Snatched!', tip: 'Tipped!', chase: 'Chase-down!' }[e.how] || 'Rejected!', `${nm(e.p)} on ${nm(e.s)}`); if (men[e.p]) men[e.p].sw = e.how === 'snatch' ? 0 : 0.28; shake = 0.03; break;
    case 'foul': snd.sfx('whistle'); feed(`Foul on ${nm(e.p)}`); callout(e.how === 'charge' ? 'Charge!' : e.how === 'shot' ? 'Shooting foul' : e.how === 'bonus' ? 'Foul: bonus free throws' : 'Reach-in foul', `${nm(e.p)} on ${nm(e.s)}`); break;
    case 'ftup': if (mine) callout(`Free throw ${e.f} of ${e.n}`, touch ? 'Hold Shoot, let go in the green' : `Hold ${pad.on ? 'X' : 'Space'}, let go in the green`); else if (e.f === 1) callout('Free throws', `${nm(e.p)}, ${e.n} shot${e.n > 1 ? 's' : ''}`); break;
    case 'oop': oopT = performance.now(); callout('Alley-oop!', `${nm(e.o)} to ${nm(e.p)}`); break; case 'lob': snd.sfx('pass'); break;
    case 'power': { const a = attrsOf(e.p).ab; if (a) { callout(a[0] + '!', mine ? a[1] : nm(e.p)); snd.sfx('green'); snd.clip('wow', 0.5); } break; } case 'steal': snd.sfx('slap'); snd.clip('gasp', 0.45); feed(`${nm(e.p)} steal`); if (mine) callout('Picked!'); break;
    case 'ankle': snd.clip('ooh2', 0.8); if (mine || e.o === mySlot) callout('Ankles!', `${nm(e.p)} drops ${nm(e.o)}`); break; case 'reb': if (mine) feed(e.o ? 'Your offensive board' : 'Your board'); break; case 'whistle': snd.sfx('whistle'); callout(e.txt, e.p >= 0 ? nm(e.p) : ''); break; case 'buzzer': snd.sfx('buzzer'); break;
    case 'rel': if (mine) { relTxt = { t: performance.now(), a: e.txt, c: e.c, g: e.g, f: e.f, n: e.n }; if (e.f) $('call').classList.remove('go'); if (e.g) snd.sfx('green'); if (meter) meter.g = e.g; } break;
    case 'final': setTimeout(() => { if (screen === 'game') showBox(true); }, 1800); break;
  }
}

// ---------- drawing over the court
const pv = new THREE.Vector3(), proj = (x, y, z) => { pv.set(x, y, z).project(cam); return pv.z < 1 ? [(pv.x + 1) / 2 * W, (1 - pv.y) / 2 * H] : null; };
function overlay(v, now) {
  g.clearRect(0, 0, W, H); g.textAlign = 'center'; const F = (s, w = 700) => g.font = `${w} ${s}px "Barlow Condensed",Impact,sans-serif`, m = v.p[mySlot];
  const label = (t, x, y, bg, fg, s = 17) => { F(s); const w = g.measureText(t).width + 12; g.fillStyle = bg; g.beginPath(); g.roundRect(x - w / 2, y - s, w, s + 6, 4); g.fill(); g.fillStyle = fg; g.fillText(t, x, y); };
  for (const s of v.p) { const r = roster[s.id], hum = r?.c; if (!hum && !(s.id === v.b.h) && !s.call) continue; const q = proj(s.x, s.y + (r.h || 2) + 0.28, s.z); if (!q) continue; if (s.id !== mySlot) label(hum ? r.n : r.n.split(' ').pop(), q[0], q[1], s.team ? '#8e1c22cc' : '#0b4f6ccc', '#fff', hum ? 18 : 15); if (s.pon > 0 && s.id !== mySlot && s.at_.ab) label(s.at_.ab[0], q[0], q[1] - 26, '#ffd166', '#1a1303', 17); else if (s.call) label(s.wl ? 'Lob!' : 'Ball!', q[0], q[1] - 26, '#ffd166', '#1a1303', 19); }
  if (!m) return; const pt = v.b.h === mySlot && m.act === 0 && v.ph === 'live' ? pickPass({ ...m, in: inp }, v.p) : null; passRing.visible = !!pt; if (pt) { passRing.position.x = pt.x; passRing.position.z = pt.z; }
  myRing.visible = true; myRing.position.x = m.x; myRing.position.z = m.z; const mk = v.p[(mySlot + v.p.length / 2) % v.p.length]; markRing.visible = v.po !== m.team && v.ph === 'live'; markRing.position.x = mk.x; markRing.position.z = mk.z;
  const q = proj(m.x, 0, m.z); if (q) { const w = 54, y = min(H - 134, q[1] + 16); g.fillStyle = '#0009'; g.fillRect(q[0] - w / 2, y, w, 5); g.fillStyle = m.stam > 0.3 ? '#ffd166' : '#ff5a4f'; g.fillRect(q[0] - w / 2, y, w * m.stam, 5);
    const ab = m.at_.ab; if (ab) { const on = m.pon > 0, full = m.pw === 100, k = on ? m.pon / POWER_T : min(1, m.pw / 100), W2 = 92; g.fillStyle = '#000b'; g.fillRect(q[0] - W2 / 2, y + 9, W2, 9); g.fillStyle = on || full ? '#5fe3ff' : '#2f93b8'; g.fillRect(q[0] - W2 / 2, y + 9, W2 * k, 9); if (on) label(`${ab[0]} ${Math.ceil(m.pon)}`, q[0], y + 40, '#5fe3ff', '#04151e', 17); else if (full) label(touch ? `${ab[0]} ready` : `${pad.on ? 'Click a stick' : 'X'}: ${ab[0]}`, q[0], y + 40, '#04151ee0', '#5fe3ff', 17); } }
  if (iconOn()) iconMates(v).forEach((o, k) => { const q = proj(o.x, o.y + (roster[o.id].h || 2) + 0.55, o.z); if (q) label(pad.on ? ICON[k] : String(k + 1), q[0], q[1], '#ffd166', '#1a1303', 24); });
  if (m.key && v.ph === 'live') { const q = proj(m.x, m.y + 2.6, m.z); if (q) label('Get out of the key', q[0], q[1], '#ff5a4f', '#fff', 20); }
  // shot meter: fill to the marked window, then let go
  if (meter && !meter.ft && meter.end == null && (m.act === ACT.SHOT || m.act === ACT.LAYUP) && m.at < 0.3) { meter.k = m.act; meter.T = m.act === ACT.SHOT ? idealT({ ...m, sk: m.mk & 3 }) : m.dur * 0.8; } // the host decides which shot it is
  if (meter) {
    const t = meter.end ?? (now - meter.t0) / 1000, dead = meter.end != null && now - meter.tEnd > 750 || t > meter.T * 1.6; if (dead || (now - meter.t0 > 450 && v.b.h !== mySlot && meter.end == null)) meter = null; else {
      const q = proj(m.x, m.y + 1.25, m.z); if (q) { const R = clamp(H * 0.085, 48, 84), x = q[0], y = q[1], full = meter.T * 1.4, A = u => PI * 0.36 - clamp(u / full, 0, 1) * PI * 0.72, hw = meter.ft ? ftWindow(m) : meter.k === ACT.SHOT ? windowHalf({ ...m, sk: m.act === ACT.SHOT ? m.mk & 3 : 0, sv: meter.sv }, m.contest) : 0.075; g.lineCap = 'butt'; const arc = (a, b, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, R, A(a), A(b), true); g.stroke(); };
        arc(0, full, '#05080ccc', 15); arc(meter.T - hw, meter.T + hw, '#3ddc68', 11); const c = meter.g ? '#3ddc68' : '#fff'; arc(0, min(t, full), c, 6); arc(min(t, full) - 0.008, min(t, full) + 0.008, c, 17); } }
  }
  if (relTxt && now - relTxt.t < 1500) { const q = proj(m.x, m.y + 2.75, m.z); if (q) { label(relTxt.a, q[0], q[1], relTxt.g ? '#1f9d47' : '#05080cd9', '#fff', 24); label(relTxt.f ? `Free throw ${relTxt.f} of ${relTxt.n}` : relTxt.c < 12 ? 'Wide open' : relTxt.c < 35 ? `Open, ${relTxt.c}% contest` : `${relTxt.c}% contested`, q[0], q[1] + 26, '#05080cb0', '#fff', 15); } }
}
let hk = ''; const clk = c => c >= 60 ? `${Math.floor(c / 60)}:${String(Math.floor(c % 60)).padStart(2, '0')}` : c.toFixed(1), qn = q => q > 4 ? 'OT' : 'Q' + q;
function hud(v) { const k = [v.s, v.q, clk(v.c), v.sc, v.po, v.ph].join(); if (k === hk) return; hk = k; const b = $('bug'); b.querySelector('.a b').textContent = TEAMS[0].short; b.querySelector('.b b').textContent = TEAMS[1].short; b.querySelector('.a span').textContent = v.s[0]; b.querySelector('.b span').textContent = v.s[1]; b.querySelector('.a').classList.toggle('on', v.po === 0); b.querySelector('.b').classList.toggle('on', v.po === 1); b.querySelector('em').textContent = v.ph === 'over' ? 'Final' : qn(v.q); b.querySelector('strong').textContent = clk(v.c); $('sc').textContent = v.sc; $('sc').className = v.sc <= 5 ? 'low' : ''; arena.board(v.s, v.ph === 'over' ? 'FINAL' : qn(v.q), clk(v.c)); }
let tipT = 0; function tips(v, now) { if (now < tipT) return; tipT = now + 250; const m = v.p[mySlot]; let t = ''; if (!m) t = 'You are watching. Open Menu to leave.'; else if (!touch && (v.ph === 'ft' || now - gameT < 90000)) {
    const p = pad.on, k2 = twoK(), S = p ? 'X' : k2 ? 'K or numpad 5' : 'Space', has = v.b.h === mySlot;
    if (v.ph === 'ft') t = v.f[0] === mySlot ? `Your free throws. Hold ${S}, let go in the green` : 'Free throws. If the last one misses, go get the rebound';
    else if (has) t = p ? 'Hold X to shoot. Flick the right stick to dribble. A passes, B bounces it, Y lobs, LT posts up, RT sprints' : k2 ? 'Hold K (numpad 5) to shoot. Tap I J L comma (numpad 8 4 6 2) to dribble. Space passes, O lobs, Left Shift posts up, Enter sprints' : 'Hold Space to shoot. E passes, V lobs, Q dribbles, F lays it up, G dunks, Z posts up, Shift sprints';
    else if (v.po === m.team) t = p ? 'A calls for the ball, Y calls for a lob, LB sets up a screen' : k2 ? 'Space calls for the ball, O calls for a lob' : 'E calls for the ball, V calls for a lob';
    else t = p ? 'Guard the red ring. Hold LT to stay in front, X steals, Y blocks, right stick up raises your hands' : k2 ? 'Guard the red ring. Hold Left Shift to stay in front. K steals, O blocks, I raises your hands' : 'Guard the red ring. Hold Q to slide, E steals, Space jumps';
  } if ($('tip').textContent !== t) $('tip').textContent = t; if (touch && m) { const o = v.po === m.team; $('tS').textContent = v.b.h === mySlot ? 'Shoot' : 'Jump'; $('tL').hidden = $('tD').hidden = v.b.h !== mySlot || v.ph === 'ft'; $('tO').hidden = !o || v.ph === 'ft'; for (const id of ['tP', 'tM', 'tR']) $(id).hidden = v.ph === 'ft'; $('tX').hidden = m.pw !== 100; $('tP').textContent = v.b.h === mySlot ? 'Pass' : o ? 'Call' : 'Steal'; } }

// ---------- the frame
let prev = performance.now(), gameT = 0; const vb = new THREE.Vector3(), voff = new THREE.Vector3(); let held = false, mt = 0;
function build() { const n = roster.length; while (men.length > n) men.pop().dispose(); if (men.length && men[0]._n !== n) { men.forEach(m => m.dispose()); men = []; } roster.forEach((r, i) => { if (!men[i]) { men[i] = new Baller(i < n / 2 ? 0 : 1, r); men[i]._n = n; scene.add(men[i].root); } else men[i].dress(r); }); }
function frame(now) {
  const raw = (now - prev) / 1000, dt = min(0.05, raw); prev = now; mt += dt; gamepad();
  if (screen === 'game') {
    readMove(); view = sample(now, dt); if (view) { build(); const v = view; if (hero) hero.root.visible = false; let ball = null; for (const s of v.p) { const m = men[s.id]; m.root.visible = true; m.mood = v.ph === 'over' ? ((v.s[0] > v.s[1]) === (s.team === 0) ? 'dance' : 'no') : null; const b = m.update(dt, s, v, v.b.h === s.id); if (b) ball = b; }
      const t = vb.set(v.b.x, v.b.y, v.b.z); if (ball) t.copy(ball); const h = !!ball; if (h !== held || (h && v.b.h !== arena.hh)) { voff.copy(arena.ball.position).sub(t); if (voff.length() > 2.5) voff.set(0, 0, 0); if (h) snd.sfx('catch', 0.7); held = h; arena.hh = v.b.h; } voff.multiplyScalar(Math.exp(-dt * 16)); arena.ball.visible = true; arena.moveBall(t.x + voff.x, max(0.12, t.y + voff.y), t.z + voff.z, dt);
      camera(v, dt); overlay(v, now); hud(v); tips(v, now); } }
  else { // menus: your player at centre court
    g.clearRect(0, 0, W, H); myRing.visible = markRing.visible = passRing.visible = false; men.forEach(m => m.root.visible = false); arena.ball.visible = false; if (hero) { hero.root.visible = true; hero.mood = 'fold'; hero.dress(heroInfo()); hero.update(dt, { x: 0, z: 0, y: 0, yaw: 0.25 + sin(mt * 0.35) * 0.25, vx: 0, vz: 0, act: 0, at: 0 }, { b: { x: 0, y: 1.7, z: 5 } }, false); } const wide = W > 860; cam.fov = 32; cam.updateProjectionMatrix(); cam.position.set(wide ? -1.15 : 0, 1.5, wide ? 4.6 : 5.4); cam.lookAt(wide ? -1.15 : 0, wide ? 1.12 : 1.0, 0); cp.copy(cam.position); cdir = 0; }
  arena.update(dt, exc); gl.render(scene, cam);
  // drop the resolution if this device can't keep up
  if (raw < 0.2 && document.hasFocus()) { slow = lerp(slow, raw > 0.026 ? 1 : 0, 0.02); if (slow > 0.75) { slow = 0; if (opt.hi) { opt.hi = 0; arena.reflect(false); } else if (quality > 0.5) { quality -= 0.18; size(); } } }
}

// ---------- menus
const heroInfo = () => ({ n: prof.name || 'You', u: prof.num, l: [prof.skin, prof.hair, prof.acc], h: BUILDS[prof.build].h });
const KEYS = [['Move', 'WASD', 'WASD', 'Left stick'], ['Sprint', 'Enter, numpad Enter, Right Shift', 'Shift', 'RT'], ['Shoot, or shoot free throws', 'Hold K or numpad 5, let go in the green', 'Hold Space', 'Hold X, or hold right stick down'], ['Pump fake', 'Tap K', 'Tap Space', 'Tap X'], ['Layup', 'Hold I or numpad 8 near the rim, or F', 'F', 'Hold right stick up near the rim'], ['Dunk', 'Sprint and K near the rim, or G', 'G', 'RT and X near the rim'], ['Floater', 'Hold comma or numpad 2 while driving', '', 'Hold right stick down while driving'], ['Euro step', 'Hold J or L (numpad 4 or 6) near the rim', '', 'Hold right stick left or right near the rim'], ['Pass, or call for the ball', 'Space', 'E', 'A'], ['Bounce pass', 'U or numpad 1', '', 'B'], ['Lob, or call for one', 'O or numpad 3', 'V', 'Y'], ['Pick who to pass to', '1 to 4 (P shows the numbers)', '', 'RB, then their button'], ['Post up, protect the ball', 'Hold Left Shift', 'Hold Z', 'Hold LT'], ['Hook shot, fadeaway', 'Shoot while posting up', 'Shoot while posting up', 'Shoot while posting up'], ['Crossover, between the legs, behind the back', 'Tap I J L comma (numpad 8 4 6 2) away from your ball hand', 'Q with a direction', 'Flick right stick away from your ball hand'], ['Hesitation', 'Tap I, or toward your ball hand', 'Q toward the hoop', 'Flick right stick up'], ['Step-back', 'Tap comma or numpad 2', 'Q away from the hoop', 'Flick right stick down'], ['Spin move', 'Roll around the dribble keys', 'Q while sprinting', 'Rotate right stick'], ['Ask for a screen', 'Tab', 'R', 'LB'], ['Special ability', 'X when the bar is full', 'X', 'Click a stick'], ['Defense: stay in front', 'Hold Left Shift', 'Hold Q', 'Hold LT'], ['Defense: steal', 'K or numpad 5', 'E', 'X'], ['Defense: block, rebound', 'O or numpad 3', 'Space', 'Y'], ['Defense: hands up', 'Hold I or numpad 8', '', 'Hold right stick up'], ['Defense: take a charge', 'Hold U or numpad 1', '', 'Hold B'], ['Camera, stats, menu', 'C, T, Esc', 'C, Tab, Esc', 'D-pad up, View, Menu']];
const keyTable = () => `<p class="seg keysel"><button type="button" data-k="2k" aria-pressed="${twoK()}">2K-style keys</button><button type="button" data-k="simple" aria-pressed="${!twoK()}">Simple keys</button></p><table class="kt"><tr><th></th><th>Keyboard</th><th>Controller</th></tr>${KEYS.map(r => { const k = r[twoK() ? 1 : 2]; return `<tr><td>${r[0]}</td><td>${k ? `<kbd>${k}</kbd>` : ''}</td><td><kbd>${r[3]}</kbd></td></tr>`; }).join('')}</table>`;
const drawKeys = () => { $('keys').innerHTML = $('keys2').innerHTML = keyTable(); }; for (const id of ['keys', 'keys2']) $(id).onclick = e => { const k = e.target.dataset.k; if (k) { opt.keys = k; saveO(); drawKeys(); } };
function show(s) { screen = s; $('home').hidden = s !== 'home'; $('lobby').hidden = s !== 'lobby'; $('hud').hidden = s !== 'game'; $('menu').hidden = $('box').hidden = true; paused = false; if (s === 'game') { gameT = performance.now(); cdir = 0; hk = ''; document.activeElement?.blur(); } if (s === 'lobby') drawLobby(); if (s === 'home') drawHome(); }
function drawHome() {
  $('name').value = prof.name; $('num').value = prof.num; $('hair').value = prof.hair; $('acc').value = prof.acc; $('builds').innerHTML = Object.entries(BUILDS).map(([k, b]) => `<button type="button" data-b="${k}" aria-pressed="${k === prof.build}">${b.label}</button>`).join(''); const b = BUILDS[prof.build]; $('rates').innerHTML = [['Speed', b.spd], ['Threes', b.thr], ['Mid-range', b.mid], ['Finishing', b.fin], ['Dunks', b.dnk], ['Handles', b.hnd], ['Passing', b.pas], ['Steals', b.stl], ['Blocks', b.blk]].map(([n, v]) => `<div>${n} ${v}<i><u style="width:${v}%"></u></i></div>`).join('') + `<p><b>${b.ab[0]}</b> ${b.ab[1]}</p>`;
  $('skin').innerHTML = ['#d9a789', '#b98458', '#8d5a3a', '#684230', '#4a2e22'].map((c, i) => `<button type="button" data-s="${i}" aria-label="Skin tone ${i + 1}" aria-pressed="${i === prof.skin}" style="background:${c}"></button>`).join('');
  const c = location.hash.slice(1); $('acts').innerHTML = c ? `<button class="gold big" data-a="join">Join game ${esc(c.toUpperCase().slice(0, 12))}</button><button data-a="solo">Play the CPU</button><button class="ghost" data-a="new">New game</button>` : `<button class="gold big" data-a="new">Play with friends</button><button class="big" data-a="solo">Play the CPU</button>`;
}
$('builds').onclick = e => { const b = e.target.dataset.b; if (b) { prof.build = b; save(); drawHome(); } }; $('skin').onclick = e => { const s = e.target.dataset.s; if (s) { prof.skin = +s; save(); drawHome(); } }; const save = () => store.set('fc-prof', prof), saveO = () => store.set('fc-opt', opt);
$('name').oninput = e => { prof.name = str(e.target.value, 14); save(); }; $('num').oninput = e => { prof.num = clamp(parseInt(e.target.value) || 0, 0, 99); save(); }; $('hair').onchange = e => { prof.hair = +e.target.value; save(); }; $('acc').onchange = e => { prof.acc = +e.target.value; save(); }; $('prof').onsubmit = e => e.preventDefault();
$('acts').onclick = async e => {
  const a = e.target.dataset.a; if (!a) return; $('err').textContent = ''; snd.startSound(BASE).then(() => snd.setMuted(opt.muted)); if (!prof.name) { prof.name = 'Rookie'; save(); }
  sets = { n: opt.n, qlen: opt.qlen, diff: opt.diff }; if (a === 'solo') { solo = true; room = null; me = 'me'; makeSim(); sim.claim(1, me, cleanProf(prof)); syncRoster(); show('lobby'); return; }
  const btns = [...$('acts').children]; btns.forEach(b => b.disabled = true); const old = e.target.textContent; e.target.textContent = 'Connecting'; solo = false; code = a === 'new' ? newCode() : location.hash.slice(1).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  try { room = await openRoom(code, a === 'new'); me = room.me; if (location.hash.slice(1).toUpperCase() !== code) location.hash = code; hostSeen = performance.now();
    if (room.isHost) { makeSim(); sim.claim(0, me, cleanProf(prof)); room.on('state', onGuest).on('leave', onGone).on('lost', () => bye('The connection to the room was lost.')); pushRoster(); }
    else { match = -1; roster = []; room.on('state', onHost).on('lost', () => bye('The host left, so that game has ended.')); room.set({ k: 'c', pf: cleanProf(prof), want: [Date.now() % 1e6, -1] }); } show('lobby'); } catch (x) { room = null; $('err').textContent = x.message || 'Could not connect.'; }
  btns.forEach(b => b.disabled = false); e.target.textContent = old;
};
// change your name at any time, from the lobby or the in-game menu
function setName(v) { const n = str(v, 14); if (!n || n === prof.name) return; prof.name = n; save(); if (isHost()) { sim?.rename(me, n); room ? pushRoster() : syncRoster(); if (screen === 'lobby') drawLobby(); } else room.set({ pf: cleanProf(prof) }); }
for (const id of ['name2', 'name3']) $(id).onchange = e => setName(e.target.value);
function bye(t) { room?.close(); room = null; sim = null; running = false; roster = []; snaps = []; guests.clear(); mySlot = -1; meter = null; show('home'); $('err').textContent = t || ''; }
const linkOf = () => { if (onClaude()) return ''; return location.origin + location.pathname + location.search + '#' + code; };
function drawLobby() {
  if (document.activeElement !== $('name2')) $('name2').value = prof.name;
  $('invite').hidden = solo; $('link').value = linkOf() || 'Invite friends with Share, then send them its link'; $('copy').hidden = !linkOf(); $('cshare').hidden = !!linkOf(); const h = isHost(), n = roster.length / 2, hum = roster.filter(r => r.c).length; $('lobnote').textContent = !roster.length ? 'Waiting for the host.' : solo ? 'Take any spot. The CPU plays the other nine.'.replace('nine', roster.length === 10 ? 'nine' : 'five') : `${hum} ${hum === 1 ? 'person' : 'people'} here. CPUs fill the empty spots, and friends can join mid-game.`;
  $('teams').innerHTML = [0, 1].map(t => `<div class="team ${t ? 'b' : 'a'}"><h3>${TEAMS[t].name}</h3>${roster.slice(t * n, t * n + n).map((r, i) => { const id = t * n + i, mine = r.c === me; return `<button class="slot ${mine ? 'me' : r.c ? 'human' : ''}" data-i="${id}" ${r.c && !mine ? 'disabled' : ''}><b>${esc(r.s)}</b><span>${esc(r.n)}</span><small>${mine ? 'You' : r.c ? (r.c === room?.hostId ? 'Host' : 'Player') : 'CPU'}</small></button>`; }).join('')}</div>`).join('');
  const sel = (id, l, o) => `<label>${l}<select id="${id}" ${h ? '' : 'disabled'}>${o.map(([v, t]) => `<option value="${v}" ${+sets[id.slice(2)] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`; $('sets').innerHTML = sel('s-n', 'Players', [[5, '5 on 5'], [3, '3 on 3']]) + sel('s-qlen', 'Quarters', [[60, '1 minute'], [120, '2 minutes'], [180, '3 minutes'], [300, '5 minutes']]) + sel('s-diff', 'CPU level', [[0, 'Rookie'], [1, 'Pro'], [2, 'All-Star']]);
  $('start').disabled = !h; $('start').textContent = h ? 'Tip off' : 'Waiting for the host to start';
}
$('sets').onchange = e => { const k = e.target.id.slice(2); sets[k] = opt[k] = +e.target.value; saveO(); const old = sim.p.filter(p => p.ctl).map(p => [p.team, p.pos, p.ctl]); makeSim(); for (const [t, pos, c] of old) { const s = sim.p.find(p => p.team === t && p.pos === pos && !p.ctl)?.id ?? freeSlot(t); if (s >= 0) sim.claim(s, c, c === me ? cleanProf(prof) : guests.get(c)?.pf || cleanProf()); } room ? pushRoster() : (syncRoster(), drawLobby()); };
$('teams').onclick = e => { const b = e.target.closest('.slot'); if (!b || b.disabled) return; const i = +b.dataset.i; if (isHost()) { if (sim.claim(i, me, cleanProf(prof))) room ? pushRoster() : (syncRoster(), drawLobby()); } else room.set({ want: [Date.now() % 1e6, i] }); };
$('copy').onclick = $('link').onfocus = async e => { $('link').select(); if (e.type === 'click') { try { await navigator.clipboard.writeText($('link').value); } catch { document.execCommand('copy'); } $('copy').textContent = 'Copied'; setTimeout(() => $('copy').textContent = 'Copy link', 1600); } };
$('start').onclick = () => { if (!isHost()) return; running = true; acc = 0; room && pushRoster(); show('game'); }; $('leave').onclick = () => { bye(); try { history.replaceState(null, '', location.pathname + location.search); } catch { location.hash = ''; } drawHome(); };
function togMenu() { const o = $('menu').hidden; $('menu').hidden = !o; if (solo) paused = o; $('menut').textContent = solo ? 'Paused' : 'Menu'; $('minv').textContent = solo || !linkOf() ? '' : 'Friends can still join: ' + linkOf(); $('hiq').checked = !!opt.hi; $('name3').value = prof.name; } $('resume').onclick = $('bmenu').onclick = togMenu; $('quit').onclick = $('leave').onclick; $('hiq').onchange = e => { opt.hi = e.target.checked ? 1 : 0; saveO(); arena.reflect(opt.hi); };
function swapCam() { opt.cam = opt.cam === 'player' ? 'wide' : 'player'; cdir = 0; saveO(); } $('bcam').onclick = swapCam; function mute() { opt.muted = !opt.muted; snd.setMuted(opt.muted); $('bmute').textContent = opt.muted ? 'Sound off' : 'Sound on'; saveO(); } $('bmute').onclick = mute; $('bmute').textContent = opt.muted ? 'Sound off' : 'Sound on';
function showBox(fin) { if (sim) stats = sim.stats(); const n = roster.length / 2, s = view?.s || [0, 0], c = ['PTS', 'REB', 'AST', 'STL', 'BLK', 'FG', '3PT', 'FT', 'PF']; $('boxt').textContent = fin === true ? `${TEAMS[s[0] > s[1] ? 0 : 1].name} win ${max(...s)}-${min(...s)}` : 'Box score'; $('boxc').innerHTML = `<table class="bt">${[0, 1].map(t => `<thead><tr class="${t ? 'hb' : 'ha'}"><th>${TEAMS[t].name} ${s[t]}</th>${c.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${roster.slice(t * n, t * n + n).map((r, i) => { const q = (stats[t * n + i] || Array(12).fill(0)).map(Number); return `<tr class="${r.c ? 'h' : ''}"><td>${esc(r.n)}</td>${q.slice(0, 5).map(x => `<td>${x}</td>`).join('')}<td>${q[5]}/${q[6]}</td><td>${q[7]}/${q[8]}</td><td>${q[9] | 0}/${q[10] | 0}</td><td>${q[11] | 0}</td></tr>`; }).join('')}</tbody>`).join('')}</table>`; $('boxa').innerHTML = fin === true ? (isHost() ? '<button class="gold big" id="again">Run it back</button>' : '<p class="sub">The host can start another game.</p>') : ''; if ($('again')) $('again').onclick = () => { const old = sim.p.map(p => p.ctl); makeSim(); old.forEach((c, i) => { if (c) sim.claim(i, c, c === me ? cleanProf(prof) : guests.get(c)?.pf || cleanProf()); }); room ? pushRoster() : syncRoster(); show('lobby'); }; $('box').hidden = false; }
function hideBox() { $('box').hidden = true; } $('bbox').onclick = () => showBox(view?.ph === 'over'); $('boxx').onclick = hideBox;
addEventListener('hashchange', () => { if (screen === 'home') drawHome(); });

// ---------- start
(async () => {
  size(); let n = 0; const bar = document.querySelector('.bar i'); try { await Promise.race([Promise.all([document.fonts?.load('800 60px "Barlow Condensed"'), document.fonts?.load('700 20px "Barlow Condensed"')]), new Promise(r => setTimeout(r, 2500))]); } catch {}
  try { await loadKit(BASE, () => bar.style.width = 10 + ++n * 17 + '%'); } catch (e) { $('load').querySelector('p').textContent = 'The game files did not load. Refresh to try again.'; console.error(e); return; }
  arena = new Arena(scene, !!opt.hi); scene.add(myRing, markRing, passRing); hero = new Baller(0, heroInfo()); scene.add(hero.root); arena.board([0, 0], 'Q1', '2:00'); drawKeys(); platformRoom(); show('home'); gl.setAnimationLoop(frame); $('load').style.opacity = 0; setTimeout(() => $('load').remove(), 500);
})();
window.__fc = { opt, get v() { return view; }, get sim() { return sim; }, get inp() { return inp; }, get slot() { return mySlot; }, get screen() { return screen; }, get snaps() { return snaps; }, gl };
