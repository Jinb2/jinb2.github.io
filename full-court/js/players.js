// Player models: public-domain Quaternius body and animation clips, plus generated uniforms and hand-written basketball poses.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { clone as skClone } from '../vendor/SkeletonUtils.js';
import MOVES from '../assets/moves.js';
import { ACT, TEAMS, MOVE_T, wrap, clamp, idealT, hoopX, RIMX, RIMY } from './sim.js';
const V = THREE.Vector3, Q = THREE.Quaternion, { sin, cos, abs, max, min, PI, hypot, atan2 } = Math;
const lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const SKIN = ['#ffffff', '#d8ae8c', '#a9775a', '#8a5c48', '#6e4839'];
const HAIR = ['#14100e', '#1b1411', '#2b1a10', '#0d0b0a'];

// Shapes of the uniform, in the model's rest pose. Shared by cloth and skin, so skin under cloth is never drawn.
const CUT = `
float jerseyF(vec3 p){ float ax=abs(p.x);
  float arm = 0.158 + 0.05*smoothstep(1.36,1.22,p.y) - ax; if(p.y<1.27) arm=0.4-ax;
  float neck = (p.z>-0.02 ? 1.405 + ax*ax*9.0 : 1.485 + ax*ax*2.0) - p.y; neck = ax<0.095? neck : 1.6-p.y;
  float shoulder = ax - 0.07; if(p.y>1.40) arm=min(arm, shoulder + (p.z>-0.02? 1.44-p.y : 1.50-p.y)*1.0 + 0.02);
  return min(min(arm,neck), p.y-0.93); }
float shortsF(vec3 p){ return min(1.045-p.y, min(p.y-(0.545), 0.32-abs(p.x))); }
float shoeF(vec3 p){ return 0.115 + 0.02*smoothstep(0.0,-0.1,p.z) - p.y; }
`;
function hook(mat, uni, vert, frag, key) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = 'varying vec3 vB; varying vec3 vBN; attribute vec3 bindP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB=bindP; vBN=normal;' + vert);
    s.fragmentShader = 'varying vec3 vB; varying vec3 vBN;\n' + Object.entries(uni).map(([k, v]) => `uniform ${v.value.isTexture ? 'sampler2D' : v.value.isColor ? 'vec3' : 'float'} ${k};`).join('') + CUT + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + frag);
  }; mat.customProgramCacheKey = () => key; return mat;
}
const C = h => new THREE.Color(h);

function weld(geo) { // group vertices that sit at the same point
  const p = geo.attributes.position, m = new Map(), id = new Int32Array(p.count); let n = 0;
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`; if (!m.has(k)) m.set(k, n++); id[i] = m.get(k); } return { id, n };
}
// Cloth: take part of the body surface, smooth it, push it outwards, keep the body's skin weights.
function shell(body, keep, push, iters, fixW) {
  const g = body.clone(), P = g.attributes.position, idx = body.index.array, { id, n } = weld(body), out = [];
  for (let i = 0; i < idx.length; i += 3) { let ok = true; for (let k = 0; k < 3; k++) { const v = idx[i + k]; if (!keep(P.getX(v), P.getY(v), P.getZ(v))) ok = false; } if (ok) out.push(idx[i], idx[i + 1], idx[i + 2]); }
  const pos = new Float32Array(n * 3), nb = Array.from({ length: n }, () => new Set()), edge = new Map();
  for (let i = 0; i < P.count; i++) pos.set([P.getX(i), P.getY(i), P.getZ(i)], id[i] * 3);
  for (let i = 0; i < out.length; i += 3) for (let k = 0; k < 3; k++) { const a = id[out[i + k]], b = id[out[i + (k + 1) % 3]]; nb[a].add(b); nb[b].add(a); const e = a < b ? a + '_' + b : b + '_' + a; edge.set(e, (edge.get(e) || 0) + 1); }
  const rim = new Uint8Array(n); for (const [e, c] of edge) if (c === 1) e.split('_').forEach(v => rim[+v] = 1);
  for (let it = 0; it < iters; it++) { const q = pos.slice(); for (let v = 0; v < n; v++) { if (!nb[v].size || rim[v]) continue; let x = 0, y = 0, z = 0; for (const o of nb[v]) { x += q[o * 3]; y += q[o * 3 + 1]; z += q[o * 3 + 2]; } const c = nb[v].size; pos[v * 3] = lerp(q[v * 3], x / c, 0.5); pos[v * 3 + 1] = lerp(q[v * 3 + 1], y / c, 0.5); pos[v * 3 + 2] = lerp(q[v * 3 + 2], z / c, 0.5); } }
  const nrm = () => { const N = new Float32Array(n * 3), a = new V(), b = new V(), c = new V(); for (let i = 0; i < out.length; i += 3) { const [i0, i1, i2] = [id[out[i]], id[out[i + 1]], id[out[i + 2]]]; a.fromArray(pos, i0 * 3); b.fromArray(pos, i1 * 3).sub(a); c.fromArray(pos, i2 * 3).sub(a); b.cross(c); for (const v of [i0, i1, i2]) { N[v * 3] += b.x; N[v * 3 + 1] += b.y; N[v * 3 + 2] += b.z; } } for (let v = 0; v < n; v++) { a.fromArray(N, v * 3).normalize().toArray(N, v * 3); } return N; };
  let N = nrm(); const t = new V(), u = new V(); for (let v = 0; v < n; v++) { t.fromArray(pos, v * 3); push(t, u.fromArray(N, v * 3)); t.toArray(pos, v * 3); } N = nrm();
  const np = new Float32Array(P.count * 3), nn = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) for (let k = 0; k < 3; k++) { np[i * 3 + k] = pos[id[i] * 3 + k]; nn[i * 3 + k] = N[id[i] * 3 + k]; }
  g.setAttribute('position', new THREE.BufferAttribute(np, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('bindP', g.attributes.position); g.setIndex(out);
  if (fixW) { const J = g.attributes.skinIndex.clone(); for (let i = 0; i < J.count; i++) for (let k = 0; k < 4; k++) J.setComponent(i, k, fixW(J.getComponent(i, k))); g.setAttribute('skinIndex', J); }
  return g;
}

let KIT = null;
export async function loadKit(base, onp) {
  const tl = new THREE.TextureLoader(), tex = (f, srgb) => tl.loadAsync(base + 'assets/' + f).then(t => { t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; onp?.(); return t; });
  const [gltf, dark, light, eye, nor] = await Promise.all([import('../assets/player.js').then(m => new GLTFLoader().parseAsync(Uint8Array.from(atob(m.default), c => c.charCodeAt(0)).buffer, '')).then(g => { onp?.(); return g; }), tex('skin_dark.jpg', 1), tex('skin_light.jpg', 1), tex('eye.jpg', 1), tex('skin_n.jpg')]);
  const scene = gltf.scene, get = n => scene.getObjectByName(n), body = get('Body'), bg = body.geometry; for (const n of ['Body', 'Brows', 'Eyes', 'HairBuzz', 'HairParted', 'Beard']) { const g = get(n).geometry; g.setAttribute('bindP', g.attributes.position); }
  const names = body.skeleton.bones.map(b => b.name), J = n => names.indexOf(n), calf = { [J('calf_l')]: J('thigh_l'), [J('calf_r')]: J('thigh_r') };
  const jersey = shell(bg, (x, y, z) => y > 0.9 && y < 1.56 && abs(x) < 0.26, (p, n) => p.addScaledVector(n, 0.011 + 0.014 * ss(1.34, 1.2, p.y) - 0.016 * ss(1.12, 1.03, p.y)), 7);
  const shorts = shell(bg, (x, y, z) => y > 0.46 && y < 1.08 && abs(x) < 0.34, (p, n) => {
    const k = ss(0.9, 0.78, p.y), s = p.x < 0 ? -1 : 1, ax = 0.118 * s, az = -0.03, dx = p.x - ax, dz = p.z - az, r = hypot(dx, dz) + 1e-6, R = max(r + 0.012, lerp(0.112, 0.138, ss(0.86, 0.54, p.y)));
    const qx = p.x + n.x * 0.024, qz = p.z + n.z * 0.024, qy = p.y + n.y * 0.01; p.x = lerp(qx, ax + dx / r * R, k); p.z = lerp(qz, az + dz / r * R, k); p.y = lerp(qy, p.y, k); if (k > 0.3 && p.x * s < 0.004) p.x = 0.004 * s;
  }, 5, j => calf[j] ?? j);
  const shoe = shell(bg, (x, y, z) => y < 0.17, (p, n) => { p.addScaledVector(n, 0.013); if (p.z > 0.02) p.y += 0.008 * ss(0.02, 0.1, p.z); p.y = max(p.y, -0.022); }, 9);
  KIT = { gltf, scene, dark, light, eye, nor, jersey, shorts, shoe, clips: Object.fromEntries(gltf.animations.map(a => [a.name, a])) }; return KIT;
}
function numberTex(team, num, name) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), T = TEAMS[team]; x.textAlign = 'center'; x.fillStyle = T.num; x.strokeStyle = team ? '#7a1015' : '#062f42';
  const f = (t, X, Y, s, mw, lw) => { x.font = `800 ${s}px "Barlow Condensed", Impact, sans-serif`; x.lineWidth = lw; if (lw) x.strokeText(t, X, Y, mw); x.fillText(t, X, Y, mw); };
  f(T.name.split(' ')[1].toUpperCase(), 128, 78, 50, 190, 0); f(String(num), 128, 208, 142, 180, 6); f(String(name).split(' ').pop().toUpperCase().slice(0, 12), 384, 56, 42, 200, 0); f(String(num), 384, 210, 168, 210, 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), v5 = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), UP = new V(0, 1, 0), XA = new V(1, 0, 0);
const B = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r', 'clavicle_l', 'clavicle_r', 'ball_l', 'ball_r'];
// Captured moves: each row is the hip height, then one rotation per bone.
const MV = {}, NB = MOVES.names.length, ROW = 1 + NB * 4;
for (const k in MOVES.moves) { const m = MOVES.moves[k], u = Uint8Array.from(atob(m.d), c => c.charCodeAt(0)); MV[k] = { n: m.n, t0: m.t0, d: new Int16Array(u.buffer) }; }
const span = (x, ...p) => { let i = 0; while (i < p.length - 4 && x > p[i + 2]) i += 2; return lerp(p[i + 1], p[i + 3], clamp((x - p[i]) / (p[i + 2] - p[i]), 0, 1)); }; // piecewise line through (x, y) pairs

export class Baller {
  constructor(team, info) {
    this.team = team; this.root = new THREE.Group(); this.model = skClone(KIT.scene); this.root.add(this.model); this.model.position.y = 0.02; this.b = {}; this.meshes = {};
    this.model.traverse(o => { if (B.includes(o.name)) this.b[o.name] = o; if (o.isSkinnedMesh) this.meshes[o.name] = o; o.frustumCulled = false; });
    this.fingers = []; this.model.traverse(o => { const m = /^(index|middle|ring|pinky)_0([123])_[lr]$/.exec(o.name); if (m) this.fingers.push([o, o.quaternion.clone(), m[2] === '1' ? 0.28 : 0.34]); });
    for (const [o, q, a] of this.fingers) o.quaternion.copy(q).multiply(q1.setFromAxisAngle(XA, a)); // a loose, open hand
    this.mix = new THREE.AnimationMixer(this.model); this.a = {}; for (const [k, n] of Object.entries({ idle: 'Idle_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', run: 'Sprint_Loop', air: 'Jump_Loop', dance: 'Dance_Loop', no: 'Idle_No_Loop', fold: 'Idle_FoldArms_Loop' })) { const a = this.mix.clipAction(KIT.clips[n]); a.play(); a.setEffectiveWeight(k === 'idle' ? 1 : 0); this.a[k] = a; }
    this.ph = Math.random(); this.low = 0; this.cr = 0; this.dr = Math.random(); this.aw = 0; this.hl = new V(0.35, 0.9, 0.2); this.hr = new V(-0.35, 0.9, 0.2); this.bl = new V(-0.3, 0.9, 0.3); this.lean = 0; this.v = 0; this.airW = 0; this.mood = null; this.t = Math.random() * 9; this.look = 0; this.wasHeld = false; this.mw = 0; this.mn = 'shot'; this.ct = 0; this.jt = 0; this.sw = 0;
    this.clean = Object.values(this.b).map(o => [o, o.quaternion.clone(), o.position.clone()]);
    this.dress(info);
  }
  dress(i) {
    const key = JSON.stringify(i); if (key === this.key) return; this.key = key; const T = TEAMS[this.team], M = this.meshes, sk = i.l[0], sc = i.h / 1.81; this.s = sc; this.h = i.h; this.model.scale.set(lerp(1, sc, 0.72), sc, lerp(1, sc, 0.72)); this.info = i;
    this.mats?.forEach(m => m.dispose()); this.nt?.dispose(); this.nt = numberTex(this.team, i.u, i.n); const mats = this.mats = [];
    const S = (o, u, v, f, k) => { const m = hook(new THREE.MeshStandardMaterial(o), u, v, f, k); mats.push(m); return m; };
    const band = { bandC: { value: C(this.team ? '#c1272d' : '#f4f1de') }, bandOn: { value: i.l[2] === 1 || i.l[2] === 3 ? 1 : 0 }, sleeve: { value: i.l[2] >= 2 ? 1 : 0 }, slC: { value: C(this.team ? '#1a1a1c' : '#f3f3f3') } };
    M.Body.material = S({ map: sk === 0 ? KIT.light : KIT.dark, normalMap: KIT.nor, normalScale: new THREE.Vector2(0.55, 0.55), color: SKIN[sk], roughness: 0.52 }, band, '', `
      if(jerseyF(vB)>0.014||shortsF(vB)>0.03&&vB.y>0.6||shoeF(vB)>0.012) discard;
      if(vB.y<0.235 && vB.y>0.08) diffuseColor.rgb = vec3(0.86);
      if(bandOn>0.5 && vB.y>1.742+max(0.0,-vB.z)*0.12 && vB.y<1.776+max(0.0,-vB.z)*0.12) diffuseColor.rgb=bandC;
      if(sleeve>0.5 && vB.x<-0.30 && vB.x>-0.655) diffuseColor.rgb=slC;`, 'skin');
    M.Brows.material = new THREE.MeshStandardMaterial({ color: HAIR[sk % 4], roughness: 0.9 }); M.Eyes.material = new THREE.MeshStandardMaterial({ map: KIT.eye, roughness: 0.25 }); mats.push(M.Brows.material, M.Eyes.material);
    for (const n of ['HairBuzz', 'HairParted', 'Beard']) { M[n].material = S({ color: HAIR[sk % 4], roughness: 0.95, side: THREE.DoubleSide }, band, '', 'if(bandOn>0.5 && vB.y>1.742+max(0.0,-vB.z)*0.12 && vB.y<1.776+max(0.0,-vB.z)*0.12) diffuseColor.rgb=bandC;', 'hair'); }
    M.HairBuzz.visible = i.l[1] === 0 || i.l[1] === 3; M.HairParted.visible = i.l[1] === 1; M.Beard.visible = i.l[1] >= 2;
    const cloth = { cMain: { value: C(T.main) }, alt: { value: C(T.alt) }, numT: { value: this.nt } };
    const jm = S({ roughness: 0.78, side: THREE.DoubleSide }, cloth, '', `
      float f=jerseyF(vB); if(f<0.0) discard; diffuseColor.rgb=cMain; if(f<0.013) diffuseColor.rgb=alt; else {
      float side=smoothstep(0.118,0.122,abs(vB.x)-0.02*smoothstep(1.2,1.0,vB.y))*step(vB.y,1.27); diffuseColor.rgb=mix(diffuseColor.rgb,alt,side);
      vec2 uv=vec2((vB.x+0.15)/0.30,(vB.y-1.045)/0.36); if(vBN.z<0.0) uv.x=1.0-uv.x; if(uv.x>0.0&&uv.x<1.0&&uv.y>0.0&&uv.y<1.0&&abs(vBN.z)>0.25){ vec4 n=texture2D(numT,vec2(uv.x*0.5+(vBN.z<0.0?0.5:0.0),uv.y)); diffuseColor.rgb=mix(diffuseColor.rgb,n.rgb/max(n.a,0.01),n.a);} }`, 'jersey');
    const sm = S({ roughness: 0.8, side: THREE.DoubleSide }, cloth, '', `
      float f=shortsF(vB); if(f<0.0) discard; diffuseColor.rgb=cMain; if(vB.y<0.572||vB.y>1.018) diffuseColor.rgb=alt; float st=abs(vB.z+0.03); if(abs(vB.x)>0.15 && st<0.032+0.05*smoothstep(0.8,0.55,vB.y)) diffuseColor.rgb=alt;`, 'shorts');
    const fm = S({ roughness: 0.5 }, cloth, '', `if(shoeF(vB)<0.0) discard; diffuseColor.rgb=vec3(0.93); if(vB.y<0.012) diffuseColor.rgb=alt*0.9+0.05; else if(vB.y>0.05&&vB.z<0.02||abs(vB.z-0.05)<0.012) diffuseColor.rgb=cMain;`, 'shoe');
    if (!M.jersey) for (const [n, g] of [['jersey', KIT.jersey], ['shorts', KIT.shorts], ['shoe', KIT.shoe]]) { const m = new THREE.SkinnedMesh(g, null); m.frustumCulled = false; m.bind(M.Body.skeleton, M.Body.bindMatrix); M.Body.parent.add(m); M[n] = m; }
    M.jersey.material = jm; M.shorts.material = sm; M.shoe.material = fm; for (const n of ['Body', 'jersey', 'shorts', 'shoe']) M[n].castShadow = true; 
  }
  // Which captured move plays now, and how far into it we are. Times line up with what the rules are doing: gather, take-off, release, landing.
  pick(s, has, dt) {
    const A = ACT, side = s.side ? '' : 'L', y = s.y; this.jt = y > 0.02 ? this.jt + dt : 0;
    if (s.act === A.SHOT && s.mk === 4) { this.ct = span(s.at / idealT({ at_: s.attrs }), 0, 3.5, 1, 4.35, 2.2, 5.1); return 'ft'; }
    if (s.act === A.SHOT && s.mk >= 2) { const T = idealT({ at_: s.attrs, sk: s.mk }), k = s.at / T; this.ct = k < 1 ? span(k, 0, 2.72, 0.25, 3.03, 1, 3.42) : min(3.8, 3.42 + (s.at - T) * 0.85); return 'layup' + side; } // floaters and hooks go up one-handed
    if (s.act === A.SHOT) { this.ct = span(s.at / idealT({ at_: s.attrs, sk: s.mk & 3 }), 0, 2.86, 0.45, 3.2, 1.07, 3.46, 1.69, 3.74); return 'shot'; }
    if (s.act === A.FOLLOW && this.last === A.SHOT && this.mn === 'shot' && this.ct > 3.4 && s.at < 0.42) { this.ct = min(4.1, max(this.ct, 3.74) + dt); return 'shot'; }
    if (s.act === A.LAYUP || s.act === A.DUNK) { if (s.oop && s.at < s.dur - 0.42) return null; const k = s.oop ? 0.2 + 0.8 * (s.at - s.dur + 0.42) / 0.42 : s.at / s.dur, over = s.at - s.dur; this.ct = over > 0 ? min(3.8, 3.42 + over * (s.act === A.DUNK ? 0.6 : 0.85)) : span(k, 0, 2.72, 0.2, 3.03, 1, 3.42); return 'layup' + side; }
    if (s.act === A.JUMP && y > 0.02) { this.ct = span(this.jt, 0, 3.16, 0.38, 3.44, 0.8, 3.72); return 'shot'; }
    if (s.act === A.MOVE && s.mk === 2) { const L = !s.side; this.ct = span(s.at / MOVE_T[2], 0, 0.06, 1, L ? 1.16 : 1.0); return L ? 'spinL' : 'spinR'; }
    return null;
  }
  play(name, t, w) {
    const m = MV[name], f = clamp((t - m.t0) * MOVES.fps, 0, m.n - 1.001), i = f | 0, k = f - i, a = i * ROW, b = a + ROW, D = m.d; let n = 0;
    for (const nm of MOVES.names) { const o = this.b[nm], p = 1 + n++ * 4; if (!o) continue; q1.set(D[a + p], D[a + p + 1], D[a + p + 2], D[a + p + 3]).normalize(); q2.set(D[b + p], D[b + p + 1], D[b + p + 2], D[b + p + 3]).normalize(); o.quaternion.slerp(q1.slerp(q2, k), w); }
    const P = this.b.pelvis; P.parent.updateWorldMatrix(true, false); v1.set(this.root.position.x, this.root.position.y + lerp(D[a], D[b], k) / 1e4 * this.s, this.root.position.z); P.position.lerp(P.parent.worldToLocal(v1), w);
  }
  // rotate a bone by a rotation given in world space
  turn(b, q) { b.parent.getWorldQuaternion(q2); q3.copy(q2).invert().multiply(q).multiply(q2); b.quaternion.premultiply(q3); b.updateWorldMatrix(false, true); }
  aim(b, child, dir) { v4.setFromMatrixPosition(child.matrixWorld).sub(v5.setFromMatrixPosition(b.matrixWorld)).normalize(); this.turn(b, q1.setFromUnitVectors(v4, dir)); }
  ik(u, l, h, T, pole) {
    const P = v1.setFromMatrixPosition(u.matrixWorld).clone(), a = P.distanceTo(v2.setFromMatrixPosition(l.matrixWorld)), b = v2.distanceTo(v3.setFromMatrixPosition(h.matrixWorld)), d3 = T.clone().sub(P); let d = clamp(d3.length(), abs(a - b) + 0.01, (a + b) * 0.998); d3.normalize();
    const c = (a * a + d * d - b * b) / (2 * a * d), sn = Math.sqrt(max(0, 1 - c * c)), pl = pole.clone().addScaledVector(d3, -pole.dot(d3)).normalize(), E = P.clone().addScaledVector(d3, a * c).addScaledVector(pl, a * sn);
    this.aim(u, l, E.sub(P).normalize()); const L = new V().setFromMatrixPosition(l.matrixWorld); this.aim(l, h, P.addScaledVector(d3, d).sub(L).normalize());
  }
  // s: this player's state, w: the whole view. Returns the ball position when this player has it.
  update(dt, s, w, has) {
    this.t += dt; const { sin: _ } = Math, A = ACT, act = s.act, v = hypot(s.vx, s.vz), d = s.d, H = this.s, y = s.y; this.root.position.set(s.x, y, s.z); this.root.rotation.y = s.yaw;
    this.v += (v - this.v) * min(1, dt * 12); const mv = this.v, air = y > 0.04;
    // legs: turn the hips towards the way we move, and run backwards when backing up
    let a = mv > 0.35 ? wrap(atan2(s.vx, s.vz) - s.yaw) : 0, rev = 1; if (abs(a) > 1.8) { a = wrap(a - PI); rev = -1; } a = s.d && !has ? 0 : clamp(a, -1.25, 1.25); this.low += (a - this.low) * min(1, dt * 9);
    const wi = 1 - ss(0.15, 1.1, mv), wr = ss(3.9, 5.8, mv), wj = ss(1.2, 2.6, mv) * (1 - wr), ww = max(0, 1 - wi - wr - wj); 
    // Steps per second follow a real runner. The clips cover 1.42, 5.75 and 6.25 m a cycle, far too long at these speeds, so the feet are pulled in below by `reach`.
    const cyc = mv < 1.2 ? mv / 1.42 : mv < 2.6 ? lerp(0.85, 1.2, (mv - 1.2) / 1.4) : mv < 4 ? lerp(1.2, 1.38, (mv - 2.6) / 1.4) : lerp(1.38, 1.62, min(1, (mv - 4) / 2.5)); this.ph = (this.ph + rev * cyc * dt + 1) % 1;
    const reach = mv < 1.2 ? 1 : clamp(mv / cyc / ((ww * 1.42 + wj * 5.75 + wr * 6.25 + 1e-3) * H), 0.25, 1);
    this.airW += ((air ? 1 : 0) - this.airW) * min(1, dt * 14); const g = 1 - this.airW * 0.85, md = this.mood; const slide = s.d && !has && !air && mv < 4.3; if (slide) this.low += (0 - this.low) * min(1, dt * 12); const W = md ? { [md]: 1 } : slide ? { idle: 1 } : { idle: wi * g, walk: ww * g, jog: wj * g, run: wr * g, air: this.airW * 0.85 };
    for (const k in this.a) { const c = this.a[k]; c.setEffectiveWeight(W[k] || 0); if (k === 'walk' || k === 'jog' || k === 'run') c.time = this.ph * c.getClip().duration; else c.time = this.t % c.getClip().duration; } 
    // The mixer skips bones whose clip value has not changed, so undo last frame's own rotations first or they pile up.
    for (const [o, q, p] of this.clean) { o.quaternion.copy(q); o.position.copy(p); }
    this.mix.update(0);
    for (const [o, q, p] of this.clean) { q.copy(o.quaternion); p.copy(o.position); }
    const mo = md ? null : this.pick(s, has, dt); if (mo) this.mn = mo; this.mw = md ? 0 : this.mw + ((mo ? 1 : 0) - this.mw) * min(1, dt * (mo ? 20 : 11)); if (this.mw > 0.01) this.play(this.mn, this.ct, this.mw);
    this.root.updateWorldMatrix(true, true); const b = this.b; if (md) return null;
    // body: crouch, lean, twist
    const def = d && !has && !air, shuf = def && mv < 4.3, drib = has && (act === A.FREE || act === A.MOVE) && !s.inb, T = act === A.SHOT ? idealT({ at_: s.attrs, sk: s.mk & 3 }) : 0.55, st = act === A.SHOT ? s.at / T : 0;
    let cr = def ? 0.17 : drib && d ? 0.19 : drib ? 0.1 - 0.05 * wr : act === A.SHOT && !s.done ? 0.15 * sin(clamp(st / 0.55, 0, 1) * PI) : act === A.STUN ? 0.3 * sin(clamp(s.at / 0.9, 0, 1) * PI) : act === A.MOVE ? 0.14 : act === A.FOLLOW && !air ? 0.17 * (1 - ss(0.05, 0.4, s.at)) + 0.03 : 0.03, le = def ? 0.34 : drib && d ? 0.36 : drib ? 0.2 - mv * 0.012 : act === A.SHOT ? 0.02 : act === A.STUN ? -0.35 : act === A.DUNK ? 0.12 : 0.05 - mv * 0.004;
    if (air) cr = 0; this.cr += (cr - this.cr) * min(1, dt * 13); this.lean += (le - this.lean) * min(1, dt * 11); if (this.mw > 0.02) { const f = 1 - this.mw; this.cr *= f; this.lean *= f; this.low *= f; }
    const right = v1.set(cos(s.yaw), 0, -sin(s.yaw)).clone(), fwd = new V(sin(s.yaw), 0, cos(s.yaw)), at = (x, Y, z) => new V(s.x + right.x * x * H + fwd.x * z * H, y + Y * H, s.z + right.z * x * H + fwd.z * z * H);
    const fl = new V().setFromMatrixPosition(b.foot_l.matrixWorld), fr = new V().setFromMatrixPosition(b.foot_r.matrixWorld), footL = b.foot_l.getWorldQuaternion(new Q()), footR = b.foot_r.getWorldQuaternion(new Q()); let drop = 0;
    if (!air && !slide && reach < 0.99 && this.mw < 0.3) {
      for (const f of [fl, fr]) { const z = (f.x - s.x) * fwd.x + (f.z - s.z) * fwd.z; f.addScaledVector(fwd, z * (reach - 1)); }
      drop = max(0, min(fl.y, fr.y) - 0.13 * H) * (1 - reach); fl.y -= drop; fr.y -= drop; // shorter steps, less air under them
    }
    if (def) { const k = 0.15 * H; fl.addScaledVector(right, k); fr.addScaledVector(right, -k);
      if (shuf && mv > 0.3) { this.sh = (this.sh || 0) + dt * (5 + mv * 3.2); const A2 = min(0.2, mv * 0.075), nx = s.vx / (v + 1e-6), nz = s.vz / (v + 1e-6); for (const [f, o] of [[fl, 0], [fr, PI]]) { const q = this.sh + o; f.x += nx * A2 * sin(q); f.z += nz * A2 * sin(q); f.y += max(0, cos(q)) * 0.09; } } }
    if (this.cr > 0.004) { b.pelvis.position.z -= 0; v2.setFromMatrixPosition(b.pelvis.matrixWorld); v2.y -= this.cr * H + drop; b.pelvis.position.copy(b.pelvis.parent.worldToLocal(v2)); b.pelvis.updateWorldMatrix(false, true); }
    if (abs(this.low) > 0.02) this.turn(b.pelvis, q1.setFromAxisAngle(UP, this.low * (1 - this.airW)));
    if (this.cr > 0.004 && !air) { const rot = new Q().setFromAxisAngle(UP, this.low), po = v3.copy(fwd).applyQuaternion(rot).clone(); fl.sub(this.root.position).applyQuaternion(rot).add(this.root.position); fr.sub(this.root.position).applyQuaternion(rot).add(this.root.position); this.ik(b.thigh_l, b.calf_l, b.foot_l, fl, po); this.ik(b.thigh_r, b.calf_r, b.foot_r, fr, po);
      for (const [f, q] of [[b.foot_l, footL], [b.foot_r, footR]]) { q.premultiply(rot); f.quaternion.copy(f.parent.getWorldQuaternion(q2).invert().multiply(q)); f.updateWorldMatrix(false, true); } }
    if (abs(this.low) > 0.02) this.turn(b.spine_01, q1.setFromAxisAngle(UP, -this.low * (1 - this.airW)));
    if (abs(this.lean) > 0.01) this.turn(b.spine_01, q1.setFromAxisAngle(right, this.lean));
    if (act === A.SHOT && s.mk === 1) this.turn(b.spine_01, q1.setFromAxisAngle(right, -0.34 * ss(0.3, 0.9, st))); // fading away
    const lk = clamp(wrap(atan2(w.b.x - s.x, w.b.z - s.z) - s.yaw), -1.1, 1.1); this.look += ((act === A.SHOT ? 0 : lk) - this.look) * min(1, dt * 7); this.turn(b.neck_01, q1.setFromAxisAngle(UP, this.look * 0.7)); this.turn(b.neck_01, q1.setFromAxisAngle(right, -this.lean * 0.7 - (act === A.SHOT || act === A.LAYUP || w.b.y > 2.6 ? 0.3 : 0)));
    // arms: L and R targets in the player's own frame (x to their left, y up, z ahead)
    let L = null, R = null, ball = null, sp = 16; const sd = s.side ? 1 : -1; // sd 1: ball in the right hand
    if (has) {
      const bl = this.bl;
      if (drib) {
        const pace = ss(2.4, 3.6, mv), hz = lerp(1.75 + mv * 0.1, cyc, pace) + (act === A.MOVE ? 1.1 : 0), pf = this.dr; this.dr = (this.dr + dt * hz) % 1; if (pf < 0.5 && this.dr >= 0.5) w.bounce?.(s, mv);
        const u = abs(2 * this.dr - 1), hi = (0.86 - this.cr * 0.9 + 0.06) , Y = 0.13 / H + (hi - 0.13 / H) * (1 - (1 - u) ** 2), tx = act === A.MOVE && s.mk === 3 || d && act === A.FREE ? -sd * (d ? 0.52 : 0.42) : act === A.MOVE ? -sd * 0.42 * ss(0, 0.24, s.at) + sd * 0.42 * (1 - ss(0, 0.24, s.at)) : -sd * 0.42, tz = act === A.MOVE ? [0.42, 0.42, 0.42, 0.34, -0.3, 0.06][s.mk] : d ? 0.08 : 0.24 + mv * 0.05; // behind the back and between the legs
        bl.x += (tx - bl.x) * min(1, dt * (act === A.MOVE ? 30 : 12)); bl.z += (tz - bl.z) * min(1, dt * (act === A.MOVE && s.mk > 3 ? 26 : 12)); bl.y += (Y - bl.y) * min(1, dt * 40);
        const hand = [bl.x, max(bl.y + 0.1, hi * 0.62 + 0.12), bl.z - 0.05], swing = sd * -cos((this.ph - 0.05) * 2 * PI) * (wj + wr), off = [sd * 0.36, 1.0 + 0.1 * swing, 0.28 - 0.12 * (wj + wr) + 0.2 * swing]; // free arm pumps against the legs
        if (sd > 0) { R = hand; L = off; } else { L = hand; R = off; } sp = 26;
      } else {
        let tx = 0, ty = 1.18, tz = 0.34, k = 14;
        if (act === A.SHOT) { const q = ss(0.12, 0.62, st), r = ss(0.62, 1.0, st); tx = lerp(0, -0.09, q); ty = lerp(1.02, 1.86, q) + r * 0.24; tz = lerp(0.36, 0.2, q) + r * 0.1; k = 24; }
        else if (act === A.LAYUP) { const q = ss(0.2, 0.95, s.at / s.dur); tx = -sd * 0.16; ty = lerp(1.15, 2.22, q); tz = lerp(0.3, 0.4, q); k = 22; }
        else if (act === A.DUNK) { const q = ss(0.15, 0.7, s.at / s.dur), r = ss(0.8, 1, s.at / s.dur); tx = -sd * 0.12 * q; ty = lerp(1.1, 2.3, q); tz = lerp(0.25, -0.02, q) + r * 0.5; k = 24; }
        else if (s.inb) { ty = 1.5; tz = 0.35; }
        if (act === A.SHOT || act === A.LAYUP) { // the ball sits in the captured hands: both at first, then the shooting hand
          const hp = (n, o) => { const h = b[n]; o.setFromMatrixPosition(h.matrixWorld); return o.addScaledVector(v5.set(0, 1, 0).applyQuaternion(h.getWorldQuaternion(q2)), 0.11 * H); };
          const one = act === A.LAYUP || s.mk === 2 || s.mk === 3, main = !one || s.side ? 'hand_r' : 'hand_l', q = !one ? ss(0.55, 0.85, st) : ss(0.35, 0.75, act === A.SHOT ? st : s.at / s.dur), P = hp(main, v2), O = hp(main === 'hand_r' ? 'hand_l' : 'hand_r', v4); O.lerp(P, 0.5 + q * 0.5); O.y += 0.11 * H * q; O.addScaledVector(fwd, 0.1 * H * (1 - q));
          O.sub(this.root.position); tx = (O.x * right.x + O.z * right.z) / H; ty = O.y / H; tz = (O.x * fwd.x + O.z * fwd.z) / H; k = 34;
        }
        bl.x += (tx - bl.x) * min(1, dt * k); bl.y += (ty - bl.y) * min(1, dt * k); bl.z += (tz - bl.z) * min(1, dt * k); this.dr = 0.95;
        if (act === A.SHOT || act === A.LAYUP) { /* the capture moves the arms */ }
        else if (act === A.DUNK) { const h1 = [bl.x, bl.y - 0.04, bl.z - 0.11], o = [sd * 0.3, 1.25 + 0.3 * y, 0.32]; if (sd > 0) { R = h1; L = o; } else { L = h1; R = o; } }
        else { L = [bl.x + 0.13, bl.y, bl.z - 0.03]; R = [bl.x - 0.13, bl.y, bl.z - 0.03]; } sp = 32;
      }
      ball = at(bl.x, bl.y, bl.z);
    } else {
      this.bl.set(-0.2, 1.2, 0.35); const bd = hypot(w.b.x - s.x, w.b.z - s.z);
      if (act === A.SHOT || act === A.LAYUP && !s.oop) { /* the capture holds the follow-through */ }
      else if (this.sw > 0) { const u = 1 - this.sw / 0.28; R = [-0.12 - 0.2 * u, 2.3 - 0.95 * u * u, 0.3 + 0.45 * sin(u * PI * 0.6)]; L = [0.3, 1.5, 0.2]; sp = 40; this.sw = max(0, this.sw - dt); } // swat through the ball
      else if (act === A.DUNK) { if (s.y > 0.25 && s.at < s.dur + 0.4) { const h = [-sd * 0.12, 2.28, 0.44]; if (sd > 0) R = h; else L = h; } }
      else if (act === A.LAYUP) { const h = [-sd * 0.15, 2.2, 0.45]; if (sd > 0) R = h; else L = h; }
      else if (act === A.PASS) { L = [0.16, 1.32, 0.68]; R = [-0.16, 1.32, 0.68]; sp = 26; }
      else if (act === A.JUMP) { const up = w.b.y > 1.8 || bd > 2.2; L = up && w.b.shot && bd < 2.6 ? [0.34, 1.55, 0.22] : [0.16, up ? 2.2 : 1.9, 0.26]; R = [-0.1, 2.36, 0.3]; sp = 18; }
      else if (act === A.STEAL) { const lx = clamp((w.b.x - s.x) * right.x + (w.b.z - s.z) * right.z, -0.7, 0.7), q = [lx, 0.98, 0.72]; if (lx > 0) L = q; else R = q; sp = 24; }
      else if (act === A.STUN) { L = [0.62, 0.95, -0.1]; R = [-0.62, 0.95, -0.05]; }
      else if (s.tc) { L = [0.1, 1.2, 0.26]; R = [-0.1, 1.1, 0.26]; } // braced to take a charge
      else if (def && s.hu) { L = [0.4, 2.0, 0.24]; R = [-0.4, 2.0, 0.24]; } // hands up
      else if (def) { const cl = bd < 1.7, k = sin(this.t * 7) * 0.04; L = [0.55, cl ? 1.22 + k : 1.05, 0.38]; R = [-0.5, cl ? 1.6 - k : 1.05, 0.36]; }
      else if (s.call) { R = [-0.25, 1.95, 0.15]; }
      else if (w.pass === s.id) { L = [0.15, 1.3, 0.48]; R = [-0.15, 1.3, 0.48]; }
    }
    if (act !== A.FOLLOW) this.last = act; const arm = (tgt, cur, u, l, h, side) => {
      const hp = v3.setFromMatrixPosition(h.matrixWorld).clone(), kw = side > 0 ? 'wl' : 'wr'; this[kw] = (this[kw] || 0) + ((tgt ? 1 : 0) - (this[kw] || 0)) * min(1, dt * 12);
      if (tgt) { v2.set(tgt[0], tgt[1], tgt[2]); if (this[kw] < 0.15) cur.copy(v2); else cur.lerp(v2, min(1, dt * sp)); } if (this[kw] < 0.02) return; const T = at(cur.x, cur.y, cur.z); hp.lerp(T, this[kw]);
      const pole = new V().addScaledVector(right, side * 0.75).addScaledVector(fwd, cur.y > 1.6 ? 0.55 : -0.55); pole.y = cur.y > 1.6 ? -0.25 : -0.7; this.ik(u, l, h, hp, pole);
      if (has || act === A.SHOT || cur.y > 1.8) { const down = drib, dir = down ? v3.copy(fwd).setY(-0.15).normalize() : act === A.SHOT && !has ? v3.copy(fwd).setY(-0.6).normalize() : act === A.SHOT && side < 0 ? v3.copy(fwd).multiplyScalar(-0.35).setY(1).normalize() : null; if (dir) { v4.set(0, 1, 0).applyQuaternion(h.getWorldQuaternion(q2)); this.turn(h, q1.setFromUnitVectors(v4.clone(), dir.clone())); } }
    };
    arm(L, this.hl, b.upperarm_l, b.lowerarm_l, b.hand_l, 1); arm(R, this.hr, b.upperarm_r, b.lowerarm_r, b.hand_r, -1); return ball;
  }
  dispose() { this.mats.forEach(m => m.dispose()); this.nt.dispose(); this.root.removeFromParent(); }
}
