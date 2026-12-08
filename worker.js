// =====================================================================
// PLEASE REMAIN SEATED - multiplayer social layer
// Author: GoldeTheOlde
//
// One Cloudflare Worker file:
//   - Worker           : serves the game client, /ws, /api/ice, /api/lobbies
//   - GtoRoom (DO)     : authoritative room (lobby, chat, movement validation,
//                        doors, hiding, sound-driven Listener behaviour, WebRTC signalling)
//   - GtoDirectory (DO): public lobby listing
//   - Client           : Three.js renderer, avatars, proximity voice, chat, UI
// =====================================================================

// ---------------------------------------------------------------------
// Shared world geometry. Self-contained on purpose: it is serialised with
// toString() and run in the browser too, so client prediction and server
// validation use exactly the same collision data.
// ---------------------------------------------------------------------
function gtoWorld() {
  const main = { x0: -12, x1: 12, z0: -15, z1: 15 };
  const rooms = {
    L: { x0: -10, x1: -6, z1: 21, gx0: -9, gx1: -7 },
    R: { x0: 6, x1: 10, z1: 21, gx0: 7, gx1: 9 },
  };
  const doorPos = { L: { x: -8, z: 15 }, R: { x: 8, z: 15 } };
  const seats = [];
  const rowZ = [];
  for (let i = 0; i < 9; i++) {
    const z = -8 + i * 1.5;
    rowZ.push(z);
    seats.push({ x0: -10.5, x1: -1.5, z0: z - 0.4, z1: z + 0.4 });
    seats.push({ x0: 1.5, x1: 10.5, z0: z - 0.4, z1: z + 0.4 });
  }
  function hitSeat(x, z, r) {
    for (const b of seats) {
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true;
    }
    return false;
  }
  function nearSeat(x, z, d) {
    for (const b of seats) {
      if (x > b.x0 - d && x < b.x1 + d && z > b.z0 - d && z < b.z1 + d) return true;
    }
    return false;
  }
  function walkMain(x, z, r) {
    return x > main.x0 + r && x < main.x1 - r && z > main.z0 + r && z < main.z1 - r && !hitSeat(x, z, r);
  }
  function inside(x, z, d, r) {
    if (walkMain(x, z, r)) return true;
    for (const k of ['L', 'R']) {
      if (!d[k]) continue;
      const o = rooms[k];
      if (x > o.gx0 + r && x < o.gx1 - r && z >= 14 && z < 16.5) return true;
      if (x > o.x0 + r && x < o.x1 - r && z >= 15.5 && z < o.z1 - r) return true;
    }
    return false;
  }
  function inRoom(x, z) {
    if (z < 15.2) return null;
    for (const k of ['L', 'R']) {
      const o = rooms[k];
      if (x > o.x0 - 0.5 && x < o.x1 + 0.5) return k;
    }
    return null;
  }
  // 1 if the straight line between two points crosses the closed back wall
  function occlusion(ax, az, bx, bz, d) {
    if ((az - 15) * (bz - 15) >= 0) return 0;
    const t = (15 - az) / (bz - az);
    const x = ax + (bx - ax) * t;
    for (const k of ['L', 'R']) {
      const o = rooms[k];
      if (x > o.gx0 && x < o.gx1 && d[k]) return 0;
    }
    return 1;
  }
  const spawns = [[-3, 11.5], [-1, 11.5], [1, 11.5], [3, 11.5]];
  return { main, rooms, doorPos, seats, rowZ, hitSeat, nearSeat, walkMain, inside, inRoom, occlusion, spawns };
}
const WORLD = gtoWorld();

// ---------------------------------------------------------------------
// Server constants
// ---------------------------------------------------------------------
const MAX_PLAYERS = 4;
const CHAT_RANGE = 18;
const S = { IDLE: 0, LISTENING: 1, INVESTIGATING: 2, SEARCHING: 3, SUSPICIOUS: 4, HUNTING: 5, LOST: 6, RETURNING: 7 };
const DIFF = {
  normal: { hear: 1, spd: 1, search: 1, sight: 9, find: 1, ghost: false },
  hard: { hear: 1.25, spd: 1.08, search: 1.4, sight: 11, find: 1.3, ghost: false },
  nightmare: { hear: 1.5, spd: 1.18, search: 1.8, sight: 13, find: 1.7, ghost: true },
};
const PATROL = [[0, -11], [0, 0], [0, 11], [-11.2, -6], [11.2, -6], [-11.2, 8], [11.2, 8], [0, 13]];
const BAD_WORDS = /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|asshole\w*|dick\w*|slut\w*|whore\w*|bastard\w*)\b/gi; // extend as needed

const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = (v) => Math.round(v * 100) / 100;
const cx = (v) => clampN(v, -11, 11);
const cz = (v) => clampN(v, -14, 14);
function angDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
const turnTo = (a, b, k) => a + angDiff(a, b) * Math.min(1, k);

function cleanName(n) {
  n = String(n || '').replace(/[^\p{L}\p{N} _\-.]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return n || 'Guest' + ((Math.random() * 900 + 100) | 0);
}
function cleanLook(l) {
  l = l && typeof l === 'object' ? l : {};
  const f = (v, max) => clampN(v | 0, 0, max);
  return { skin: f(l.skin, 5), hair: f(l.hair, 5), hairC: f(l.hairC, 7), outfit: f(l.outfit, 4), outC: f(l.outC, 7), pants: f(l.pants, 3), acc: f(l.acc, 4) };
}
function filterText(t) {
  t = t.replace(/https?:\/\/\S+/gi, '[link removed]').replace(/www\.\S+/gi, '[link removed]');
  t = t.replace(/(.)\1{4,}/g, '$1$1$1');
  return t.replace(BAD_WORDS, (m) => '*'.repeat(m.length));
}

// ---------------------------------------------------------------------
// Navigation grid + A* for the Listener (main auditorium only)
// ---------------------------------------------------------------------
function buildGrid() {
  const cs = 0.5, nx = 48, nz = 60;
  const bl = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      bl[j * nx + i] = WORLD.walkMain(-12 + (i + 0.5) * cs, -15 + (j + 0.5) * cs, 0.42) ? 0 : 1;
    }
  }
  return { cs, nx, nz, bl };
}
function cellOf(g, x, z) {
  return [clampN(Math.floor((x + 12) / g.cs), 0, g.nx - 1), clampN(Math.floor((z + 15) / g.cs), 0, g.nz - 1)];
}
function snapFree(g, i, j) {
  if (!g.bl[j * g.nx + i]) return [i, j];
  for (let r = 1; r < 16; r++) {
    let best = null, bd = 1e9;
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= g.nx || b >= g.nz || g.bl[b * g.nx + a]) continue;
        const d = di * di + dj * dj;
        if (d < bd) { bd = d; best = [a, b]; }
      }
    }
    if (best) return best;
  }
  return [i, j];
}
function losFree(g, ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az);
  const n = Math.ceil(d / 0.2);
  for (let k = 0; k <= n; k++) {
    const t = n ? k / n : 0;
    const c = cellOf(g, ax + (bx - ax) * t, az + (bz - az) * t);
    if (g.bl[c[1] * g.nx + c[0]]) return false;
  }
  return true;
}
function findPath(g, sx, sz, tx, tz) {
  const [si, sj] = snapFree(g, ...cellOf(g, sx, sz));
  const [ti, tj] = snapFree(g, ...cellOf(g, tx, tz));
  const N = g.nx * g.nz;
  const gs = new Float32Array(N).fill(1e9);
  const from = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = [];
  const hpush = (f, i) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const hpop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  const h = (i, j) => {
    const dx = Math.abs(i - ti), dz = Math.abs(j - tj);
    return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
  };
  const s0 = sj * g.nx + si;
  gs[s0] = 0;
  hpush(h(si, sj), s0);
  const goal = tj * g.nx + ti;
  const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let found = false;
  while (heap.length) {
    const [, idx] = hpop();
    if (closed[idx]) continue;
    closed[idx] = 1;
    if (idx === goal) { found = true; break; }
    const ci = idx % g.nx, cj = (idx / g.nx) | 0;
    for (const [di, dj] of D8) {
      const a = ci + di, b = cj + dj;
      if (a < 0 || b < 0 || a >= g.nx || b >= g.nz) continue;
      const ni = b * g.nx + a;
      if (g.bl[ni] || closed[ni]) continue;
      if (di && dj && (g.bl[cj * g.nx + a] || g.bl[b * g.nx + ci])) continue;
      const ng = gs[idx] + (di && dj ? Math.SQRT2 : 1);
      if (ng < gs[ni]) { gs[ni] = ng; from[ni] = idx; hpush(ng + h(a, b), ni); }
    }
  }
  if (!found) return [];
  const raw = [];
  for (let c = goal; c !== -1; c = from[c]) {
    raw.push({ x: -12 + ((c % g.nx) + 0.5) * g.cs, z: -15 + (((c / g.nx) | 0) + 0.5) * g.cs });
  }
  raw.reverse();
  if (WORLD.walkMain(tx, tz, 0.42) && raw.length) raw[raw.length - 1] = { x: tx, z: tz };
  // line-of-sight smoothing
  const out = [];
  let i = 0;
  while (i < raw.length - 1) {
    let j = raw.length - 1;
    while (j > i + 1 && !losFree(g, raw[i].x, raw[i].z, raw[j].x, raw[j].z)) j--;
    out.push(raw[j]);
    i = j;
  }
  return out;
}

// ---------------------------------------------------------------------
// GtoRoom - authoritative room
// ---------------------------------------------------------------------
export class GtoRoom {
  constructor(state, env) {
    this.env = env;
    this.reset();
    this.grid = buildGrid();
    this.timer = null;
  }
  reset() {
    this.created = false;
    this.code = '';
    this.pub = false;
    this.players = new Map();
    this.host = null;
    this.phase = 'lobby';
    this.cfg = { mode: 'standard', diff: 'normal', hearVoice: false };
    this.doors = { L: false, R: false };
    this.nextId = 1;
    this.L = null;
    this.noises = [];
    this.tickN = 0;
    this.lastTick = Date.now();
  }
  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.attach(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  attach(ws) {
    let me = null;
    ws.addEventListener('message', (ev) => {
      if (typeof ev.data !== 'string' || ev.data.length > 16000) return;
      let m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (!m || typeof m.t !== 'string') return;
      if (!me) {
        if (m.t === 'hello') me = this.hello(ws, m);
        return;
      }
      if (m.t !== 'sig' && ev.data.length > 1500) return;
      const now = Date.now();
      me.tok = Math.min(80, me.tok + ((now - me.tokT) / 1000) * 60);
      me.tokT = now;
      if (me.tok < 1) return;
      me.tok -= 1;
      this.handle(me, m);
    });
    const drop = () => { if (me) { this.drop(me); me = null; } };
    ws.addEventListener('close', drop);
    ws.addEventListener('error', drop);
  }
  sendTo(p, o) {
    try { p.ws.send(JSON.stringify(o)); } catch (e) { /* socket gone */ }
  }
  bc(o, except) {
    const s = JSON.stringify(o);
    for (const p of this.players.values()) {
      if (p === except) continue;
      try { p.ws.send(s); } catch (e) { /* socket gone */ }
    }
  }
  sys(m, to) {
    const o = { t: 'sys', m, ts: Date.now() };
    if (to) this.sendTo(to, o); else this.bc(o);
  }
  pub_(p) {
    return { id: p.id, name: p.name, look: p.look, ready: p.ready, mic: p.mic, tk: p.tk, dead: p.dead };
  }
  uniqueName(name, self) {
    let n = name, k = 2;
    const taken = (x) => [...this.players.values()].some((p) => p !== self && p.name.toLowerCase() === x.toLowerCase());
    while (taken(n)) n = name.slice(0, 13) + ' ' + k++;
    return n;
  }
  hello(ws, m) {
    const code = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const fail = (e) => { try { ws.send(JSON.stringify({ t: 'err', m: e })); ws.close(); } catch (x) { /* ignore */ } return null; };
    if (code.length < 4) return fail('Invalid lobby code.');
    if (!this.created) {
      if (!m.create) return fail('No such lobby.');
      this.created = true;
      this.code = code;
      this.pub = !!m.pub;
    } else if (m.create) return fail('Lobby code taken, try again.');
    if (this.players.size >= MAX_PLAYERS) return fail('Lobby is full.');
    if (this.phase !== 'lobby') return fail('Game already in progress.');
    const now = Date.now();
    const p = {
      id: 'p' + this.nextId++, ws, name: '', look: cleanLook(m.look), ready: false, mic: 0, tk: false,
      x: 0, z: 0, yaw: 0, pitch: 0, a: 0, hidden: false, dead: false, lastT: now, mvT: 0,
      tok: 80, tokT: now, cb: 5, cbT: now, lastMsg: '', lastMsgT: 0, strikes: 0, mutedUntil: 0,
    };
    p.name = this.uniqueName(cleanName(m.name), p);
    this.players.set(p.id, p);
    if (!this.host) this.host = p.id;
    this.sendTo(p, {
      t: 'welcome', id: p.id, host: this.host, code: this.code, pub: this.pub, phase: this.phase,
      cfg: this.cfg, doors: this.doors, players: [...this.players.values()].map((q) => this.pub_(q)),
    });
    this.bc({ t: 'join', p: this.pub_(p) }, p);
    this.sys(p.name + ' joined.');
    if (!this.timer) { this.lastTick = Date.now(); this.timer = setInterval(() => this.tick(), 100); }
    this.dirUpdate();
    return p;
  }
  drop(p) {
    if (!this.players.delete(p.id)) return;
    if (this.host === p.id) this.host = this.players.size ? this.players.keys().next().value : null;
    this.bc({ t: 'leave', id: p.id, host: this.host });
    if (!this.players.size) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.reset();
      this.dirUpdate(true);
      return;
    }
    this.sys(p.name + ' left.');
    if (this.phase === 'game' && [...this.players.values()].every((q) => q.dead)) this.over('Everyone was caught.');
    this.dirUpdate();
  }
  handle(p, m) {
    switch (m.t) {
      case 'look': p.look = cleanLook(m.look); this.bc({ t: 'upd', id: p.id, look: p.look }); break;
      case 'name': p.name = this.uniqueName(cleanName(m.name), p); this.bc({ t: 'upd', id: p.id, name: p.name }); break;
      case 'ready': if (this.phase === 'lobby') { p.ready = !!m.r; this.bc({ t: 'upd', id: p.id, ready: p.ready }); } break;
      case 'cfg': this.setCfg(p, m); break;
      case 'start': this.start(p); break;
      case 'p': this.move(p, m); break;
      case 'chat': this.chat(p, m); break;
      case 'sig': this.signal(p, m); break;
      case 'mic':
        p.mic = [0, 1, 2].includes(m.m) ? m.m : 0;
        if (p.mic !== 1) p.tk = false;
        this.bc({ t: 'upd', id: p.id, mic: p.mic, tk: p.tk });
        break;
      case 'tk':
        if (p.mic !== 1) return;
        p.tk = !!m.on;
        this.bc({ t: 'tk', id: p.id, on: p.tk });
        break;
      case 'use': this.use(p, m); break;
      default: break;
    }
  }
  setCfg(p, m) {
    if (p.id !== this.host || this.phase !== 'lobby') return;
    if (m.mode === 'standard' || m.mode === 'hardcore') this.cfg.mode = m.mode;
    if (DIFF[m.diff]) this.cfg.diff = m.diff;
    if (typeof m.hearVoice === 'boolean') this.cfg.hearVoice = m.hearVoice;
    this.bc({ t: 'cfg', cfg: this.cfg });
  }
  start(p) {
    if (p.id !== this.host || this.phase !== 'lobby') return;
    const others = [...this.players.values()].filter((q) => q !== p);
    if (!others.every((q) => q.ready)) { this.sys('Everyone must be ready first.', p); return; }
    this.phase = 'game';
    this.doors = { L: false, R: false };
    this.noises = [];
    const sp = [...WORLD.spawns].sort(() => Math.random() - 0.5);
    const out = [];
    let i = 0;
    for (const q of this.players.values()) {
      const s = sp[i++ % sp.length];
      Object.assign(q, { x: s[0], z: s[1], yaw: 0, pitch: 0, a: 0, hidden: false, dead: false, lastT: Date.now(), mvT: 0 });
      out.push({ id: q.id, x: q.x, z: q.z, yaw: 0 });
    }
    this.L = { x: 0, z: -12, yaw: Math.PI, hy: Math.PI, s: S.IDLE, tx: 0, tz: 0, path: null, pi: 0, t: 0, wait: 4, interest: 0, searchT: 0, huntId: null, lastSeen: 0, repath: 0, ghostT: 25, grace: 8, turnDir: 1 };
    this.bc({ t: 'phase', phase: 'game', cfg: this.cfg, spawns: out, doors: this.doors });
    this.sys('The film has ended. Please remain seated.');
    this.dirUpdate();
  }
  over(reason) {
    this.phase = 'lobby';
    this.L = null;
    this.doors = { L: false, R: false };
    for (const q of this.players.values()) { q.ready = false; q.dead = false; q.hidden = false; q.a = 0; }
    this.bc({ t: 'over', reason, players: [...this.players.values()].map((q) => this.pub_(q)) });
    this.dirUpdate();
  }
  move(p, m) {
    if (this.phase !== 'game' || p.dead || p.hidden) return;
    const now = Date.now();
    const dt = clampN((now - p.lastT) / 1000, 0.03, 0.6);
    p.lastT = now;
    const x = +m.x, z = +m.z;
    if (!isFinite(x) || !isFinite(z)) return;
    const a = m.a | 0;
    const A = a >= 0 && a <= 4 ? a : 0;
    const max = (A === 2 ? 6.4 : A === 3 ? 2.2 : 4.2) * dt + 0.5;
    const dist = Math.hypot(x - p.x, z - p.z);
    if (dist > max || !WORLD.inside(x, z, this.doors, 0.3)) {
      this.sendTo(p, { t: 'corr', x: p.x, z: p.z });
      return;
    }
    if (dist > 0.02) p.mvT = now;
    p.x = x; p.z = z; p.a = A;
    p.yaw = isFinite(+m.yaw) ? +m.yaw : p.yaw;
    p.pitch = clampN(isFinite(+m.pitch) ? +m.pitch : 0, -1.5, 1.5);
  }
  noise(x, z, r, pri) { this.noises.push({ x, z, r, pri }); }
  use(p, m) {
    if (this.phase !== 'game' || p.dead) return;
    if (m.id === 'door') {
      const k = m.k === 'R' ? 'R' : 'L';
      const dp = WORLD.doorPos[k];
      if (Math.hypot(p.x - dp.x, p.z - dp.z) > 2.6) return;
      const open = !this.doors[k];
      if (!open) {
        // never close a door on somebody standing in the doorway or the room behind it
        for (const q of this.players.values()) {
          if (q.z > 14.4 && Math.abs(q.x - dp.x) < 2.2) { this.sys('Something is in the way.', p); return; }
        }
      }
      this.doors[k] = open;
      this.bc({ t: 'door', k, o: open });
      if (k === 'R') this.noise(dp.x, dp.z, open ? 22 : 12, 0.9);
      else this.noise(dp.x, dp.z, open ? 13 : 8, 0.6);
    } else if (m.id === 'hide') {
      if (p.hidden) {
        p.hidden = false; p.a = 0;
        this.bc({ t: 'hid', id: p.id, h: false });
      } else if (WORLD.nearSeat(p.x, p.z, 1.3) && p.a !== 2) {
        p.hidden = true; p.a = 5;
        this.bc({ t: 'hid', id: p.id, h: true });
        this.noise(p.x, p.z, 6, 0.5);
      }
    }
  }
  chat(p, m) {
    const now = Date.now();
    if (now < p.mutedUntil) { this.sys('You are timed out for ' + Math.ceil((p.mutedUntil - now) / 1000) + 's.', p); return; }
    let txt = String(m.m || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!txt) return;
    p.cb = Math.min(5, p.cb + (now - p.cbT) / 1500);
    p.cbT = now;
    if (p.cb < 1) {
      p.strikes++;
      if (p.strikes >= 3) { p.mutedUntil = now + 15000; p.strikes = 0; this.sys('Spam detected: chat disabled for 15s.', p); }
      else this.sys('Slow down.', p);
      return;
    }
    p.cb -= 1;
    if (txt.toLowerCase() === p.lastMsg && now - p.lastMsgT < 10000) { this.sys('Duplicate message.', p); return; }
    p.lastMsg = txt.toLowerCase();
    p.lastMsgT = now;
    txt = filterText(txt);
    const inGame = this.phase === 'game';
    const sc = !inGame ? 'all' : p.dead ? 'dead' : 'near';
    const msg = { t: 'chat', id: p.id, n: p.name, m: txt, ts: now, sc };
    for (const q of this.players.values()) {
      if (sc === 'all') this.sendTo(q, msg);
      else if (sc === 'dead') { if (q.dead) this.sendTo(q, msg); }
      else if (q === p || Math.hypot(q.x - p.x, q.z - p.z) <= CHAT_RANGE) this.sendTo(q, msg);
    }
  }
  signal(p, m) {
    const q = this.players.get(m.to);
    if (!q || q === p || !m.d || typeof m.d !== 'object') return;
    this.sendTo(q, { t: 'sig', from: p.id, d: m.d });
  }
  // ---- Listener -----------------------------------------------------
  setS(s) { this.L.s = s; }
  goto(x, z) {
    const L = this.L;
    const path = findPath(this.grid, L.x, L.z, x, z);
    L.path = path.length ? path : null;
    L.pi = 0;
  }
  wander() {
    const L = this.L;
    let x, z;
    if (Math.random() < 0.7) {
      const n = PATROL[(Math.random() * PATROL.length) | 0];
      x = cx(n[0] + (Math.random() - 0.5) * 3); z = cz(n[1] + (Math.random() - 0.5) * 3);
    } else {
      for (let i = 0; i < 20; i++) {
        x = -11 + Math.random() * 22; z = -14 + Math.random() * 28;
        if (WORLD.walkMain(x, z, 0.5)) break;
      }
    }
    this.goto(x, z);
    if (!L.path) L.wait = 1 + Math.random() * 2;
  }
  follow(dt, sp) {
    const L = this.L;
    if (!L.path || !L.path.length) return true;
    let step = sp * dt;
    while (step > 0 && L.pi < L.path.length) {
      const t = L.path[L.pi];
      const dx = t.x - L.x, dz = t.z - L.z, d = Math.hypot(dx, dz);
      L.yaw = turnTo(L.yaw, Math.atan2(-dx, -dz), dt * 5);
      if (d <= step) { L.x = t.x; L.z = t.z; step -= d; L.pi++; }
      else { L.x += (dx / d) * step; L.z += (dz / d) * step; step = 0; }
    }
    L.hy = L.yaw;
    return L.pi >= L.path.length;
  }
  kill(p) {
    p.dead = true; p.hidden = false; p.a = 0; p.tk = false;
    this.bc({ t: 'dead', id: p.id });
    this.sys(p.name + ' was caught.');
    const L = this.L;
    L.path = null; L.tx = p.x; L.tz = p.z; L.searchT = 5; L.wait = 0;
    this.setS(S.SEARCHING);
    const all = [...this.players.values()];
    if (this.cfg.mode === 'hardcore') this.over(p.name + ' was caught. Hardcore run ended.');
    else if (all.every((q) => q.dead)) this.over('Everyone was caught.');
  }
  sim(dt) {
    const L = this.L;
    if (!L) return;
    const D = DIFF[this.cfg.diff] || DIFF.normal;
    const now = Date.now();
    const alive = [...this.players.values()].filter((p) => !p.dead);
    if (!alive.length) return;
    // 1. gather sound sources
    const src = [];
    for (const p of alive) {
      let r = 0, pri = 0;
      const moving = now - p.mvT < 350;
      if (!p.hidden && moving) {
        if (p.a === 2) { r = 20; pri = 0.8; }
        else if (p.a === 1) { r = 8; pri = 0.35; }
        else if (p.a === 3) { r = 2.5; pri = 0.1; }
      }
      if (this.cfg.hearVoice && p.tk && r < 13) { r = 13; pri = Math.max(pri, 0.55); }
      if (r > 0) src.push({ x: p.x, z: p.z, r, pri });
    }
    for (const n of this.noises) src.push(n);
    this.noises.length = 0;
    if (L.grace > 0) { L.grace -= dt; src.length = 0; }
    if (D.ghost) {
      L.ghostT -= dt;
      if (L.ghostT <= 0) {
        L.ghostT = 18 + Math.random() * 28;
        const p = alive[(Math.random() * alive.length) | 0];
        src.push({ x: cx(p.x + (Math.random() - 0.5) * 16), z: cz(p.z + (Math.random() - 0.5) * 16), r: 7, pri: 0.5, ghost: true });
      }
    }
    // 2. perceive: pick the most interesting audible sound
    let best = null, bs = 0;
    for (const s of src) {
      const d = Math.hypot(s.x - L.x, s.z - L.z);
      let er = s.r * D.hear;
      if (WORLD.occlusion(s.x, s.z, L.x, L.z, this.doors)) er *= 0.45;
      if (d >= er) continue;
      const sc = s.pri * (1 - d / er) + Math.random() * 0.06;
      if (sc > bs) { bs = sc; best = s; best.d = d; }
    }
    if (best && bs > 0.09 && L.s !== S.HUNTING && L.s !== S.LISTENING) {
      if (L.s !== S.INVESTIGATING || bs > L.interest * 1.2) {
        L.interest = bs;
        const j = 0.4 + best.d * 0.1; // estimate gets worse with distance
        L.tx = cx(best.x + (Math.random() - 0.5) * 2 * j);
        L.tz = cz(best.z + (Math.random() - 0.5) * 2 * j);
        L.hy = Math.atan2(-(L.tx - L.x), -(L.tz - L.z));
        L.path = null;
        if (bs < 0.2 && L.s !== S.INVESTIGATING) { this.setS(S.SUSPICIOUS); L.t = 0.6 + Math.random() * 0.9; }
        else { this.setS(S.LISTENING); L.t = 0.8 + Math.random() * 1.7; }
      }
    }
    // 3. vision (cone + distance + wall occlusion). Hidden players are only found up close.
    const vy = L.s === S.LISTENING || L.s === S.SUSPICIOUS ? L.hy : L.yaw;
    const fx = -Math.sin(vy), fz = -Math.cos(vy);
    let seen = null, seenD = 1e9;
    for (const p of alive) {
      const dx = p.x - L.x, dz = p.z - L.z, d = Math.hypot(dx, dz);
      const close = d < 2.2 && (L.s === S.SEARCHING || L.s === S.INVESTIGATING || L.s === S.HUNTING);
      if (p.hidden) {
        if (close && Math.random() < 0.45 * D.find * dt) {
          p.hidden = false; p.a = 0;
          this.bc({ t: 'hid', id: p.id, h: false });
          seen = p; seenD = d;
        }
        continue;
      }
      if (d > D.sight) continue;
      if (!close && (dx * fx + dz * fz) / (d || 1) < 0.55) continue;
      if (WORLD.occlusion(p.x, p.z, L.x, L.z, this.doors)) continue;
      if (d < seenD) { seen = p; seenD = d; }
    }
    L.lastSeen += dt;
    if (seen) {
      L.lastSeen = 0; L.tx = seen.x; L.tz = seen.z;
      if (L.s !== S.HUNTING) { this.setS(S.HUNTING); L.path = null; L.repath = 0; }
      L.huntId = seen.id;
    }
    // 4. act
    const sp = D.spd;
    switch (L.s) {
      case S.IDLE:
      case S.RETURNING:
        if (!L.path) { L.wait -= dt; if (L.wait <= 0) this.wander(); }
        else if (this.follow(dt, 1.3 * sp)) { L.path = null; L.wait = 2 + Math.random() * 5; if (L.s === S.RETURNING) this.setS(S.IDLE); }
        break;
      case S.LISTENING:
        L.t -= dt;
        if (L.t <= 0) { this.setS(S.INVESTIGATING); this.goto(L.tx, L.tz); }
        break;
      case S.SUSPICIOUS:
        L.t -= dt;
        if (L.t <= 0) {
          if (Math.random() < 0.55) { this.setS(S.INVESTIGATING); this.goto(L.tx, L.tz); }
          else { this.setS(S.RETURNING); L.wait = 0; this.wander(); }
        }
        break;
      case S.INVESTIGATING:
      case S.LOST:
        if (!L.path) this.goto(L.tx, L.tz);
        if (!L.path || this.follow(dt, (L.s === S.LOST ? 2.4 : 2.0) * sp)) {
          L.path = null; this.setS(S.SEARCHING);
          L.searchT = (3 + Math.random() * 4) * D.search; L.wait = 0; L.turnDir = Math.random() < 0.5 ? -1 : 1;
        }
        break;
      case S.SEARCHING:
        L.searchT -= dt;
        if (L.path) {
          if (this.follow(dt, 1.2 * sp)) { L.path = null; L.wait = 0.6 + Math.random() * 1.2; }
        } else {
          L.wait -= dt;
          L.yaw += dt * 0.9 * L.turnDir; L.hy = L.yaw;
          if (L.wait <= 0) {
            const a = Math.random() * 6.283, r = 1 + Math.random() * 2.5;
            this.goto(cx(L.tx + Math.cos(a) * r), cz(L.tz + Math.sin(a) * r));
            L.turnDir = Math.random() < 0.5 ? -1 : 1;
            if (!L.path) L.wait = 0.8;
          }
        }
        if (L.searchT <= 0) { this.setS(S.RETURNING); L.path = null; L.wait = 0; this.wander(); }
        break;
      case S.HUNTING: {
        const tgt = this.players.get(L.huntId);
        if (!tgt || tgt.dead) { this.setS(S.SEARCHING); L.path = null; L.searchT = 4 * D.search; break; }
        L.repath -= dt;
        if (L.repath <= 0 || !L.path) { L.repath = 0.5; this.goto(L.tx, L.tz); }
        this.follow(dt, 3.3 * sp);
        const d = Math.hypot(tgt.x - L.x, tgt.z - L.z);
        const room = WORLD.inRoom(tgt.x, tgt.z);
        const grab = room && this.doors[room] && Math.hypot(L.x - WORLD.doorPos[room].x, L.z - WORLD.doorPos[room].z) < 1.6;
        if (!tgt.hidden && (d < 0.95 || grab)) { this.kill(tgt); break; }
        if (L.lastSeen > 2.5) { this.setS(S.LOST); L.path = null; }
        break;
      }
      default: break;
    }
  }
  tick() {
    const now = Date.now();
    const dt = Math.min(0.25, (now - this.lastTick) / 1000);
    this.lastTick = now;
    if (this.phase === 'game') {
      this.sim(dt);
      if (this.phase !== 'game') return;
      const pl = [];
      for (const p of this.players.values()) pl.push([p.id, r2(p.x), r2(p.z), r2(p.yaw), r2(p.pitch), p.hidden ? 5 : p.a]);
      const L = this.L;
      this.bc({ t: 'st', p: pl, L: L ? { x: r2(L.x), z: r2(L.z), yaw: r2(L.yaw), hy: r2(L.hy), s: L.s } : null });
    }
    this.tickN++;
    if (this.pub && this.tickN % 300 === 0) this.dirUpdate();
  }
  dirUpdate(gone) {
    if (!this.pub || !this.env || !this.env.DIR || !this.code) return;
    try {
      const stub = this.env.DIR.get(this.env.DIR.idFromName('main'));
      const host = this.players.get(this.host);
      stub.fetch('https://gto.internal/update', {
        method: 'POST',
        body: JSON.stringify({ code: this.code, count: gone ? 0 : this.players.size, max: MAX_PLAYERS, host: host ? host.name : '', phase: this.phase, diff: this.cfg.diff }),
      }).catch(() => {});
    } catch (e) { /* directory is best effort */ }
  }
}

// ---------------------------------------------------------------------
// GtoDirectory - public lobby listing
// ---------------------------------------------------------------------
export class GtoDirectory {
  constructor() { this.rooms = new Map(); }
  async fetch(req) {
    const url = new URL(req.url);
    const now = Date.now();
    for (const [k, v] of this.rooms) if (now - v.ts > 90000) this.rooms.delete(k);
    if (url.pathname === '/update' && req.method === 'POST') {
      let b;
      try { b = await req.json(); } catch (e) { return new Response('bad', { status: 400 }); }
      const code = String(b.code || '').slice(0, 6);
      if (!code) return new Response('bad', { status: 400 });
      if (!b.count) this.rooms.delete(code);
      else this.rooms.set(code, { code, count: b.count | 0, max: b.max | 0, host: String(b.host || '').slice(0, 16), phase: b.phase === 'game' ? 'game' : 'lobby', diff: String(b.diff || ''), ts: now });
      return new Response('ok');
    }
    const list = [...this.rooms.values()].filter((r) => r.phase === 'lobby' && r.count < r.max).map(({ ts, ...r }) => r);
    return new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
}

// ---------------------------------------------------------------------
// Worker entry
// ---------------------------------------------------------------------
let PAGE = null;
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      const code = (url.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (code.length < 4) return new Response('bad room', { status: 400 });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
    }
    if (url.pathname === '/api/lobbies') {
      return env.DIR.get(env.DIR.idFromName('main')).fetch('https://gto.internal/list');
    }
    if (url.pathname === '/api/ice') {
      let ice = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
      // Optional TURN (strongly recommended for voice behind strict NATs)
      if (env.TURN_KEY_ID && env.TURN_KEY_API_TOKEN) {
        try {
          const r = await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/' + env.TURN_KEY_ID + '/credentials/generate', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + env.TURN_KEY_API_TOKEN, 'content-type': 'application/json' },
            body: JSON.stringify({ ttl: 86400 }),
          });
          if (r.ok) { const j = await r.json(); if (j.iceServers) ice = ice.concat(j.iceServers); }
        } catch (e) { /* fall back to STUN only */ }
      } else if (env.TURN_URLS) {
        ice.push({ urls: String(env.TURN_URLS).split(','), username: env.TURN_USER || '', credential: env.TURN_PASS || '' });
      }
      return new Response(JSON.stringify(ice), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    }
    if (!PAGE) PAGE = CLIENT_HTML.replace('__GTO_WORLD__', () => '(' + gtoWorld.toString() + ')()');
    return new Response(PAGE, {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'permissions-policy': 'microphone=(self)',
      },
    });
  },
};

// =====================================================================
// CLIENT (single page). Written without template literals or ${ } so it
// can live inside String.raw safely.
// =====================================================================
const CLIENT_HTML = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>PLEASE REMAIN SEATED</title>
<style>
*{box-sizing:border-box}
html,body{margin:0;height:100%;overflow:hidden;background:#050304;color:#e6dccb;font:14px/1.4 system-ui,Segoe UI,sans-serif;user-select:none}
#gl{position:fixed;inset:0;width:100%;height:100%;display:block}
.scr{position:fixed;inset:0;display:none;z-index:10;align-items:center;justify-content:center}
.scr.on{display:flex}
.panel{background:rgba(12,6,7,.84);border:1px solid #3a1a1e;padding:22px 26px;border-radius:6px;backdrop-filter:blur(6px);box-shadow:0 0 70px #000;max-height:92vh;overflow:auto}
h1{font:700 46px Georgia,serif;letter-spacing:.2em;margin:0 0 4px;color:#dccfb8;text-shadow:0 0 22px #7a1620;text-align:center}
h2{font:600 18px Georgia,serif;letter-spacing:.14em;margin:0 0 12px;color:#d9cdb8}
.sub{text-align:center;color:#8c7a70;letter-spacing:.3em;font-size:11px;margin-bottom:22px}
button,select,input[type=text]{font:inherit;color:#e6dccb;background:#1a0d0f;border:1px solid #4a2227;border-radius:4px;padding:8px 14px}
button{cursor:pointer;transition:.15s}
button:hover:not(:disabled){background:#341419;border-color:#8a2a33}
button:disabled{opacity:.4;cursor:default}
button.big{display:block;width:260px;margin:8px auto;font-size:16px;letter-spacing:.12em;padding:11px}
button.on{background:#5a1c24;border-color:#a8323d}
input[type=range]{width:180px;accent-color:#a8323d}
.row{display:flex;align-items:center;gap:10px;margin:6px 0}
.row>label{width:190px;color:#b9a99a}
.col{display:flex;flex-direction:column;gap:10px}
.cols{display:flex;gap:18px;align-items:flex-start}
.sw{display:inline-block;width:20px;height:20px;border-radius:50%;border:2px solid transparent;margin-right:4px;cursor:pointer;vertical-align:middle}
.sw.sel{border-color:#fff}
.pl{display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid #2a1215;min-width:300px}
.pl .nm{flex:1;font-weight:600}
.tag{font-size:11px;padding:2px 6px;border-radius:3px;background:#2a1215;color:#b9a99a}
.tag.ok{background:#1f4a2a;color:#9be3ac}
.tag.rd{background:#5a1c24;color:#ffb3ba}
.dot{width:9px;height:9px;border-radius:50%;background:#444;display:inline-block}
.dot.tk{background:#4ade80;box-shadow:0 0 8px #4ade80}
.small{font-size:12px;color:#8c7a70}
#hud{position:fixed;inset:0;z-index:12;pointer-events:none;display:none}
#hud.on{display:block}
#vig{position:absolute;inset:0;background:radial-gradient(ellipse at center,transparent 35%,rgba(0,0,0,.9) 100%);opacity:0;transition:opacity .4s}
#dot{position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px;border-radius:50%;background:rgba(255,255,255,.45)}
#hint{position:absolute;left:50%;top:56%;transform:translateX(-50%);color:#e6dccb;opacity:0;transition:.2s;font-size:13px;letter-spacing:.1em;text-shadow:0 0 6px #000}
#mic{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);font-size:12px;letter-spacing:.12em;color:#8c7a70;display:flex;gap:8px;align-items:center;text-shadow:0 0 6px #000}
#chat{position:absolute;left:16px;bottom:56px;width:min(460px,70vw);transition:opacity .5s;opacity:0}
#chat.show{opacity:1}
#chatlist{max-height:240px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;gap:2px;text-shadow:0 0 4px #000,0 0 4px #000;word-break:break-word}
#chatlist.hist{max-height:42vh;overflow-y:auto;background:rgba(0,0,0,.45);padding:6px;border-radius:4px;pointer-events:auto}
#chatin{display:none;width:100%;margin-top:6px;pointer-events:auto;user-select:text}
#chat.open #chatin{display:block}
.cl .ts{color:#7a6c64;font-size:.85em;margin-right:4px}
.cl .nm{font-weight:700;margin-right:4px}
.cl.near .nm{color:#e9d9b6}.cl.all .nm{color:#9fc4ff}.cl.dead .nm{color:#ff8a93}
.cl.sys{color:#8c7a70;font-style:italic}
.cl.dead .tx{color:#c9888d}
#plist{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:none;pointer-events:auto;background:rgba(10,5,6,.88);border:1px solid #3a1a1e;border-radius:6px;padding:14px}
#plist.on{display:block}
#toast{position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:50;background:rgba(20,8,10,.92);border:1px solid #6a2a31;padding:8px 16px;border-radius:4px;opacity:0;transition:.3s;pointer-events:none}
#toast.on{opacity:1}
#deadov{position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;background:radial-gradient(ellipse at center,rgba(60,0,0,.1),rgba(0,0,0,.75));font:700 34px Georgia,serif;letter-spacing:.2em;color:#c14a55}
#deadov.on{display:flex}
#deadov small{font:13px system-ui;color:#b9a99a;letter-spacing:.1em;margin-top:8px}
#crash{position:fixed;left:0;right:0;top:0;z-index:99;display:none;background:#5a0f18;color:#fff;padding:10px 16px;font:14px system-ui}
#menu{justify-content:flex-start;align-items:center;padding-left:7vw;background:linear-gradient(90deg,rgba(1,0,0,.94) 0%,rgba(2,0,1,.78) 38%,rgba(2,0,1,.25) 70%,rgba(2,0,1,.55) 100%);overflow:hidden}
.mfx{position:absolute;inset:0;pointer-events:none}
.mgrain{position:absolute;inset:-40%;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E");opacity:.1;mix-blend-mode:screen;animation:grn .6s steps(6) infinite}
@keyframes grn{0%{transform:translate(0,0)}20%{transform:translate(-3%,2%)}40%{transform:translate(2%,-3%)}60%{transform:translate(-2%,-1%)}80%{transform:translate(3%,3%)}100%{transform:translate(0,0)}}
.mproj{position:absolute;inset:0;background:radial-gradient(ellipse at 78% 18%,rgba(150,20,30,.22),transparent 55%),radial-gradient(ellipse at center,transparent 40%,rgba(0,0,0,.85) 100%);animation:pflk 5s infinite}
@keyframes pflk{0%,100%{opacity:1}8%{opacity:.7}9%{opacity:1}47%{opacity:.9}48%{opacity:.5}49%{opacity:1}73%{opacity:.8}}
.perf{position:absolute;top:0;bottom:0;width:26px;background:repeating-linear-gradient(180deg,transparent 0 14px,rgba(220,200,170,.16) 14px 30px,transparent 30px 44px);opacity:.55}
.pfl{left:14px}.pfr{right:14px}
.mwrap{position:relative;max-width:640px}
.mark{display:flex;gap:18px;font:11px ui-monospace,Consolas,monospace;letter-spacing:.32em;color:#8a2a33;margin-bottom:18px}
.mark span{padding:3px 0;border-top:1px solid #4a1a20;border-bottom:1px solid #4a1a20}
#ttl{font:700 clamp(46px,9vw,112px)/.9 Georgia,'Times New Roman',serif;letter-spacing:.08em;margin:0;text-align:left;color:#d9cbb0;text-shadow:0 0 28px rgba(150,20,30,.55),0 0 2px #000;display:flex;flex-direction:column}
#ttl span{display:block;animation:tflk 7s infinite}
#ttl .t2{animation-delay:-2.3s;color:#c9bba0}
#ttl .t3{animation-delay:-4.1s;color:#b0303b;text-shadow:0 0 34px rgba(190,30,45,.7),0 0 2px #000}
@keyframes tflk{0%,100%{opacity:1}3%{opacity:.25}4%{opacity:1}5%{opacity:.5}6%{opacity:1}55%{opacity:1}56%{opacity:.35;transform:translateX(3px)}57%{opacity:1;transform:none}}
.msub{margin:20px 0 30px;font:12px ui-monospace,Consolas,monospace;letter-spacing:.28em;color:#8c7a70}
.mnu{display:flex;flex-direction:column;gap:2px;max-width:430px}
.mnu button{display:flex;align-items:baseline;gap:14px;text-align:left;background:linear-gradient(90deg,rgba(40,8,12,.55),rgba(10,3,4,.15));border:0;border-left:3px solid #4a1a20;border-radius:0;padding:12px 16px;color:#cdbfa8;font:600 17px Georgia,serif;letter-spacing:.2em;transition:.18s}
.mnu button b{font:11px ui-monospace,Consolas,monospace;color:#6a3a40;letter-spacing:.1em}
.mnu button span{flex:1}
.mnu button small{font:11px ui-monospace,Consolas,monospace;letter-spacing:.12em;color:#6a5a52;opacity:0;transition:.18s}
.mnu button:hover{background:linear-gradient(90deg,rgba(120,18,28,.6),rgba(20,4,6,.2));border-left-color:#c0303d;padding-left:28px;color:#fff;box-shadow:0 0 30px rgba(150,20,30,.25)}
.mnu button:hover small{opacity:1}
.annc{margin-top:30px;min-height:22px;font:italic 15px Georgia,serif;color:#9a8878;letter-spacing:.06em;transition:opacity .9s}
.ticket{position:absolute;right:5vw;bottom:5vh;border:1px dashed #5a2a30;padding:10px 16px;text-align:right;font:11px ui-monospace,Consolas,monospace;letter-spacing:.2em;color:#7a5a58;transform:rotate(-2deg);background:rgba(10,3,4,.5)}
.ticket b{display:block;color:#b8a890;font-size:14px;margin-bottom:4px}
@media(max-width:700px){#menu{padding-left:6vw}.ticket{display:none}.mark{display:none}}
</style>
<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}</script>
</head><body>
<canvas id="gl"></canvas>
<div id="crash"></div>
<script>(function(){function show(m){var b=document.getElementById("crash");if(!b)return;b.style.display="block";b.textContent="The game failed to start: "+m+" Try Chrome or Edge, check your connection, then refresh.";}addEventListener("error",function(e){if(!window.__gtoReady)show(e.message||"script error.");});setTimeout(function(){if(!window.__gtoReady)show("the game files did not load.");},9000);})();</script>

<div class="scr on" id="menu">
  <div class="mfx"><i class="mgrain"></i><i class="mproj"></i><i class="perf pfl"></i><i class="perf pfr"></i></div>
  <div class="mwrap">
    <div class="mark"><span>ONE SHOWING ONLY</span><span>ADMIT 1-4</span><span>NO LATE ENTRY</span></div>
    <h1 id="ttl"><span class="t1">PLEASE</span><span class="t2">REMAIN</span><span class="t3">SEATED</span></h1>
    <div class="msub">THE LAST SCREENING &nbsp;/&nbsp; A FILM YOU WILL NOT FORGET</div>
    <nav class="mnu">
      <button id="bPlay"><b>01</b><span>TAKE YOUR SEAT</span><small>solo screening</small></button>
      <button id="bMulti"><b>02</b><span>BRING COMPANY</span><small>up to four seats</small></button>
      <button id="bSet"><b>03</b><span>PROJECTION BOOTH</span><small>settings</small></button>
      <button id="bCred"><b>04</b><span>END CREDITS</span><small></small></button>
      <button id="bQuit"><b>05</b><span>LEAVE</span><small>if you can</small></button>
    </nav>
    <div class="annc" id="annc"></div>
  </div>
  <div class="ticket"><b>ROW F &middot; SEAT 7</b><span>THE LISTENER IS ALREADY INSIDE</span></div>
</div>

<div class="scr" id="mp"><div class="panel" style="width:460px">
  <h2>MULTIPLAYER</h2>
  <div class="row"><label>Your name</label><input type="text" id="mpName" maxlength="16"></div>
  <div class="row"><button id="bCreate">Create lobby</button><label style="width:auto"><input type="checkbox" id="mpPub"> Public</label></div>
  <div class="row"><input type="text" id="mpCode" maxlength="6" placeholder="CODE" style="width:110px;text-transform:uppercase"><button id="bJoin">Join with code</button></div>
  <h2 style="margin-top:16px">PUBLIC LOBBIES <button id="bRef" style="padding:2px 8px;font-size:12px">refresh</button></h2>
  <div id="pubList" class="small">Loading...</div>
  <div class="row" style="margin-top:14px"><button id="bMpBack">Back</button></div>
</div></div>

<div class="scr" id="lobby"><div class="panel" style="width:min(1000px,96vw);position:absolute;left:2vw;top:3vh;max-height:68vh;background:rgba(8,4,5,.74)">
  <div class="cols">
    <div style="flex:1;min-width:320px">
      <h2>LOBBY <span class="tag" id="lbCode"></span> <button id="bCopy" style="padding:2px 8px;font-size:12px">copy code</button></h2>
      <div id="roster"></div>
      <h2 style="margin-top:14px">SESSION</h2>
      <div class="row"><label>Mode</label><select id="cfgMode"><option value="standard">Standard</option><option value="hardcore">Hardcore</option></select></div>
      <div class="row"><label>Difficulty</label><select id="cfgDiff"><option value="normal">Normal</option><option value="hard">Hard</option><option value="nightmare">Nightmare</option></select></div>
      <div class="row"><label>Listener hears voice chat</label><input type="checkbox" id="cfgVoice"></div>
      <div class="small" id="cfgNote">Only the host can change these.</div>
      <div class="row" style="margin-top:12px"><button id="bReady">Ready</button><button id="bStart" class="on">Start</button><button id="bLeave">Leave</button></div>
    </div>
    <div style="width:340px">
      <h2>YOUR IDENTITY</h2>
      <div class="row"><label style="width:70px">Name</label><input type="text" id="lbName" maxlength="16" style="width:170px"></div>
      <div id="look"></div>
      <h2 style="margin-top:14px">VOICE</h2>
      <div class="row"><button id="bMic">Enable microphone</button><button id="bMute">Mute</button></div>
      <div class="small">Push to talk: <b id="pttName"></b> &nbsp; Mute: M &nbsp; Chat: T</div>
    </div>
  </div>
</div></div>

<div class="scr" id="pause"><div class="panel" style="text-align:center;min-width:300px">
  <h2>PAUSED</h2>
  <div id="proster" style="margin-bottom:10px"></div>
  <button class="big" id="bResume">RESUME</button>
  <button class="big" id="bPSet">SETTINGS</button>
  <button class="big" id="bPLeave">LEAVE</button>
  <div class="small" style="margin-top:8px">The cinema does not pause. Neither does The Listener.</div>
</div></div>

<div class="scr" id="settings"><div class="panel" style="width:560px"><h2>SETTINGS</h2><div id="setBody"></div>
  <div class="row" style="margin-top:12px"><button id="bSetClose">Close</button></div></div></div>

<div class="scr" id="credits"><div class="panel" style="text-align:center">
  <h2>CREDITS</h2><p>PLEASE REMAIN SEATED<br>Design, code and direction: GoldeTheOlde</p>
  <button id="bCredClose">Close</button></div></div>

<div class="scr" id="over"><div class="panel" style="text-align:center"><h2 id="overT">THANK YOU FOR ATTENDING</h2><p id="overM"></p></div></div>

<div id="hud">
  <div id="vig"></div><div id="dot"></div><div id="hint">E</div>
  <div id="mic"><span class="dot" id="micDot"></span><span id="micTxt">MIC OFF</span></div>
  <div id="chat"><div id="chatlist"></div><input type="text" id="chatin" maxlength="200" autocomplete="off" placeholder="Say something nearby..."></div>
  <div id="plist"></div>
  <div id="deadov">YOU WERE CAUGHT<small>Spectating. Click to switch view.</small></div>
</div>
<div id="toast"></div>

<script type="module">
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {SSAOPass} from 'three/addons/postprocessing/SSAOPass.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';

const __name = (fn) => fn; // the deploy bundler wraps functions with this helper; the browser copy of the world code needs it
const WORLD = __GTO_WORLD__;

/* ------------------------------ helpers ------------------------------ */
const $=s=>document.querySelector(s);
const h=(tag,props,...kids)=>{const e=document.createElement(tag);if(props)for(const k in props){if(k==='class')e.className=props[k];else if(k.slice(0,2)==='on')e.addEventListener(k.slice(2),props[k]);else if(k==='style')e.style.cssText=props[k];else e[k]=props[k];}for(const c of kids.flat())if(c!=null)e.append(c.nodeType?c:document.createTextNode(String(c)));return e;};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=THREE.MathUtils.lerp, damp=THREE.MathUtils.damp;
const angDiff=(a,b)=>{let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return d;};
let toastT=0;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),3200);}

/* ------------------------------ settings ----------------------------- */
const DEF={master:.8,voice:1,micMode:'ptt',vad:.04,ptt:'KeyV',mic:'',spk:'',sens:1,fov:75,bright:1,gfx:'high',bob:true,tags:true,chatSize:14,chatOp:.9,name:'',look:null};
let S=Object.assign({},DEF);
try{Object.assign(S,JSON.parse(localStorage.getItem('gto_s')||'{}'));}catch(e){}
const save=()=>{try{localStorage.setItem('gto_s',JSON.stringify(S));}catch(e){}};
const prFor=()=>Math.min(devicePixelRatio,S.gfx==='ultra'?2:S.gfx==='low'?1:1.75);

/* ------------------------------ look data ---------------------------- */
const SKIN=['#f1d3b8','#e0b48f','#c68d63','#a06a45','#774a2f','#4a2f1f'];
const HAIRC=['#1a1410','#3b2a1c','#6b4423','#b08040','#c9c0b0','#8a2b1f','#2f3e57','#4a2b57'];
const OUTC=['#7a1f2b','#2e4a6b','#3f5b3a','#c9a24b','#d8d2c4','#222428','#6a3f78','#b4562a'];
const PANTS=['#222833','#4a4036','#2b2b2b','#3d4f63'];
const HAIRN=['Bald','Short','Long','Bun','Ponytail','Spiky'],OUTN=['T-shirt','Hoodie','Jacket','Coat','Sweater'],ACCN=['None','Glasses','Cap','Headphones','Scarf'],PANN=['Dark jeans','Khaki','Black','Blue jeans'];
const rnd=n=>Math.floor(Math.random()*n);
if(!S.look)S.look={skin:rnd(6),hair:1+rnd(5),hairC:rnd(8),outfit:rnd(5),outC:rnd(8),pants:rnd(4),acc:rnd(5)};
if(!S.name)S.name='Guest'+(100+rnd(900));

/* ------------------------------ audio -------------------------------- */
let AC=null,master=null,stepBuf=null;
function noiseBuf(sec){const b=AC.createBuffer(1,AC.sampleRate*sec,AC.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return b;}
function ensureAudio(){
  if(AC){if(AC.state==='suspended')AC.resume();return AC;}
  AC=new (window.AudioContext||window.webkitAudioContext)();
  master=AC.createGain();master.gain.value=S.master;master.connect(AC.destination);
  if(S.spk&&AC.setSinkId)AC.setSinkId(S.spk).catch(()=>{});
  const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=50;
  const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=120;
  const g=AC.createGain();g.gain.value=.03;o.connect(lp);lp.connect(g);g.connect(master);o.start();
  const ns=AC.createBufferSource();ns.buffer=noiseBuf(2);ns.loop=true;
  const bp=AC.createBiquadFilter();bp.type='bandpass';bp.frequency.value=900;bp.Q.value=.7;
  const ng=AC.createGain();ng.gain.value=.01;ns.connect(bp);bp.connect(ng);ng.connect(master);ns.start();
  const n=Math.floor(AC.sampleRate*.09);stepBuf=AC.createBuffer(1,n,AC.sampleRate);
  const d=stepBuf.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);
  return AC;
}
function footstep(x,z,vol){
  if(!AC||!stepBuf)return;
  const s=AC.createBufferSource();s.buffer=stepBuf;
  const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=450+vol*900;
  const g=AC.createGain();g.gain.value=vol*.45;
  const p=AC.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=1.5;p.rolloffFactor=1.4;
  p.positionX.value=x;p.positionY.value=.1;p.positionZ.value=z;
  s.connect(f);f.connect(g);g.connect(p);p.connect(master);s.start();
}

/* ------------------------------ renderer ----------------------------- */
const canvas=$('#gl');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
renderer.setPixelRatio(prFor());
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=S.bright;
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x030203);
scene.fog=new THREE.FogExp2(0x060304,.03);
{const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment(),.04).texture;pm.dispose();}
const cam=new THREE.PerspectiveCamera(S.fov,innerWidth/innerHeight,.05,90);
cam.rotation.order='YXZ';scene.add(cam);
const rt=new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,samples:4});
const composer=new EffectComposer(renderer,rt);
composer.addPass(new RenderPass(scene,cam));
const ssao=new SSAOPass(scene,cam,innerWidth,innerHeight);ssao.kernelRadius=.7;ssao.minDistance=.0008;ssao.maxDistance=.02;composer.addPass(ssao);
const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth/2,innerHeight/2),.5,.75,.8);
composer.addPass(bloom);
const fx=new ShaderPass({
  uniforms:{tDiffuse:{value:null},time:{value:0},amt:{value:.05},vig:{value:.55},ca:{value:.0022},focus:{value:0}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform sampler2D tDiffuse;uniform float time,amt,vig,ca,focus;varying vec2 vUv;float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){vec2 d=vUv-.5;float r=dot(d,d);vec3 c;c.r=texture2D(tDiffuse,vUv+d*ca*(1.+r*4.)).r;c.g=texture2D(tDiffuse,vUv).g;c.b=texture2D(tDiffuse,vUv-d*ca*(1.+r*4.)).b;float g=hs(vUv*vec2(1920.,1080.)+fract(time)*100.)-.5;c+=g*amt*(1.-.4*c);float lm=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(lm),c,1.1);c*=mix(vec3(.93,.97,1.07),vec3(1.07,1.,.9),smoothstep(0.,.5,lm));c+=vec3(.003,.005,.009);c*=1.-vig*r*1.9*(1.+focus*2.2);gl_FragColor=vec4(c,1.);}'
});
composer.addPass(fx);composer.addPass(new OutputPass());
function onResize(){renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(prFor());composer.setPixelRatio(prFor());composer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();}
addEventListener('resize',onResize);onResize();

/* ------------------------------ textures ----------------------------- */
function canvasTex(w,hh,draw,rep){const c=document.createElement('canvas');c.width=w;c.height=hh;draw(c.getContext('2d'),w,hh);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rep)t.repeat.set(rep[0],rep[1]);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;}
function speckle(g,w,hh,n,a){for(let i=0;i<n;i++){const v=Math.random()*255|0;g.fillStyle='rgba('+v+','+v+','+v+','+a+')';g.fillRect(Math.random()*w,Math.random()*hh,1+Math.random()*2,1+Math.random()*2);}}
const carpetTex=canvasTex(256,256,(g,w,hh)=>{g.fillStyle='#32090e';g.fillRect(0,0,w,hh);g.strokeStyle='#561820';g.lineWidth=3;for(let i=-1;i<5;i++)for(let j=-1;j<5;j++){const x=i*64+32,y=j*64+32;g.beginPath();g.moveTo(x,y-28);g.lineTo(x+28,y);g.lineTo(x,y+28);g.lineTo(x-28,y);g.closePath();g.stroke();g.fillStyle='#6b4a22';g.fillRect(x-2,y-2,4,4);}speckle(g,w,hh,2500,.07);},[12,15]);
const wallTex=canvasTex(256,256,(g,w,hh)=>{g.fillStyle='#35241f';g.fillRect(0,0,w,hh*.62);for(let x=0;x<w;x+=16){g.fillStyle=x%32?'#3c2a24':'#2f1f1a';g.fillRect(x,0,8,hh*.62);}g.fillStyle='#1e130f';g.fillRect(0,hh*.62,w,hh*.38);g.strokeStyle='#2e1d17';g.lineWidth=3;for(let x=0;x<w;x+=64)g.strokeRect(x+6,hh*.66,52,hh*.28);g.fillStyle='#5a4028';g.fillRect(0,hh*.615,w,5);speckle(g,w,hh,1800,.05);},[8,1]);
const fabricTex=canvasTex(128,128,(g,w,hh)=>{g.fillStyle='#7a1824';g.fillRect(0,0,w,hh);for(let i=0;i<w;i+=2){g.fillStyle='rgba(0,0,0,.18)';g.fillRect(i,0,1,hh);}speckle(g,w,hh,1500,.12);},[1,1]);
const ceilTex=canvasTex(128,128,(g,w,hh)=>{g.fillStyle='#1b1512';g.fillRect(0,0,w,hh);g.strokeStyle='#0c0908';g.lineWidth=2;g.strokeRect(0,0,w,hh);speckle(g,w,hh,900,.06);},[12,15]);

/* ------------------------------ world -------------------------------- */
const world=new THREE.Group();scene.add(world);
const stdMat=(c,r,m,extra)=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:r,metalness:m||0,envMapIntensity:.2},extra||{}));
function box(w,hh,d,mat,x,y,z,shadow){const m=new THREE.Mesh(new THREE.BoxGeometry(w,hh,d),mat);m.position.set(x,y,z);m.castShadow=shadow!==false;m.receiveShadow=true;world.add(m);return m;}
scene.add(new THREE.HemisphereLight(0x5a4036,0x120808,.35));
// floor / ceiling
const floor=new THREE.Mesh(new THREE.PlaneGeometry(24,30),stdMat('#ffffff',.95,0,{map:carpetTex,bumpMap:carpetTex,bumpScale:.6}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;world.add(floor);
const ceil=new THREE.Mesh(new THREE.PlaneGeometry(24,30),stdMat('#ffffff',1,0,{map:ceilTex}));ceil.rotation.x=Math.PI/2;ceil.position.y=6.5;world.add(ceil);
for(let z=-12;z<=12;z+=6)box(24,.35,.5,stdMat('#140e0b',.9),0,6.3,z,false);
// walls
const wallM=stdMat('#ffffff',.9,0,{map:wallTex});
wallTex.repeat.set(7,1);
box(.3,6.5,30,wallM,-12.15,3.25,0);box(.3,6.5,30,wallM,12.15,3.25,0);box(24.6,6.5,.3,wallM,0,3.25,-15.15);
[[-12,-9],[-7,7],[9,12]].forEach(s=>box(s[1]-s[0],6.5,.3,wallM,(s[0]+s[1])/2,3.25,15.15));
box(2,2.4,.3,wallM,-8,5.3,15.15);box(2,2.4,.3,wallM,8,5.3,15.15);
// stage + curtains + screen
box(24,.25,1.8,stdMat('#1a0f0c',.8),0,.125,-14.1);
const curtM=stdMat('#5a0f18',.95);
for(const s of[-1,1])for(let i=0;i<6;i++){const c=new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,6,10),curtM);c.position.set(s*(6.6+i*.55),3.1,-14.5+(i%2)*.15);c.receiveShadow=true;world.add(c);}
const scrC=document.createElement('canvas');scrC.width=512;scrC.height=224;const scrG=scrC.getContext('2d');
const scrTex=new THREE.CanvasTexture(scrC);scrTex.colorSpace=THREE.SRGBColorSpace;
const screen=new THREE.Mesh(new THREE.PlaneGeometry(11.6,5.1),new THREE.MeshBasicMaterial({map:scrTex,toneMapped:false}));screen.position.set(0,3.45,-14.8);world.add(screen);
RectAreaLightUniformsLib.init();
const rect=new THREE.RectAreaLight(0x9fb4ff,2.4,11,4.6);rect.position.set(0,3.45,-14.7);rect.lookAt(0,1,0);scene.add(rect);
let scrNext=0;
function drawScreen(t){
  const g=scrG,w=512,hh=224;
  const gr=g.createLinearGradient(0,0,0,hh);gr.addColorStop(0,'#0c1018');gr.addColorStop(1,'#050608');g.fillStyle=gr;g.fillRect(0,0,w,hh);
  const bx=(Math.sin(t*.4)*.5+.5)*w;const rg=g.createRadialGradient(bx,hh*.55,6,bx,hh*.55,120);rg.addColorStop(0,'rgba(150,170,210,.35)');rg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=rg;g.fillRect(0,0,w,hh);
  g.fillStyle='rgba(0,0,0,.65)';g.fillRect(w*.38+Math.sin(t*.3)*20,hh*.38,28,hh*.5);g.beginPath();g.arc(w*.38+14+Math.sin(t*.3)*20,hh*.33,15,0,7);g.fill();
  speckle(g,w,hh,500,.18);
  g.fillStyle='rgba(255,255,255,'+(.04+Math.random()*.05)+')';g.fillRect(Math.random()*w,0,1,hh);
  const k=t%14;if(k<3){g.globalAlpha=Math.sin(k/3*Math.PI)*.6;g.fillStyle='#d8d0c0';g.font='bold 28px Georgia';g.textAlign='center';g.fillText('THE LAST SCREENING',w/2,hh*.5);g.globalAlpha=1;}
  scrTex.needsUpdate=true;
}
// seats (instanced)
const seatMat=stdMat('#ffffff',.85,0,{map:fabricTex,bumpMap:fabricTex,bumpScale:.8});
const nSeats=WORLD.rowZ.length*2*15;
const iBase=new THREE.InstancedMesh(new THREE.BoxGeometry(.52,.14,.5),seatMat,nSeats);
const iBack=new THREE.InstancedMesh(new THREE.BoxGeometry(.52,.62,.12),seatMat,nSeats);
const iArm=new THREE.InstancedMesh(new THREE.BoxGeometry(.06,.07,.46),stdMat('#1c120e',.6,.2),nSeats);
{const m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(.14,0,0),one=new THREE.Vector3(1,1,1),qq=new THREE.Quaternion().setFromEuler(e);let n=0;
 for(const z of WORLD.rowZ)for(const x0 of[-10.5,1.5])for(let i=0;i<15;i++){const x=x0+.3+i*.6;
  m.compose(new THREE.Vector3(x,.42,z),q,one);iBase.setMatrixAt(n,m);
  m.compose(new THREE.Vector3(x,.82,z+.3),qq,one);iBack.setMatrixAt(n,m);
  m.compose(new THREE.Vector3(x+.28,.62,z-.02),q,one);iArm.setMatrixAt(n,m);n++;}
 for(const im of[iBase,iBack,iArm]){im.castShadow=true;im.receiveShadow=true;world.add(im);}}
// aisle lights
for(const x of[-1.45,1.45])box(.05,.03,12.4,new THREE.MeshBasicMaterial({color:0xffb060}),x,.03,-2,false);
// posters
function poster(title,c1,c2){return canvasTex(128,192,(g,w,hh)=>{const gr=g.createLinearGradient(0,0,0,hh);gr.addColorStop(0,c1);gr.addColorStop(1,c2);g.fillStyle=gr;g.fillRect(0,0,w,hh);g.fillStyle='rgba(0,0,0,.45)';g.beginPath();g.arc(w/2,hh*.42,34,0,7);g.fill();g.fillRect(w/2-9,hh*.42,18,60);g.fillStyle='#e8dcc0';g.font='bold 15px Georgia';g.textAlign='center';title.split(' ').forEach((wd,i)=>g.fillText(wd,w/2,hh*.82+i*16));g.strokeStyle='#000';g.lineWidth=4;g.strokeRect(0,0,w,hh);});}
const posters=[['NIGHT SHIFT','#2a3b4a','#0b1118'],['THE QUIET HOUR','#4a2a2a','#140a0a'],['MIDNIGHT REEL','#2e3f2e','#0a120a'],['A LONG WAY DOWN','#3b2e4a','#0e0a14']];
[-1,1].forEach((s,si)=>[-6,3,10].forEach((z,i)=>{const p=posters[(si*2+i)%4];const m=new THREE.Mesh(new THREE.PlaneGeometry(1.2,1.8),new THREE.MeshStandardMaterial({map:poster(p[0],p[1],p[2]),roughness:.6,envMapIntensity:.2}));m.position.set(s*11.98,2.3,z);m.rotation.y=-s*Math.PI/2;world.add(m);}));
// sconces
const sconces=[];
[-1,1].forEach(s=>[-9,0,9].forEach(z=>{box(.15,.4,.3,new THREE.MeshBasicMaterial({color:0xffc890}),s*11.9,2.7,z,false);const l=new THREE.PointLight(0xffa860,9,15,2);l.position.set(s*11.2,2.7,z);scene.add(l);sconces.push(l);}));
// exit signs
function exitSign(x){const t=canvasTex(128,48,(g,w,hh)=>{g.fillStyle='#052a10';g.fillRect(0,0,w,hh);g.fillStyle='#5dff8a';g.font='bold 34px system-ui';g.textAlign='center';g.fillText('EXIT',w/2,hh*.72);});const m=new THREE.Mesh(new THREE.PlaneGeometry(.9,.34),new THREE.MeshBasicMaterial({map:t,toneMapped:false}));m.position.set(x,4.3,14.95);m.rotation.y=Math.PI;world.add(m);const l=new THREE.PointLight(0x40ff80,2.2,7,2);l.position.set(x,4.1,14.2);scene.add(l);return {m,l};}
const exits={L:exitSign(-8),R:exitSign(8)};
// doors
const doorPivots={};
function makeDoor(k,hx,dir,handleColor,handleLen){const p=new THREE.Group();p.position.set(hx,0,15.1);const d=new THREE.Mesh(new THREE.BoxGeometry(1.9,3.9,.09),stdMat('#2a1a12',.55,.1));d.position.set(dir*.95,1.95,0);d.castShadow=true;d.receiveShadow=true;p.add(d);
 const hd=new THREE.Mesh(new THREE.BoxGeometry(handleLen[0],handleLen[1],.06),stdMat(handleColor,.3,.9));hd.position.set(dir*1.7,1.5,.08);p.add(hd);
 const win=new THREE.Mesh(new THREE.BoxGeometry(.4,.6,.1),stdMat('#0a0e12',.1,.6));win.position.set(dir*.95,2.7,0);p.add(win);scene.add(p);doorPivots[k]={p,a:0,dir};}
makeDoor('L',-9,1,'#9a8a60',[.05,.35]);makeDoor('R',9,-1,'#7a3a2a',[.22,.07]);
// door rooms
for(const k of['L','R']){const o=WORLD.rooms[k];const rm=new THREE.Mesh(new THREE.BoxGeometry(o.x1-o.x0,4,o.z1-15.3),stdMat('#0d0a09',1,0,{side:THREE.BackSide}));rm.position.set((o.x0+o.x1)/2,2,(15.3+o.z1)/2);rm.receiveShadow=true;world.add(rm);
 const l=new THREE.PointLight(0x4a5a70,3,9,2);l.position.set((o.x0+o.x1)/2,3.2,17.5);scene.add(l);}
// projector, beam, dust
const projPos=new THREE.Vector3(0,4.7,14.4),projTgt=new THREE.Vector3(0,3.4,-14.8);
box(1.6,1.2,.8,stdMat('#0c0a09',.9),0,4.7,14.7,false);
const spot=new THREE.SpotLight(0xcfe0ff,2200,60,.2,.6,2);spot.position.copy(projPos);spot.target.position.copy(projTgt);spot.castShadow=true;spot.shadow.mapSize.set(2048,2048);spot.shadow.bias=-.0004;spot.shadow.camera.near=1;spot.shadow.camera.far=45;scene.add(spot,spot.target);
const beamMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{t:{value:0}},
 vertexShader:'varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vN=normalMatrix*normal;vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}',
 fragmentShader:'uniform float t;varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){float fr=pow(abs(dot(normalize(vN),normalize(vV))),1.4);float a=fr*(.02+.05*vUv.y)*(.85+.15*sin(t*22.+vUv.y*30.));gl_FragColor=vec4(.55,.68,1.,a);}'});
const beam=new THREE.Mesh(new THREE.CylinderGeometry(.06,5.4,projPos.distanceTo(projTgt),32,1,true),beamMat);
beam.position.copy(projPos).lerp(projTgt,.5);beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),projPos.clone().sub(projTgt).normalize());scene.add(beam);
const dustN=260,dustPos=new Float32Array(dustN*3),dustVel=[];
for(let i=0;i<dustN;i++){const t=Math.random();const p=projPos.clone().lerp(projTgt,t);const r=t*4.5*Math.sqrt(Math.random()),a=Math.random()*6.28;dustPos[i*3]=p.x+Math.cos(a)*r;dustPos[i*3+1]=p.y+Math.sin(a)*r*.5;dustPos[i*3+2]=p.z;dustVel.push([(Math.random()-.5)*.05,(Math.random()-.5)*.03+.01]);}
const dustGeo=new THREE.BufferGeometry();dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPos,3));
const dustPts=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xaabbdd,size:.03,transparent:true,opacity:.5,depthWrite:false,blending:THREE.AdditiveBlending}));scene.add(dustPts);
// keep additive/transparent effects out of the SSAO depth-normal pass
{const orig=ssao.render.bind(ssao);ssao.render=function(...a){const hid=[];const hide=o=>{if(o&&o.visible){o.visible=false;hid.push(o);}};hide(beam);hide(dustPts);for(const id in R){hide(R[id].tag);hide(R[id].mic3);}orig(...a);hid.forEach(o=>{o.visible=true;});};}
// lobby stage light
const stageLight=new THREE.SpotLight(0xffe6c8,700,30,.5,.7,2);stageLight.position.set(0,6,-6);stageLight.target.position.set(0,1,-11.4);stageLight.castShadow=true;stageLight.shadow.mapSize.set(1024,1024);stageLight.visible=false;scene.add(stageLight,stageLight.target);

/* ------------------------------ avatars ------------------------------ */
const matCache={};
function mat(c,r){const k=c+'|'+r;return matCache[k]||(matCache[k]=new THREE.MeshStandardMaterial({color:c,roughness:r,envMapIntensity:.2}));}
function mesh(g,m){const x=new THREE.Mesh(g,m);x.castShadow=true;x.receiveShadow=true;return x;}
function buildAvatar(L){
  const skin=mat(SKIN[L.skin],.55),outM=mat(OUTC[L.outC],.85),panM=mat(PANTS[L.pants],.9),shoe=mat('#15110f',.6),hairM=mat(HAIRC[L.hairC],.7);
  const root=new THREE.Group(),body=new THREE.Group();root.add(body);
  const legs=[];
  for(const s of[-1,1]){const p=new THREE.Group();p.position.set(s*.09,.9,0);const leg=mesh(new THREE.CapsuleGeometry(.075,.62,4,10),panM);leg.position.y=-.43;p.add(leg);const ft=mesh(new THREE.BoxGeometry(.11,.07,.26),shoe);ft.position.set(0,-.86,-.05);p.add(ft);root.add(p);legs.push(p);}
  const torso=mesh(new THREE.CapsuleGeometry(.15,.4,6,12),outM);torso.scale.set(1.25,1,.78);torso.position.y=1.2;body.add(torso);
  if(L.outfit===3){const sk=mesh(new THREE.CylinderGeometry(.2,.29,.55,16),outM);sk.position.y=.85;body.add(sk);}
  if(L.outfit===1){const hd=mesh(new THREE.TorusGeometry(.11,.05,8,16),outM);hd.position.set(0,1.5,.08);hd.rotation.x=Math.PI/2.3;body.add(hd);}
  if(L.outfit===2||L.outfit===3){const z=mesh(new THREE.BoxGeometry(.03,.55,.02),mat('#bdb6a8',.4));z.position.set(0,1.2,-.125);body.add(z);}
  if(L.outfit===4){const tr=mesh(new THREE.TorusGeometry(.19,.025,6,18),mat('#000000',.9));tr.rotation.x=Math.PI/2;tr.position.y=.95;tr.scale.set(1.25,.78,1);body.add(tr);}
  const arms=[];
  for(const s of[-1,1]){const p=new THREE.Group();p.position.set(s*.23,1.43,0);
   if(L.outfit===0){const sl=mesh(new THREE.CapsuleGeometry(.062,.1,4,8),outM);sl.position.y=-.1;p.add(sl);const fa=mesh(new THREE.CapsuleGeometry(.052,.36,4,8),skin);fa.position.y=-.38;p.add(fa);}
   else{const sl=mesh(new THREE.CapsuleGeometry(.062,.46,4,8),outM);sl.position.y=-.3;p.add(sl);const hn=mesh(new THREE.SphereGeometry(.05,10,8),skin);hn.position.y=-.62;p.add(hn);}
   body.add(p);arms.push(p);}
  const head=new THREE.Group();head.position.y=1.62;body.add(head);
  const neck=mesh(new THREE.CylinderGeometry(.05,.055,.1,10),skin);neck.position.y=1.54;body.add(neck);
  const sk=mesh(new THREE.SphereGeometry(.125,20,16),skin);sk.scale.set(.95,1.12,1);head.add(sk);
  const nose=mesh(new THREE.SphereGeometry(.02,8,6),skin);nose.position.set(0,-.01,-.125);head.add(nose);
  for(const s of[-1,1]){const e=new THREE.Mesh(new THREE.SphereGeometry(.014,8,6),mat('#0a0a0a',.3));e.position.set(s*.045,.02,-.112);head.add(e);}
  const cap=()=>{const c=mesh(new THREE.SphereGeometry(.136,20,14,0,Math.PI*2,0,Math.PI*.56),hairM);c.position.set(0,.02,.008);c.scale.set(.97,1.1,1.02);return c;};
  if(L.hair===1)head.add(cap());
  if(L.hair===2){head.add(cap());const b=mesh(new THREE.BoxGeometry(.27,.4,.1),hairM);b.position.set(0,-.1,.09);head.add(b);}
  if(L.hair===3){head.add(cap());const b=mesh(new THREE.SphereGeometry(.07,12,10),hairM);b.position.set(0,.14,.06);head.add(b);}
  if(L.hair===4){head.add(cap());const b=mesh(new THREE.CapsuleGeometry(.04,.26,4,8),hairM);b.position.set(0,-.05,.15);b.rotation.x=.3;head.add(b);}
  if(L.hair===5){head.add(cap());for(let i=0;i<8;i++){const c=mesh(new THREE.ConeGeometry(.03,.1,6),hairM);const a=i/8*6.28;c.position.set(Math.cos(a)*.07,.14,Math.sin(a)*.07);c.rotation.set(Math.sin(a)*.5,0,-Math.cos(a)*.5);head.add(c);}}
  if(L.acc===1){const gm=mat('#111111',.3);for(const s of[-1,1]){const r=mesh(new THREE.TorusGeometry(.034,.007,6,14),gm);r.position.set(s*.048,.025,-.122);head.add(r);}const br=mesh(new THREE.BoxGeometry(.03,.006,.006),gm);br.position.set(0,.03,-.124);head.add(br);}
  if(L.acc===2){const cm=mat(OUTC[(L.outC+3)%8],.8);const c=mesh(new THREE.SphereGeometry(.142,16,10,0,Math.PI*2,0,Math.PI*.5),cm);c.position.y=.035;head.add(c);const br=mesh(new THREE.BoxGeometry(.2,.012,.12),cm);br.position.set(0,.04,-.15);head.add(br);}
  if(L.acc===3){const gm=mat('#1a1a1a',.4,.2);const a=mesh(new THREE.TorusGeometry(.14,.01,6,18,Math.PI),gm);a.position.y=.0;a.rotation.z=0;head.add(a);for(const s of[-1,1]){const c=mesh(new THREE.CylinderGeometry(.04,.04,.03,12),gm);c.rotation.z=Math.PI/2;c.position.set(s*.14,-.01,0);head.add(c);}}
  if(L.acc===4){const sc=mesh(new THREE.TorusGeometry(.105,.05,8,16),mat(OUTC[(L.outC+2)%8],.95));sc.rotation.x=Math.PI/2;sc.position.y=1.51;body.add(sc);}
  return {root,body,head,legs,arms,torso,pose:{cr:0,hd:0,it:0},ph:0,lastStep:0};
}
function poseAvatar(av,a,t,dt,spd,x,z,self){
  const P=av.pose;
  P.cr=damp(P.cr,(a===3||a===5)?1:0,9,dt);P.hd=damp(P.hd,a===5?1:0,7,dt);P.it=damp(P.it,a===4?1:0,12,dt);
  av.ph+=dt*(4.5+spd*1.7);
  const amp=Math.min(1,spd/3)*.85*(1-P.cr*.35),s=Math.sin(av.ph);
  av.legs[0].rotation.x=s*amp;av.legs[1].rotation.x=-s*amp;
  const sc=1-.38*P.cr;av.legs[0].scale.y=av.legs[1].scale.y=sc;
  av.body.position.y=-.9*(1-sc)-P.hd*.08;
  av.arms[0].rotation.x=lerp(-s*amp*.9,1.0,P.hd);
  av.arms[1].rotation.x=lerp(lerp(s*amp*.9,1.0,P.hd),1.45,P.it);
  av.arms[0].rotation.z=-.05;av.arms[1].rotation.z=.05;
  av.head.rotation.x=-.5*P.hd;av.torso.scale.y=1+Math.sin(t*1.6)*.012;
  const stepSign=s>0?1:0;
  if(spd>.6&&stepSign!==av.lastStep&&AC){av.lastStep=stepSign;footstep(x,z,clamp(spd/6,.08,1)*(P.cr>.5?.35:1)*(self?.5:1));}
}

/* ------------------------------ the Listener model ------------------- */
function buildListener(){
  const m=stdMat('#080707',.92,0,{emissive:0x050505}),g=new THREE.Group();
  const torso=mesh(new THREE.CapsuleGeometry(.1,.9,4,10),m);torso.position.y=1.5;torso.scale.set(1,1,.75);g.add(torso);
  const head=new THREE.Group();head.position.y=2.4;const hs=mesh(new THREE.SphereGeometry(.13,12,10),m);hs.scale.set(.85,1.5,.9);head.add(hs);head.rotation.z=.3;g.add(head);
  const arms=[],legs=[];
  for(const s of[-1,1]){const a=new THREE.Group();a.position.set(s*.16,2.0,0);const l=mesh(new THREE.CapsuleGeometry(.035,1.15,3,6),m);l.position.y=-.65;a.add(l);g.add(a);arms.push(a);
   const lg=new THREE.Group();lg.position.set(s*.08,1.0,0);const l2=mesh(new THREE.CapsuleGeometry(.05,.95,3,6),m);l2.position.y=-.55;lg.add(l2);g.add(lg);legs.push(lg);}
  g.visible=false;scene.add(g);
  return {g,head,arms,legs,x:0,z:0,tx:0,tz:0,yaw:Math.PI,tyaw:Math.PI,hy:Math.PI,thy:Math.PI,ph:0,last:0,s:0};
}
const LST=buildListener();
function updateListener(dt,t){
  const v=LST;v.x=damp(v.x,v.tx,10,dt);v.z=damp(v.z,v.tz,10,dt);
  const moving=Math.hypot(v.tx-v.x,v.tz-v.z)>.04&&v.s!==1&&v.s!==4;
  v.yaw+=angDiff(v.yaw,v.tyaw)*Math.min(1,dt*6);
  v.hy+=clamp(angDiff(v.hy,v.thy),-dt*(v.s===1?.55:3),dt*(v.s===1?.55:3));
  v.g.position.set(v.x,0,v.z);v.g.rotation.y=v.yaw;v.head.rotation.y=angDiff(v.yaw,v.hy);
  if(moving){v.ph+=dt*(v.s===5?9:4.2);const s=Math.sin(v.ph)+.35*Math.sin(v.ph*2.1);v.legs[0].rotation.x=s*.6;v.legs[1].rotation.x=-s*.6;v.arms[0].rotation.x=-s*.25+.1;v.arms[1].rotation.x=s*.35;v.head.rotation.x=Math.sin(v.ph*.5)*.12;
   const sg=Math.sin(v.ph)>0?1:0;if(sg!==v.last){v.last=sg;footstep(v.x,v.z,v.s===5?1:.55);}}
  else{v.legs[0].rotation.x*=.9;v.legs[1].rotation.x*=.9;v.arms[0].rotation.x=.04*Math.sin(t*.7);v.arms[1].rotation.x=-.03*Math.sin(t*.6);}
}

/* ------------------------------ sprites ------------------------------ */
function tagSprite(text){const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');g.fillStyle='rgba(0,0,0,.55)';g.fillRect(8,8,240,48);g.font='bold 28px system-ui';g.textAlign='center';g.fillStyle='#e8e0d0';g.fillText(text,128,42);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false}));sp.scale.set(1,.25,1);return sp;}
function micSprite(){const c=document.createElement('canvas');c.width=64;c.height=64;const g=c.getContext('2d');g.fillStyle='rgba(0,0,0,.55)';g.beginPath();g.arc(32,32,28,0,7);g.fill();g.fillStyle='#4ade80';g.fillRect(26,14,12,24);g.beginPath();g.arc(32,14,6,0,7);g.arc(32,38,6,0,7);g.fill();g.strokeStyle='#4ade80';g.lineWidth=3;g.beginPath();g.arc(32,36,13,0,Math.PI);g.stroke();g.fillRect(31,48,2,6);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false}));sp.scale.set(.28,.28,1);sp.visible=false;return sp;}

/* ------------------------------ state -------------------------------- */
let ws=null,myId=null,hostId=null,phase='menu',roomCode='',cfg={mode:'standard',diff:'normal',hearVoice:false},doors={L:false,R:false},ICE=[{urls:['stun:stun.l.google.com:19302']}];
const R={},order=[];
const P={x:0,z:11.5,yaw:0,pitch:0,hidden:false,dead:false,a:0,crouch:false,spd:0,interactT:0,eye:1.62,bobT:0};
let paused=false,locked=false,chatOpen=false,histOpen=false,specId=null,lastChatT=-1e9,overT=0;
const keys={};
fetch('/api/ice').then(r=>r.json()).then(j=>{if(Array.isArray(j))ICE=j;}).catch(()=>{});

function addPlayer(info){
  if(R[info.id]){Object.assign(R[info.id],info);return R[info.id];}
  const r=Object.assign({},info,{av:buildAvatar(info.look),tag:null,mic3:micSprite(),pos:new THREE.Vector3(),yaw:0,pitch:0,tyaw:0,a:0,spd:0,tx:0,tz:0,self:info.id===myId,muted:false});
  r.tag=tagSprite(info.name);r.av.root.add(r.tag);r.tag.position.y=2.05;r.av.root.add(r.mic3);r.mic3.position.y=2.4;
  scene.add(r.av.root);R[info.id]=r;order.push(info.id);return r;
}
function refreshTag(r){r.av.root.remove(r.tag);r.tag.material.map.dispose();r.tag=tagSprite(r.name+(phase==='lobby'&&r.ready?'  [READY]':''));r.tag.position.y=2.05;r.av.root.add(r.tag);}
function rebuildAvatar(r){const p=r.av.root.position.clone(),ry=r.av.root.rotation.y;scene.remove(r.av.root);r.av.root.traverse(o=>{if(o.geometry)o.geometry.dispose();});r.av=buildAvatar(r.look);r.av.root.position.copy(p);r.av.root.rotation.y=ry;r.av.root.add(r.tag);r.av.root.add(r.mic3);scene.add(r.av.root);}
function removePlayer(id){const r=R[id];if(!r)return;scene.remove(r.av.root);r.av.root.traverse(o=>{if(o.geometry)o.geometry.dispose();});delete R[id];const i=order.indexOf(id);if(i>=0)order.splice(i,1);closePeer(id);}
function clearPlayers(){for(const id of Object.keys(R))removePlayer(id);}

/* ------------------------------ networking --------------------------- */
function send(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o));}
function codeGen(){const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<5;i++)s+=a[rnd(a.length)];return s;}
function connect(code,create,pub){
  ensureAudio();clearPlayers();
  const u=(location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws?room='+code;
  ws=new WebSocket(u);const mine=ws;
  mine.onopen=()=>send({t:'hello',code,create:create?1:0,pub:pub?1:0,name:S.name,look:S.look});
  mine.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(x){return;}onMsg(m);};
  mine.onclose=()=>{if(ws!==mine)return;ws=null;if(phase==='lobby'||phase==='game')toast('Disconnected from the lobby.');if(phase!=='menu')toMenu();};
}
function onMsg(m){
  switch(m.t){
  case 'err':toast(m.m);break;
  case 'welcome':
    myId=m.id;hostId=m.host;roomCode=m.code;cfg=m.cfg;doors=m.doors;phase='lobby';
    for(const p of m.players)addPlayer(p);
    for(const p of m.players)if(p.id!==myId)makePeer(p.id);
    if(Voice.on)sendMic();
    showScreen('lobby');enterLobby();break;
  case 'join':addPlayer(m.p);makePeer(m.p.id);renderRoster();layoutLobby();break;
  case 'leave':removePlayer(m.id);hostId=m.host;renderRoster();layoutLobby();updateLobbyUI();break;
  case 'upd':{const r=R[m.id];if(!r)break;
    if(m.look){r.look=m.look;rebuildAvatar(r);}
    if(m.name!==undefined){r.name=m.name;refreshTag(r);}
    if(m.ready!==undefined){r.ready=m.ready;refreshTag(r);}
    if(m.mic!==undefined)r.mic=m.mic;if(m.tk!==undefined)r.tk=m.tk;
    renderRoster();updateLobbyUI();break;}
  case 'tk':if(R[m.id])R[m.id].tk=m.on;renderRoster();break;
  case 'cfg':cfg=m.cfg;updateLobbyUI();break;
  case 'phase':startGame(m);break;
  case 'st':onState(m);break;
  case 'chat':addChat({n:m.n,m:m.m,ts:m.ts,sc:m.sc});break;
  case 'sys':addChat({n:'',m:m.m,ts:m.ts,sc:'sys'});break;
  case 'sig':onSignal(m.from,m.d);break;
  case 'door':doors[m.k]=m.o;break;
  case 'hid':{const r=R[m.id];if(r)r.hidden=m.h;if(m.id===myId){P.hidden=m.h;}break;}
  case 'dead':{const r=R[m.id];if(r){r.dead=true;}if(m.id===myId){P.dead=true;P.hidden=false;$('#deadov').classList.add('on');specId=null;}renderRoster();break;}
  case 'corr':P.x=m.x;P.z=m.z;break;
  case 'over':endGame(m);break;
  }
}
function onState(m){
  for(const e of m.p){const r=R[e[0]];if(!r)continue;
    if(r.self)continue;
    r.tx=e[1];r.tz=e[2];r.tyaw=e[3];r.pitch=e[4];r.a=e[5];r.hidden=e[5]===5;}
  if(m.L){LST.tx=m.L.x;LST.tz=m.L.z;LST.tyaw=m.L.yaw;LST.thy=m.L.hy;if(!LST.g.visible){LST.x=m.L.x;LST.z=m.L.z;LST.yaw=m.L.yaw;LST.hy=m.L.hy;LST.g.visible=true;}LST.s=m.L.s;}
  else LST.g.visible=false;
}
function startGame(m){
  phase='game';cfg=m.cfg;doors=m.doors;paused=false;P.dead=false;P.hidden=false;P.yaw=0;P.pitch=0;P.crouch=false;P.spd=0;
  for(const s of m.spawns){const r=R[s.id];if(!r)continue;r.dead=false;r.hidden=false;r.ready=false;r.tx=s.x;r.tz=s.z;r.av.root.position.set(s.x,0,s.z);r.yaw=r.tyaw=s.yaw;if(s.id===myId){P.x=s.x;P.z=s.z;}}
  for(const id in R){R[id].av.head.visible=id!==myId;refreshTag(R[id]);}
  stageLight.visible=false;$('#deadov').classList.remove('on');LST.g.visible=false;
  showScreen(null);$('#hud').classList.add('on');renderRoster();
  $('#hud').querySelectorAll('#dot,#hint,#mic,#vig').forEach(e=>e.style.display='');
  addChat({n:'',m:'Nearby players can hear you. T: chat, Tab: players, H: history. Click the screen to look around.',ts:Date.now(),sc:'sys'});
  try{const pr=canvas.requestPointerLock();if(pr&&pr.catch)pr.catch(()=>{});}catch(e){}
}
function endGame(m){
  phase='lobby';for(const p of m.players){const r=R[p.id];if(r){r.ready=false;r.dead=false;r.hidden=false;}}
  P.dead=false;P.hidden=false;$('#deadov').classList.remove('on');LST.g.visible=false;
  document.exitPointerLock&&document.exitPointerLock();
  $('#overM').textContent=m.reason||'';$('#overT').textContent='THE SCREENING IS OVER';
  showScreen('over');overT=6;
}
function toMenu(){
  if(ws){const w=ws;ws=null;w.close();}
  closeAllPeers();clearPlayers();phase='menu';myId=null;LST.g.visible=false;stageLight.visible=false;
  document.exitPointerLock&&document.exitPointerLock();$('#hud').classList.remove('on');showScreen('menu');
}

/* ------------------------------ voice -------------------------------- */
const Voice={on:false,muted:false,stream:null,track:null,gate:null,an:null,buf:null,open:false,talk:false,hold:0,talkHold:0,ptt:false,level:0,peers:new Map(),lastTk:false};
function sendMic(){send({t:'mic',m:Voice.on?(Voice.muted?2:1):0});}
function sendTk(on){if(on===Voice.lastTk)return;Voice.lastTk=on;send({t:'tk',on});}
async function voiceEnable(){
  try{
    ensureAudio();
    const st=await navigator.mediaDevices.getUserMedia({audio:{deviceId:S.mic?{exact:S.mic}:undefined,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    voiceDisable(true);
    Voice.stream=st;const src=AC.createMediaStreamSource(st);
    Voice.an=AC.createAnalyser();Voice.an.fftSize=512;Voice.buf=new Uint8Array(512);
    Voice.gate=AC.createGain();Voice.gate.gain.value=0;
    const dest=AC.createMediaStreamDestination();src.connect(Voice.an);src.connect(Voice.gate);Voice.gate.connect(dest);
    Voice.track=dest.stream.getAudioTracks()[0];Voice.on=true;Voice.muted=false;
    for(const p of Voice.peers.values())if(p.tr)p.tr.sender.replaceTrack(Voice.track).catch(()=>{});
    sendMic();refreshMicUI();fillDevices();
  }catch(e){toast('Microphone unavailable: '+(e&&e.name?e.name:'error'));}
}
function voiceDisable(quiet){
  if(Voice.stream)Voice.stream.getTracks().forEach(t=>t.stop());
  Voice.stream=null;Voice.track=null;Voice.on=false;Voice.open=false;Voice.talk=false;
  for(const p of Voice.peers.values())if(p.tr)p.tr.sender.replaceTrack(null).catch(()=>{});
  if(!quiet){sendMic();sendTk(false);refreshMicUI();}
}
function toggleMute(){if(!Voice.on){voiceEnable();return;}Voice.muted=!Voice.muted;if(Voice.muted)sendTk(false);sendMic();refreshMicUI();}
function voiceUpdate(dt){
  if(!Voice.on)return;
  Voice.an.getByteTimeDomainData(Voice.buf);let s=0;for(let i=0;i<Voice.buf.length;i++){const v=(Voice.buf[i]-128)/128;s+=v*v;}
  Voice.level=Math.sqrt(s/Voice.buf.length);
  let want=false;
  if(!Voice.muted){if(S.micMode==='ptt')want=Voice.ptt;else if(S.micMode==='vad'){if(Voice.level>S.vad)Voice.hold=.45;Voice.hold-=dt;want=Voice.hold>0;}}
  if(want!==Voice.open){Voice.open=want;Voice.gate.gain.setTargetAtTime(want?1:0,AC.currentTime,.02);}
  if(want&&Voice.level>.012)Voice.talkHold=.3;Voice.talkHold-=dt;
  const talk=want&&Voice.talkHold>0;if(talk!==Voice.talk){Voice.talk=talk;sendTk(talk);}
  const me=R[myId];if(me)me.tk=talk;
  refreshMicUI();
}
function refreshMicUI(){
  let txt='MIC OFF (M)',cls='';
  if(Voice.on){if(Voice.muted)txt='MUTED (M)';else if(Voice.talk){txt='TRANSMITTING';cls='tk';}else txt=S.micMode==='ptt'?'PUSH TO TALK ['+keyName(S.ptt)+']':S.micMode==='vad'?'VOICE ACTIVATION':'MIC STANDBY';}
  $('#micTxt').textContent=txt;$('#micDot').className='dot '+cls;
  const bm=$('#bMic');if(bm)bm.textContent=Voice.on?'Disable microphone':'Enable microphone';
  const bu=$('#bMute');if(bu){bu.textContent=Voice.muted?'Unmute':'Mute';bu.disabled=!Voice.on;}
}
const keyName=c=>c.replace('Key','').replace('Digit','');
function makePeer(id){
  if(Voice.peers.has(id)||id===myId)return;
  const pc=new RTCPeerConnection({iceServers:ICE});
  const peer={id,pc,tr:null,pend:[],remote:false};Voice.peers.set(id,peer);
  pc.onicecandidate=e=>{if(e.candidate)send({t:'sig',to:id,d:{c:e.candidate}});};
  pc.ontrack=e=>attachRemote(peer,e.streams[0]||new MediaStream([e.track]));
  if(myId<id){
    peer.tr=pc.addTransceiver('audio',{direction:'sendrecv'});
    if(Voice.track)peer.tr.sender.replaceTrack(Voice.track).catch(()=>{});
    pc.onnegotiationneeded=async()=>{try{await pc.setLocalDescription();send({t:'sig',to:id,d:{sdp:pc.localDescription}});}catch(e){}};
  }
}
async function onSignal(from,d){
  let peer=Voice.peers.get(from);if(!peer){makePeer(from);peer=Voice.peers.get(from);}if(!peer)return;
  const pc=peer.pc;
  try{
    if(d.sdp){
      await pc.setRemoteDescription(d.sdp);peer.remote=true;
      for(const c of peer.pend)await pc.addIceCandidate(c).catch(()=>{});peer.pend=[];
      if(d.sdp.type==='offer'){
        const tr=pc.getTransceivers()[0];if(tr){tr.direction='sendrecv';peer.tr=tr;if(Voice.track)tr.sender.replaceTrack(Voice.track).catch(()=>{});}
        await pc.setLocalDescription();send({t:'sig',to:from,d:{sdp:pc.localDescription}});
      }
    }else if(d.c){if(peer.remote)await pc.addIceCandidate(d.c).catch(()=>{});else peer.pend.push(d.c);}
  }catch(e){}
}
function closePeer(id){const p=Voice.peers.get(id);if(!p)return;try{p.pc.close();}catch(e){}try{if(p.el){p.el.srcObject=null;}if(p.vol)p.vol.disconnect();}catch(e){}Voice.peers.delete(id);}
function closeAllPeers(){for(const id of [...Voice.peers.keys()])closePeer(id);}
const mutedIds={};
function attachRemote(peer,stream){
  ensureAudio();
  const a=new Audio();a.muted=true;a.srcObject=stream;if(a.play)a.play().catch(()=>{});peer.el=a;
  const src=AC.createMediaStreamSource(stream);
  const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=18000;
  const pan=AC.createPanner();pan.panningModel='HRTF';pan.distanceModel='inverse';pan.refDistance=1.4;pan.maxDistance=60;pan.rolloffFactor=1.5;
  const vol=AC.createGain();const an=AC.createAnalyser();an.fftSize=256;
  src.connect(an);src.connect(lp);lp.connect(pan);pan.connect(vol);vol.connect(master);
  Object.assign(peer,{lp,pan,vol,an,loud:0,abuf:new Uint8Array(256)});
}
function voice3D(dt){
  if(!AC)return;
  const L=AC.listener,fy=P.yaw,fp=P.pitch;
  const lx=cam.position.x,ly=cam.position.y,lz=cam.position.z;
  const fwx=-Math.sin(fy)*Math.cos(fp),fwy=Math.sin(fp),fwz=-Math.cos(fy)*Math.cos(fp);
  if(L.positionX){L.positionX.value=lx;L.positionY.value=ly;L.positionZ.value=lz;L.forwardX.value=fwx;L.forwardY.value=fwy;L.forwardZ.value=fwz;L.upX.value=0;L.upY.value=1;L.upZ.value=0;}
  else{L.setPosition(lx,ly,lz);L.setOrientation(fwx,fwy,fwz,0,1,0);}
  for(const peer of Voice.peers.values()){
    const r=R[peer.id];if(!peer.pan||!r)continue;
    let x=r.av.root.position.x,z=r.av.root.position.z;
    if(phase!=='game'){x=lx;z=lz-1;}
    peer.pan.positionX.value=x;peer.pan.positionY.value=1.5;peer.pan.positionZ.value=z;
    const d=Math.hypot(x-lx,z-lz);
    peer.an.getByteTimeDomainData(peer.abuf);let s=0;for(let i=0;i<256;i++){const v=(peer.abuf[i]-128)/128;s+=v*v;}
    peer.loud=lerp(peer.loud,clamp((Math.sqrt(s/256)-.08)*5,0,1),.2);
    let cut=20000,g=mutedIds[peer.id]?0:S.voice;
    if(phase==='game'){
      cut=16000/(1+d*.55);
      if(WORLD.occlusion(x,z,lx,lz,doors)){cut=Math.min(cut,650);g*=.7;}
      cut*=1+peer.loud*2.5;cut=clamp(cut,350,20000);
      if(d>34)g=0;
    }
    peer.pan.refDistance=1.4+peer.loud*4;
    peer.lp.frequency.setTargetAtTime(cut,AC.currentTime,.05);
    peer.vol.gain.setTargetAtTime(g,AC.currentTime,.05);
  }
}
async function fillDevices(){
  try{
    const ds=await navigator.mediaDevices.enumerateDevices();
    document.querySelectorAll('select[data-dev]').forEach(sel=>{
      const kind=sel.dataset.dev;sel.innerHTML='';sel.append(h('option',{value:''},'Default'));
      ds.filter(d=>d.kind===kind).forEach((d,i)=>sel.append(h('option',{value:d.deviceId},d.label||(kind+' '+(i+1)))));
      sel.value=S[kind==='audioinput'?'mic':'spk'];
    });
  }catch(e){}
}

/* ------------------------------ chat --------------------------------- */
const chatLog=[];
const fmtT=ts=>{const d=new Date(ts);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');};
function addChat(o){chatLog.push(o);if(chatLog.length>150)chatLog.shift();lastChatT=performance.now();renderChat();}
function renderChat(){
  const box=$('#chatlist');box.innerHTML='';
  const items=(histOpen?chatLog:chatLog.slice(-12));
  for(const o of items){
    const line=h('div',{class:'cl '+o.sc});
    line.append(h('span',{class:'ts'},fmtT(o.ts)));
    if(o.sc==='sys')line.append(h('span',{class:'tx'},o.m));
    else{const tag=o.sc==='dead'?'[dead] ':o.sc==='all'?'':'';line.append(h('span',{class:'nm'},tag+o.n+':'),h('span',{class:'tx'},o.m));}
    box.append(line);
  }
  box.className=histOpen?'hist':'';box.scrollTop=box.scrollHeight;
}
function openChat(){
  if(chatOpen||phase==='menu')return;
  chatOpen=true;for(const k in keys)keys[k]=false;Voice.ptt=false;
  $('#chat').classList.add('open','show');
  $('#chatin').placeholder=phase==='game'?'Say something nearby...':'Message the lobby...';
  setTimeout(()=>$('#chatin').focus(),0);
}
let chatClosedAt=-1e9;
function closeChat(){chatOpen=false;chatClosedAt=performance.now();$('#chat').classList.remove('open');$('#chatin').blur();$('#chatin').value='';}
function sendChat(){const v=$('#chatin').value.trim();if(v)send({t:'chat',m:v});closeChat();}
$('#chatin').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();sendChat();}else if(e.key==='Escape'){e.preventDefault();closeChat();}});
$('#chatin').addEventListener('keyup',e=>e.stopPropagation());

/* ------------------------------ UI ----------------------------------- */
function showScreen(id){document.querySelectorAll('.scr').forEach(s=>s.classList.toggle('on',s.id===id));}
function lookEditor(){
  const box=$('#look');box.innerHTML='';
  const apply=()=>{save();const r=R[myId];if(r){r.look=Object.assign({},S.look);rebuildAvatar(r);}send({t:'look',look:S.look});lookEditor();};
  const sel=(label,key,names)=>{const s=h('select',{onchange:e=>{S.look[key]=+e.target.value;apply();}},names.map((n,i)=>h('option',{value:i},n)));s.value=S.look[key];box.append(h('div',{class:'row'},h('label',{style:'width:90px'},label),s));};
  const sw=(label,key,cols)=>{const d=h('div',{class:'row'},h('label',{style:'width:90px'},label));cols.forEach((c,i)=>d.append(h('span',{class:'sw'+(S.look[key]===i?' sel':''),style:'background:'+c,onclick:()=>{S.look[key]=i;apply();}})));box.append(d);};
  sw('Skin','skin',SKIN);sel('Hair','hair',HAIRN);sw('Hair color','hairC',HAIRC);sel('Outfit','outfit',OUTN);sw('Outfit color','outC',OUTC);sel('Pants','pants',PANN);sel('Accessory','acc',ACCN);
  box.append(h('div',{class:'row'},h('button',{onclick:()=>{S.look={skin:rnd(6),hair:rnd(6),hairC:rnd(8),outfit:rnd(5),outC:rnd(8),pants:rnd(4),acc:rnd(5)};apply();}},'Randomize')));
}
function renderRoster(){
  const fill=(box,withMute)=>{
    box.innerHTML='';
    for(const id of order){const r=R[id];if(!r)continue;
      const row=h('div',{class:'pl'});
      row.append(h('span',{class:'dot'+(r.tk?' tk':'')}));
      row.append(h('span',{class:'nm'},r.name+(id===myId?' (you)':'')));
      if(id===hostId)row.append(h('span',{class:'tag'},'HOST'));
      if(phase==='lobby')row.append(h('span',{class:'tag '+(r.ready||id===hostId?'ok':'')},id===hostId?'host':r.ready?'READY':'not ready'));
      else row.append(h('span',{class:'tag '+(r.dead?'rd':'ok')},r.dead?'CAUGHT':'ALIVE'));
      row.append(h('span',{class:'tag'},r.mic===1?'MIC ON':r.mic===2?'MUTED':'NO MIC'));
      if(id!==myId)row.append(h('button',{style:'padding:2px 8px;font-size:12px;pointer-events:auto',onclick:()=>{mutedIds[id]=!mutedIds[id];renderRoster();}},mutedIds[id]?'Unmute':'Mute'));
      box.append(row);
    }
  };
  fill($('#roster'));fill($('#plist'));fill($('#proster'));
}
function updateLobbyUI(){
  const host=myId===hostId;
  $('#lbCode').textContent=roomCode;
  $('#cfgMode').value=cfg.mode;$('#cfgDiff').value=cfg.diff;$('#cfgVoice').checked=!!cfg.hearVoice;
  for(const id of['#cfgMode','#cfgDiff','#cfgVoice'])$(id).disabled=!host;
  $('#cfgNote').textContent=host?'You are the host.':'Only the host can change these.';
  $('#bReady').style.display=host?'none':'';$('#bStart').style.display=host?'':'none';
  const me=R[myId];$('#bReady').textContent=me&&me.ready?'Not ready':'Ready';$('#bReady').className=me&&me.ready?'on':'';
  const others=order.filter(i=>i!==myId).map(i=>R[i]);
  $('#bStart').disabled=!others.every(r=>r&&r.ready);
  $('#pttName').textContent=keyName(S.ptt);
  renderRoster();
}
function enterLobby(){lookEditor();$('#lbName').value=S.name;updateLobbyUI();refreshMicUI();stageLight.visible=true;layoutLobby();for(const id in R)R[id].av.head.visible=true;$('#hud').classList.add('on');$('#hud').querySelectorAll('#dot,#hint,#mic,#vig').forEach(e=>e.style.display=e.id==='mic'?'':'none');}
function layoutLobby(){
  const n=order.length;
  order.forEach((id,i)=>{const r=R[id];r.av.root.position.set((i-(n-1)/2)*1.6,.25,-11.6);r.av.root.rotation.y=Math.PI;r.av.pose.cr=0;});
}
function menuFx(){
  const lines=['Please remain seated.','The exits are on your left.','It hears what you leave behind.','Do not leave your seat.','Thank you for attending.','Please remain seated until the film has completely finished.'];
  const el=$('#annc');let i=0;
  const show=()=>{el.style.opacity=0;setTimeout(()=>{el.textContent='"'+lines[i++%lines.length]+'"';el.style.opacity=1;},900);};
  show();setInterval(show,5200);
  const tick=f=>{if(!AC||!master)return;const o=AC.createOscillator(),g=AC.createGain();o.type='square';o.frequency.value=f;g.gain.value=.018;g.gain.exponentialRampToValueAtTime(.0001,AC.currentTime+.09);o.connect(g);g.connect(master);o.start();o.stop(AC.currentTime+.1);};
  document.querySelectorAll('.mnu button').forEach(b=>{b.addEventListener('mouseenter',()=>tick(180));b.addEventListener('click',()=>tick(90));});
  addEventListener('pointerdown',()=>{try{ensureAudio();}catch(e){}},{once:true});
}
// settings panel
const SPEC=[['Master volume','master','range',0,1,.01],['Voice volume','voice','range',0,2,.01],['Microphone mode','micMode','select',[['ptt','Push to talk'],['vad','Voice activation'],['off','Off']]],['Voice activation sensitivity','vad','range',.005,.2,.005],['Push-to-talk key','ptt','key'],['Microphone','mic','dev','audioinput'],['Speakers','spk','dev','audiooutput'],['Mouse sensitivity','sens','range',.2,3,.05],['Field of view','fov','range',60,110,1],['Brightness','bright','range',.6,1.8,.05],['Graphics quality','gfx','select',[['low','Low'],['high','High (SSAO)'],['ultra','Ultra (SSAO, 4K shadows, 2x res)']]],['Camera head bob','bob','check'],['Show name tags','tags','check'],['Chat text size','chatSize','range',11,22,1],['Chat opacity','chatOp','range',.3,1,.05]];
let lastGfx='';
function applyGfx(){const g=S.gfx;if(lastGfx===g)return;lastGfx=g;ssao.enabled=g!=='low';ssao.kernelRadius=g==='ultra'?1.1:.7;const sz=g==='ultra'?4096:g==='low'?1024:2048;if(spot.shadow.mapSize.x!==sz){spot.shadow.mapSize.set(sz,sz);if(spot.shadow.map){spot.shadow.map.dispose();spot.shadow.map=null;}}bloom.strength=g==='low'?.35:.5;onResize();}
function applySettings(){
  applyGfx();
  if(master)master.gain.value=S.master;cam.fov=S.fov;cam.updateProjectionMatrix();renderer.toneMappingExposure=S.bright;
  $('#chat').style.fontSize=S.chatSize+'px';$('#chat').style.opacity='';$('#chatlist').style.opacity=S.chatOp;
  if(Voice.on&&S.micMode==='off'){Voice.open=false;}
  refreshMicUI();$('#pttName').textContent=keyName(S.ptt);save();
}
function buildSettings(){
  const b=$('#setBody');b.innerHTML='';
  for(const s of SPEC){
    const [label,key,type]=s;let ctl;
    if(type==='range'){ctl=h('input',{type:'range',min:s[3],max:s[4],step:s[5],value:S[key],oninput:e=>{S[key]=+e.target.value;applySettings();}});}
    else if(type==='select'){ctl=h('select',{onchange:e=>{S[key]=e.target.value;applySettings();}},s[3].map(o=>h('option',{value:o[0]},o[1])));ctl.value=S[key];}
    else if(type==='check'){ctl=h('input',{type:'checkbox',checked:S[key],onchange:e=>{S[key]=e.target.checked;applySettings();}});}
    else if(type==='key'){ctl=h('button',{onclick:e=>{e.target.textContent='press a key...';const f=ev=>{ev.preventDefault();ev.stopPropagation();if(ev.code!=='Escape'&&ev.code!=='KeyT'&&ev.code!=='KeyE')S[key]=ev.code;removeEventListener('keydown',f,true);buildSettings();applySettings();};addEventListener('keydown',f,true);}},keyName(S[key]));}
    else if(type==='dev'){ctl=h('select',{'data-dev':s[3],onchange:async e=>{S[key]=e.target.value;save();if(key==='mic'&&Voice.on)voiceEnable();if(key==='spk'&&AC&&AC.setSinkId)AC.setSinkId(S.spk||'').catch(()=>toast('Output device not supported'));}});}
    b.append(h('div',{class:'row'},h('label',null,label),ctl));
  }
  fillDevices();
}
let settingsBack='menu';
function openSettings(back){settingsBack=back;buildSettings();showScreen('settings');}
async function refreshPublic(){
  const box=$('#pubList');box.textContent='Loading...';
  try{const l=await (await fetch('/api/lobbies')).json();box.innerHTML='';
    if(!l.length)box.textContent='No public lobbies right now.';
    for(const r of l)box.append(h('div',{class:'pl'},h('span',{class:'nm'},r.host+"'s lobby"),h('span',{class:'tag'},r.count+'/'+r.max),h('span',{class:'tag'},r.diff),h('button',{onclick:()=>joinCode(r.code)},'Join')));
  }catch(e){box.textContent='Could not load lobbies.';}
}
function createLobby(pub){S.name=($('#mpName').value||S.name).trim().slice(0,16)||S.name;save();phase='connecting';connect(codeGen(),true,pub);}
function joinCode(c){S.name=($('#mpName').value||S.name).trim().slice(0,16)||S.name;save();c=c.toUpperCase().replace(/[^A-Z0-9]/g,'');if(c.length<4){toast('Enter a lobby code.');return;}phase='connecting';connect(c,false,false);}
$('#bPlay').onclick=()=>{ensureAudio();phase='connecting';connect(codeGen(),true,false);};
$('#bMulti').onclick=()=>{ensureAudio();$('#mpName').value=S.name;showScreen('mp');refreshPublic();};
$('#bSet').onclick=()=>{ensureAudio();openSettings('menu');};
$('#bCred').onclick=()=>showScreen('credits');
$('#bQuit').onclick=()=>{window.close();toast('You may close this tab now.');};
$('#bCredClose').onclick=()=>showScreen('menu');
$('#bMpBack').onclick=()=>showScreen('menu');
$('#bRef').onclick=refreshPublic;
$('#bCreate').onclick=()=>createLobby($('#mpPub').checked);
$('#bJoin').onclick=()=>joinCode($('#mpCode').value);
$('#bSetClose').onclick=()=>{showScreen(settingsBack==='pause'?'pause':settingsBack==='lobby'?'lobby':'menu');};
$('#bLeave').onclick=toMenu;$('#bPLeave').onclick=toMenu;
$('#bCopy').onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(roomCode);toast('Code copied: '+roomCode);};
$('#bReady').onclick=()=>{const r=R[myId];send({t:'ready',r:!(r&&r.ready)});};
$('#bStart').onclick=()=>send({t:'start'});
$('#bMic').onclick=()=>{if(Voice.on)voiceDisable();else voiceEnable();};
$('#bMute').onclick=toggleMute;
$('#cfgMode').onchange=e=>send({t:'cfg',mode:e.target.value});
$('#cfgDiff').onchange=e=>send({t:'cfg',diff:e.target.value});
$('#cfgVoice').onchange=e=>send({t:'cfg',hearVoice:e.target.checked});
$('#lbName').onchange=e=>{S.name=e.target.value.trim().slice(0,16)||S.name;save();send({t:'name',name:S.name});};
$('#bResume').onclick=()=>{paused=false;showScreen(null);canvas.requestPointerLock();};
$('#bPSet').onclick=()=>openSettings('pause');
$('#deadov').addEventListener('click',()=>{specId=null;specNext=true;});
let specNext=false;

/* ------------------------------ input -------------------------------- */
const typing=e=>{const t=e.target;return t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT');};
addEventListener('keydown',e=>{
  if(typing(e))return;
  if(phase==='game'||phase==='lobby'){
    if(e.code==='KeyT'&&!chatOpen){e.preventDefault();openChat();return;}
    if(e.code==='Tab'&&phase==='game'){e.preventDefault();$('#plist').classList.add('on');return;}
    if(e.code==='KeyH'&&!e.repeat){histOpen=!histOpen;renderChat();return;}
    if(e.code==='KeyM'&&!e.repeat){toggleMute();return;}
    if(e.code===S.ptt)Voice.ptt=true;
  }
  if(phase!=='game'||chatOpen||paused)return;
  keys[e.code]=true;
  if(e.code==='KeyE'&&!e.repeat)interact();
});
addEventListener('keyup',e=>{
  if(e.code==='Tab')$('#plist').classList.remove('on');
  if(e.code===S.ptt)Voice.ptt=false;
  keys[e.code]=false;
});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;Voice.ptt=false;});
document.addEventListener('pointerlockchange',()=>{
  locked=document.pointerLockElement===canvas;
  if(!locked&&phase==='game'){
    if(chatOpen||performance.now()-chatClosedAt<300)return;
    paused=true;for(const k in keys)keys[k]=false;showScreen('pause');
  }
});
document.addEventListener('mousemove',e=>{
  if(!locked||chatOpen||P.hidden&&false)return;
  P.yaw-=e.movementX*.0022*S.sens;P.pitch=clamp(P.pitch-e.movementY*.0022*S.sens,-1.45,1.45);
});
canvas.addEventListener('click',()=>{if(phase==='game'&&!locked&&!paused&&!chatOpen)canvas.requestPointerLock();});
function nearestDoor(){let best=null,bd=2.6;for(const k of['L','R']){const d=Math.hypot(P.x-WORLD.doorPos[k].x,P.z-WORLD.doorPos[k].z);if(d<bd){bd=d;best=k;}}return best;}
function interact(){
  if(P.dead)return;
  if(P.hidden){send({t:'use',id:'hide'});return;}
  const d=nearestDoor();if(d){send({t:'use',id:'door',k:d});P.interactT=.5;return;}
  if(WORLD.nearSeat(P.x,P.z,1.3)){send({t:'use',id:'hide'});P.interactT=.4;return;}
  P.interactT=.5;
}

/* ------------------------------ frame -------------------------------- */
const clock=new THREE.Clock();let netT=0,hudT=0,t=0;
function localStep(dt){
  const inp=locked&&!chatOpen&&!paused&&!P.dead&&!P.hidden;
  const f=inp?((keys.KeyW?1:0)-(keys.KeyS?1:0)):0,s=inp?((keys.KeyD?1:0)-(keys.KeyA?1:0)):0;
  P.crouch=inp&&!!keys.KeyC;
  const sprint=inp&&keys.ShiftLeft&&f>0&&!P.crouch;
  const sp=P.crouch?1.5:sprint?5.6:3.2;
  let vx=0,vz=0;
  if(f||s){const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw),rx=Math.cos(P.yaw),rz=-Math.sin(P.yaw);vx=fx*f+rx*s;vz=fz*f+rz*s;const l=Math.hypot(vx,vz);vx/=l;vz/=l;}
  const nx=P.x+vx*sp*dt,nz=P.z+vz*sp*dt;
  if(WORLD.inside(nx,P.z,doors,.3))P.x=nx;
  if(WORLD.inside(P.x,nz,doors,.3))P.z=nz;
  const moved=Math.hypot(vx,vz)>0;
  P.spd=damp(P.spd,moved?sp:0,12,dt);
  P.interactT=Math.max(0,P.interactT-dt);
  P.a=P.hidden?5:P.interactT>0&&!moved?4:P.crouch?3:moved?(sprint?2:1):0;
  P.eye=damp(P.eye,P.hidden?.85:P.crouch?1.15:1.62,10,dt);
  if(S.bob&&moved)P.bobT+=dt*(sprint?11:7.5);
}
function updateCamera(dt){
  let x=P.x,z=P.z,yaw=P.yaw,pitch=P.pitch,eye=P.eye;
  if(P.dead){
    const alive=order.filter(i=>i!==myId&&R[i]&&!R[i].dead);
    if(specNext||!specId||!R[specId]||R[specId].dead){specId=alive.length?alive[(Math.max(0,alive.indexOf(specId))+(specNext?1:0))%alive.length]:null;specNext=false;}
    const r=R[specId];if(r){x=r.av.root.position.x;z=r.av.root.position.z;yaw=r.yaw;pitch=r.pitch;eye=r.a===3?1.15:1.62;}
  }
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  const bob=S.bob?Math.sin(P.bobT)*.035*(P.spd/3):0;
  cam.position.set(x+fx*.13,eye+bob,z+fz*.13);cam.rotation.y=yaw;cam.rotation.x=pitch;cam.rotation.z=S.bob?Math.cos(P.bobT*.5)*.004*(P.spd/3):0;
}
function frame(){
  requestAnimationFrame(frame);
  const dt=Math.min(.05,clock.getDelta());t+=dt;
  fx.uniforms.time.value=t;beamMat.uniforms.t.value=t;
  if(t>scrNext){scrNext=t+.09;drawScreen(t);rect.intensity=2+Math.random()*.9;}
  // lights
  sconces.forEach((l,i)=>{l.intensity=9*(.9+.1*Math.sin(t*3+i)+(Math.random()<.01?-.4:0));});
  const fl=Math.sin(t*37)*Math.sin(t*11.3)>.55||Math.random()<.012;exits.L.l.intensity=fl?.2:2.2;exits.L.m.material.color.setScalar(fl?.25:1);
  // dust
  for(let i=0;i<dustN;i++){dustPos[i*3]+=dustVel[i][0]*dt;dustPos[i*3+1]+=dustVel[i][1]*dt;if(dustPos[i*3+1]>6)dustPos[i*3+1]=1;}dustGeo.attributes.position.needsUpdate=true;
  // doors
  for(const k of['L','R']){const d=doorPivots[k];d.a=damp(d.a,doors[k]?1.45:0,5,dt);d.p.rotation.y=-d.dir*d.a;}
  if(phase==='game'){
    localStep(dt);
    netT+=dt;if(netT>=.066){netT=0;if(!P.dead)send({t:'p',x:+P.x.toFixed(2),z:+P.z.toFixed(2),yaw:+P.yaw.toFixed(2),pitch:+P.pitch.toFixed(2),a:P.a===5?0:P.a});}
    const me=R[myId];
    if(me){me.av.root.position.set(P.x,0,P.z);me.av.root.rotation.y=P.yaw;me.av.head.visible=false;me.tag.visible=false;me.mic3.visible=false;me.yaw=P.yaw;me.pitch=P.pitch;me.a=P.a;poseAvatar(me.av,P.dead?0:P.a,t,dt,P.spd,P.x,P.z,true);me.av.root.visible=!P.dead;}
    for(const id in R){const r=R[id];if(r.self)continue;
      const p=r.av.root.position,px=p.x,pz=p.z;
      p.x=damp(p.x,r.tx,12,dt);p.z=damp(p.z,r.tz,12,dt);p.y=0;
      r.yaw+=angDiff(r.yaw,r.tyaw)*Math.min(1,dt*12);r.av.root.rotation.y=r.yaw;
      r.spd=damp(r.spd,Math.hypot(p.x-px,p.z-pz)/Math.max(dt,.001),6,dt);
      poseAvatar(r.av,r.dead?0:r.a,t,dt,r.spd,p.x,p.z,false);
      r.av.root.visible=!r.dead;
      const d=Math.hypot(p.x-cam.position.x,p.z-cam.position.z);
      r.tag.visible=S.tags&&d<14&&!r.hidden;r.tag.material.opacity=clamp(1.2-d/14,.2,1);
      r.mic3.visible=!!r.tk&&d<40&&!r.dead;
    }
    updateListener(dt,t);updateCamera(dt);
    // hint + hide vignette
    hudT+=dt;
    const near=!P.dead&&(P.hidden||nearestDoor()||WORLD.nearSeat(P.x,P.z,1.3));
    $('#hint').style.opacity=near?.8:0;$('#hint').textContent=P.hidden?'E  leave':nearestDoor()?'E  door':'E  hide';
    let focus=0,vig=P.hidden?.55:0;
    if(P.hidden&&LST.g.visible){const d=Math.hypot(LST.x-P.x,LST.z-P.z);focus=clamp(1-d/9,0,1);vig=.55+focus*.4;}
    fx.uniforms.focus.value=damp(fx.uniforms.focus.value,focus,3,dt);$('#vig').style.opacity=vig;
    if(P.hidden&&LST.g.visible&&LST.s===3)beamMat.uniforms.t.value+=0;
  }else if(phase==='lobby'){
    for(const id in R){const r=R[id];poseAvatar(r.av,0,t,dt,0,0,0,false);r.mic3.visible=!!r.tk;r.tag.visible=true;r.tag.material.opacity=1;r.av.root.visible=true;}
    fx.uniforms.focus.value=0;$('#vig').style.opacity=0;
    cam.position.set(Math.sin(t*.25)*.6,1.55,-5.6);cam.lookAt(0,1.3,-11.6);
    if(overT>0){overT-=dt;if(overT<=0){showScreen('lobby');enterLobby();}}
  }else{
    const k=t*.05;cam.position.set(Math.sin(k)*4,1.7,13-(Math.sin(k*.7)*.5+.5)*7);cam.lookAt(0,2.4,-12);
    fx.uniforms.focus.value=0;$('#vig').style.opacity=0;
  }
  // chat visibility
  const showChat=chatOpen||histOpen||performance.now()-lastChatT<9000;
  $('#chat').classList.toggle('show',showChat);
  voiceUpdate(dt);voice3D(dt);
  composer.render();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){for(const k in keys)keys[k]=false;Voice.ptt=false;}});
applySettings();refreshMicUI();renderChat();
menuFx();
frame();
window.__gtoReady=1;
</script>
</body></html>`;
