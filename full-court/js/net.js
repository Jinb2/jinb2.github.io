// Rooms. Everyone keeps one small state object that the others see. The host's state carries the game; a guest's carries their buttons.
//  - On claude.ai the page uses the artifact's own live room.
//  - On any other website it connects browsers directly to each other (WebRTC, through PeerJS).
export const newCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
const wait = ms => new Promise(r => setTimeout(r, ms));
let claudeRoom = null; export const onClaude = () => !!window.claude?.use;
export async function platformRoom() { if (!onClaude()) return null; claudeRoom ??= Promise.race([window.claude.use('room').catch(() => null), wait(20000).then(() => null)]); return claudeRoom; }

export async function openRoom(code, create) {
  if (onClaude()) { const r = await platformRoom(); if (!r) throw new Error('Online play needs you to be signed in to claude.ai and invited to this page.'); return new ClaudeRoom().open(r, code, create); }
  return new PeerRoom().open(code, create);
}
class Base { constructor() { this.cbs = {}; } on(k, f) { this.cbs[k] = f; return this; } fire(k, ...a) { this.cbs[k]?.(...a); } }

class ClaudeRoom extends Base {
  async open(lobby, code, create) {
    const r = this.r = await lobby.join('g-' + code.toLowerCase()); this.states = new Map(); let t0 = performance.now();
    while (!r.peers().some(p => p.sameTab) && performance.now() - t0 < 6000) await wait(100); this.me = r.peers().find(p => p.sameTab)?.peer; if (!this.me) throw new Error('Could not connect to the room.');
    const host = () => r.peers().find(p => !p.sameTab && p.presence.k === 'h');
    if (!create) { t0 = performance.now(); while (!host()) { await wait(150); const el = performance.now() - t0, first = r.peers().map(p => p.peer).sort()[0] === this.me; if (el > 3000 && first || el > 9000) break; } }
    const h = create ? null : host(); this.isHost = !h; this.hostId = h ? h.peer : this.me; await r.presence({ k: this.isHost ? 'h' : 'c' });
    setTimeout(() => { r.onPeers(c => { for (const p of [...c.joined, ...c.updated]) if (!p.sameTab) this.fire('state', p.peer, p.presence); for (const p of c.left) { this.fire('leave', p.peer); if (p.peer === this.hostId) this.fire('lost'); } }, () => this.fire('lost')); });
    return this;
  }
  set(patch) { this.r.presence(patch).catch(() => {}); }
  close() { this.r.leave().catch(() => {}); }
}

class PeerRoom extends Base {
  async open(code, create) {
    if (!window.Peer) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../vendor/peerjs.min.js', import.meta.url); s.onload = ok; s.onerror = () => no(new Error('Could not load the connection library.')); document.head.append(s); });
    this.id = 'fullcourt-' + code; this.state = {}; this.conns = new Map(); const q = new URLSearchParams(location.search).get('peer'), [h, p] = (q || '').split(':'); this.opt = q ? { host: h, port: +p, path: '/', secure: false } : {};
    if (create) await this.asHost(); else await this.asGuest().catch(e => { if (e.type === 'peer-unavailable') return this.asHost(); throw e; });
    this.full = setInterval(() => { this.raw({ ...this.state, _f: 1 }); const now = performance.now(); if (this.isHost) for (const [id, c] of this.conns) if (now - c.seen > 12000) this.drop(id); }, 1000);
    addEventListener('pagehide', () => this.close()); return this;
  }
  asHost() {
    return new Promise((ok, no) => { const p = this.p = new window.Peer(this.id, this.opt); p.on('open', id => { this.me = this.hostId = id; this.isHost = true; ok(); }); p.on('error', e => no(e)); p.on('disconnected', () => setTimeout(() => !p.destroyed && p.reconnect(), 1500));
      p.on('connection', c => { c.on('open', () => { c.seen = performance.now(); this.conns.set(c.peer, c); c.send({ ...this.state, _f: 1 }); }); c.on('data', d => { c.seen = performance.now(); if (d && typeof d === 'object') this.fire('state', c.peer, d); }); c.on('close', () => this.drop(c.peer)); c.on('error', () => this.drop(c.peer)); }); });
  }
  asGuest() {
    return new Promise((ok, no) => { const p = this.p = new window.Peer(this.opt); const to = setTimeout(() => no(new Error('Could not reach the host. A strict firewall or VPN can block the connection.')), 20000); p.on('error', e => { clearTimeout(to); if (e.type === 'peer-unavailable') p.destroy(); no(e); });
      p.on('open', id => { this.me = id; this.isHost = false; this.hostId = this.id; const c = p.connect(this.id, { reliable: false, serialization: 'json' }); c.on('open', () => { clearTimeout(to); this.conns.set(this.id, c); this.last = performance.now(); this.wd = setInterval(() => performance.now() - this.last > 12000 && this.lost(), 2000); ok(); }); c.on('data', d => { this.last = performance.now(); if (d && typeof d === 'object') this.fire('state', this.id, d); }); c.on('close', () => this.lost()); }); });
  }
  lost() { if (this.gone) return; this.gone = true; this.fire('lost'); }
  drop(id) { const c = this.conns.get(id); if (!c) return; this.conns.delete(id); try { c.close(); } catch {} this.fire('leave', id); }
  raw(m) { for (const c of this.conns.values()) if (c.open && (c.dataChannel?.bufferedAmount || 0) < 60000) try { c.send(m); } catch {} }
  set(patch) { Object.assign(this.state, patch); this.raw(patch); }
  close() { if (this.shut) return; this.shut = this.gone = true; clearInterval(this.full); clearInterval(this.wd); for (const c of this.conns.values()) try { c.close(); } catch {} try { this.p.destroy(); } catch {} }
}
