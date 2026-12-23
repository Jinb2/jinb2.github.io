// Crowd recordings (public domain) plus generated ball, rim, net, whistle and buzzer sounds.
let X = null, out, noise, loop, bufs = {}, muted = false; const FILES = ['loop', 'roar1', 'roar2', 'ooh1', 'ooh2', 'gasp', 'wow', 'clap'];
export async function startSound(base) {
  if (X) { X.resume(); return; } X = new (window.AudioContext || window.webkitAudioContext)(); X.resume(); out = X.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(X.destination);
  noise = X.createBuffer(1, X.sampleRate, X.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  await Promise.all(FILES.map(async f => { try { bufs[f] = await X.decodeAudioData(await (await fetch(`${base}audio/${f}.mp3`)).arrayBuffer()); } catch {} }));
  if (bufs.loop) { const s = X.createBufferSource(); s.buffer = bufs.loop; s.loop = true; loop = X.createGain(); loop.gain.value = 0.16; s.connect(loop).connect(out); s.start(); }
}
export const setMuted = m => { muted = m; if (out) out.gain.value = m ? 0 : 0.8; }; export const crowd = v => { if (loop) loop.gain.setTargetAtTime(v, X.currentTime, 0.6); };
export function clip(n, v = 0.5) { if (!X || !bufs[n]) return; const s = X.createBufferSource(), g = X.createGain(); s.buffer = bufs[n]; g.gain.value = v; s.connect(g).connect(out); s.start(); }
const env = (v, a, d) => { const g = X.createGain(), t = X.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(out); return g; };
const tone = (f, f2, v, d, type = 'sine') => { const o = X.createOscillator(), t = X.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); o.connect(env(v, 0.002, d)); o.start(); o.stop(t + d + 0.05); };
const hiss = (f, q, v, d, type = 'bandpass') => { const s = X.createBufferSource(), b = X.createBiquadFilter(); s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(env(v, 0.004, d)); s.start(0, Math.random() * 0.5, d + 0.1); };
export function sfx(k, v = 1) {
  if (!X || X.state !== 'running') return;
  if (k === 'bounce') { tone(150, 62, 0.42 * v, 0.11); hiss(700, 0.8, 0.13 * v, 0.04); }
  else if (k === 'rim') { for (const f of [412, 655, 1040]) tone(f, f * 0.985, 0.11 * v, 0.32, 'triangle'); hiss(1800, 1, 0.12 * v, 0.05); }
  else if (k === 'board') { tone(190, 120, 0.4 * v, 0.13, 'triangle'); hiss(500, 1, 0.2 * v, 0.08); }
  else if (k === 'net') { hiss(3300, 0.7, 0.5 * v, 0.2); hiss(1700, 1, 0.22 * v, 0.28); }
  else if (k === 'pass') hiss(900, 1.2, 0.1 * v, 0.07); else if (k === 'catch') { tone(210, 120, 0.13 * v, 0.06); hiss(1200, 1, 0.1 * v, 0.03); }
  else if (k === 'squeak') tone(1500 + Math.random() * 900, 2300 + Math.random() * 700, 0.022 * v, 0.07, 'triangle');
  else if (k === 'slam') { tone(95, 40, 0.8, 0.3); hiss(400, 0.6, 0.5, 0.15); sfx('rim', 1.1); }
  else if (k === 'slap') { hiss(1500, 0.8, 0.5, 0.06); tone(260, 130, 0.3, 0.07); }
  else if (k === 'whistle') { for (const t of [0, 0.16]) setTimeout(() => { tone(2850, 2790, 0.09, 0.13, 'square'); tone(2990, 2930, 0.07, 0.13, 'sine'); }, t * 1000); }
  else if (k === 'buzzer') { for (const f of [233, 294]) { const o = X.createOscillator(), g = X.createGain(), t = X.currentTime; o.type = 'sawtooth'; o.frequency.value = f; g.gain.setValueAtTime(0.13, t); g.gain.setValueAtTime(0.13, t + 1); g.gain.linearRampToValueAtTime(0, t + 1.1); o.connect(g).connect(out); o.start(); o.stop(t + 1.2); } }
  else if (k === 'green') { tone(880, 880, 0.1, 0.12); setTimeout(() => tone(1320, 1320, 0.1, 0.22), 70); } else if (k === 'tick') tone(1200, 1200, 0.05, 0.04, 'square');
}
