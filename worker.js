// PLEASE REMAIN SEATED - GoldeTheOlde. One-file Cloudflare Worker: server, shared world data and browser client.
// ---------------------------------------------------------------------
// Shared world: level layout, collision, line of sight, puzzle data and
// seeded variation. Self-contained on purpose: it is serialised with
// toString() and run in the browser too, so client prediction and server
// validation use exactly the same data.
// ---------------------------------------------------------------------
function gtoWorld() {
  // x is left/right, z grows toward the back of the building, y is up.
  const rooms = {
    AUD: { x0: -12, x1: 12, z0: -15, z1: 15, h: 6.5, fl: 'carpet', sn: 0.8, nm: 'Auditorium' },
    LOB: { x0: -3, x1: 3, z0: 15.4, z1: 21, h: 4.2, fl: 'tile', sn: 1.2, nm: 'Entrance lobby' },
    R: { x0: 6, x1: 10, z0: 15.4, z1: 21.4, h: 3.6, fl: 'concrete', sn: 1, nm: 'Right room' },
    MC: { x0: -22, x1: -3.4, z0: 15.4, z1: 19.4, h: 3.8, fl: 'wood', sn: 1.15, nm: 'Left corridor' },
    STO: { x0: -21.2, x1: -16.8, z0: 19.8, z1: 26.8, h: 3.4, fl: 'concrete', sn: 1, nm: 'Storage room' },
    MT: { x0: -14.4, x1: -11.6, z0: 19.8, z1: 36, h: 3.4, fl: 'metal', sn: 1.5, nm: 'Maintenance corridor' },
    PRJ: { x0: -11.2, x1: -5.2, z0: 22.4, z1: 28.4, h: 3.4, fl: 'wood', sn: 1.15, nm: 'Projector room' },
    HPR: { x0: -4.8, x1: -0.8, z0: 22.4, z1: 28.4, h: 3.4, fl: 'wood', sn: 1.15, nm: 'Hidden projector room', noL: 1 },
    CRM: { x0: -15, x1: -9, z0: 36.4, z1: 42, h: 3.4, fl: 'tile', sn: 1.2, nm: 'Control room' },
    SVC: { x0: -8.6, x1: 8, z0: 38.2, z1: 40.6, h: 3, fl: 'metal', sn: 1.5, nm: 'Service corridor' },
    WRG: { x0: -1.5, x1: 1.5, z0: 34, z1: 37.8, h: 3.2, fl: 'carpet', sn: 0.8, nm: 'Wrong room', noL: 1 },
    FIN: { x0: 8.4, x1: 16, z0: 34.4, z1: 44.4, h: 4, fl: 'carpet', sn: 0.8, nm: 'Escape room', noL: 1 },
  };
  // st: style, sn: noise radius when opened/closed [open, close]
  const doors = {
    ENT: { a: 'AUD', b: 'LOB', x: 0, z: 15.2, ax: 'z', w: 2.8, st: 'double', nz: [12, 9] },
    L: { a: 'AUD', b: 'MC', x: -8, z: 15.2, ax: 'z', w: 1.9, st: 'wood', nz: [13, 8] },
    R: { a: 'AUD', b: 'R', x: 8, z: 15.2, ax: 'z', w: 1.9, st: 'wood2', nz: [22, 12] },
    LB: { a: 'MC', b: 'LOB', x: -3.2, z: 17.4, ax: 'x', w: 1.6, st: 'wood', nz: [11, 8] },
    D0: { a: 'MC', b: 'STO', x: -19, z: 19.6, ax: 'z', w: 1.6, st: 'metal', nz: [16, 13] },
    D1: { a: 'MC', b: 'MT', x: -13, z: 19.6, ax: 'z', w: 1.6, st: 'metal', nz: [16, 13] },
    D2: { a: 'MC', b: null, x: -8, z: 19.6, ax: 'z', w: 1.6, st: 'fire', nz: [24, 20] },
    PRD: { a: 'MT', b: 'PRJ', x: -11.4, z: 25.4, ax: 'x', w: 1.4, st: 'wood', nz: [11, 8] },
    XP: { a: 'PRJ', b: 'HPR', x: -5, z: 25.4, ax: 'x', w: 1.4, st: 'shelf', nz: [14, 10] },
    CRD: { a: 'MT', b: 'CRM', x: -13, z: 36.2, ax: 'z', w: 1.4, st: 'metal', nz: [16, 13] },
    SV: { a: 'CRM', b: 'SVC', x: -8.8, z: 39.4, ax: 'x', w: 1.4, st: 'metal', nz: [18, 14] },
    WD: { a: 'SVC', b: 'WRG', x: 0, z: 38, ax: 'z', w: 1.6, st: 'exit', nz: [14, 10] },
    FD: { a: 'SVC', b: 'FIN', x: 8.2, z: 39.4, ax: 'x', w: 2.4, st: 'final', nz: [30, 20] },
  };
  for (const id in doors) {
    const d = doors[id];
    d.id = id;
    const hw = d.w / 2;
    if (d.ax === 'z') { d.px0 = d.x - hw; d.px1 = d.x + hw; d.pz0 = d.z - 0.8; d.pz1 = d.z + 0.8; }
    else { d.px0 = d.x - 0.8; d.px1 = d.x + 0.8; d.pz0 = d.z - hw; d.pz1 = d.z + hw; }
  }
  // Collision boxes. The first 18 are the auditorium seat rows.
  const rowZ = [];
  const obst = [];
  for (let i = 0; i < 9; i++) {
    const z = -8 + i * 1.5;
    rowZ.push(z);
    obst.push({ x0: -10.5, x1: -1.5, z0: z - 0.4, z1: z + 0.4 });
    obst.push({ x0: 1.5, x1: 10.5, z0: z - 0.4, z1: z + 0.4 });
  }
  const nSeatBoxes = obst.length;
  const props = [
    { id: 'counter', x0: -2.7, x1: -0.9, z0: 19.2, z1: 20.2 },
    { id: 'popcorn', x0: 1.4, x1: 2.6, z0: 19.6, z1: 20.6 },
    { id: 'cupboard', x0: -21.1, x1: -20.1, z0: 21.4, z1: 22.6 },
    { id: 'crates', x0: -18.6, x1: -17, z0: 24.8, z1: 26.2 },
    { id: 'shelves', x0: -17.3, x1: -16.8, z0: 21, z1: 24 },
    { id: 'stack', x0: -14.4, x1: -13.5, z0: 29, z1: 31.5 },
    { id: 'projector', x0: -9.2, x1: -7.6, z0: 24.6, z1: 26.2 },
    { id: 'desk', x0: -6.4, x1: -5.4, z0: 26.6, z1: 28.2 },
    { id: 'console', x0: -14, x1: -10, z0: 41.2, z1: 41.9 },
    { id: 'locker', x0: -14.9, x1: -14.2, z0: 37, z1: 38.4 },
    { id: 'drape', x0: -22, x1: -21.2, z0: 16.2, z1: 18.6 },
    { id: 'table', x0: -3.4, x1: -2.2, z0: 24.6, z1: 26.2 },
    { id: 'chair', x0: -0.3, x1: 0.3, z0: 35.6, z1: 36.2 },
    { id: 'fseatA1', x0: 10.6, x1: 11.4, z0: 35, z1: 38 },
    { id: 'fseatA2', x0: 10.6, x1: 11.4, z0: 40.8, z1: 43.8 },
    { id: 'fseatB1', x0: 12.4, x1: 13.2, z0: 35, z1: 38 },
    { id: 'fseatB2', x0: 12.4, x1: 13.2, z0: 40.8, z1: 43.8 },
  ];
  for (const p of props) obst.push(p);
  function hitObst(x, z, r) {
    for (let i = 0; i < obst.length; i++) {
      const b = obst[i];
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true;
    }
    return false;
  }
  function nearSeat(x, z, d) {
    for (let i = 0; i < nSeatBoxes; i++) {
      const b = obst[i];
      if (x > b.x0 - d && x < b.x1 + d && z > b.z0 - d && z < b.z1 + d) return true;
    }
    return false;
  }
  function inPass(d, x, z, r) {
    if (d.ax === 'z') return x > d.px0 + r && x < d.px1 - r && z > d.pz0 && z < d.pz1;
    return z > d.pz0 + r && z < d.pz1 - r && x > d.px0 && x < d.px1;
  }
  // can a body of radius r stand here? st: map of door id -> 1 when open
  function inside(x, z, st, r) {
    for (const k in rooms) {
      const o = rooms[k];
      if (x > o.x0 + r && x < o.x1 - r && z > o.z0 + r && z < o.z1 - r) return !hitObst(x, z, r);
    }
    if (st) {
      for (const k in doors) {
        if (st[k] === 1 && doors[k].b && inPass(doors[k], x, z, r)) return true;
      }
    }
    return false;
  }
  // static walkability for the creature: no doors, no restricted rooms
  function walkL(x, z, r) {
    for (const k in rooms) {
      const o = rooms[k];
      if (o.noL) continue;
      if (x > o.x0 + r && x < o.x1 - r && z > o.z0 + r && z < o.z1 - r) return !hitObst(x, z, r);
    }
    return false;
  }
  function roomAt(x, z) {
    for (const k in rooms) {
      const o = rooms[k];
      if (x >= o.x0 && x <= o.x1 && z >= o.z0 && z <= o.z1) return k;
    }
    return null;
  }
  function doorAt(x, z) {
    for (const k in doors) {
      if (doors[k].b && inPass(doors[k], x, z, 0)) return k;
    }
    return null;
  }
  // number of walls (closed doors included) between two points
  function occlusion(ax, az, bx, bz, st) {
    const dx = bx - ax, dz = bz - az;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.3));
    let walls = 0, prev = true;
    for (let i = 0; i <= n; i++) {
      const x = ax + (dx * i) / n, z = az + (dz * i) / n;
      let ok = roomAt(x, z) !== null;
      if (!ok && st) {
        for (const k in doors) {
          if (st[k] === 1 && doors[k].b && inPass(doors[k], x, z, 0)) { ok = true; break; }
        }
      }
      if (!ok && prev) walls++;
      prev = ok;
    }
    return walls;
  }
  const hide = [
    { id: 'H_LOB', x: -1.8, z: 20.6, ox: -1.8, oz: 18.6, r: 2.4, nm: 'behind the counter' },
    { id: 'H_STO1', x: -20.6, z: 22, ox: -19.6, oz: 22, r: 2, nm: 'the cupboard' },
    { id: 'H_STO2', x: -17.8, z: 26.5, ox: -19.2, oz: 26, r: 2, nm: 'behind the crates' },
    { id: 'H_MT', x: -14, z: 30.2, ox: -12.8, oz: 30.2, r: 2, nm: 'behind the stacked seats' },
    { id: 'H_PRJ', x: -5.9, z: 27.4, ox: -6.9, oz: 27.4, r: 1.8, nm: 'under the desk' },
    { id: 'H_CRM', x: -14.55, z: 37.7, ox: -13.6, oz: 37.7, r: 1.8, nm: 'the locker' },
    { id: 'H_MC', x: -21.6, z: 17.4, ox: -20.4, oz: 17.4, r: 1.8, nm: 'the curtains' },
  ];
  const FILM_SEQ = [0, 1, 3]; // triangle, eye, zigzag: the order Daniel presses them
  const FILM_FRAME_GLYPH = 4; // diamond over a door frame, seen briefly in the film
  const CORRECT_SHAPE = 2; // the arched window Daniel looks through
  const FILM_POSTER = 7;
  const FILM_CLOCK = '11:47';
  const PAT_GOOD = '111010100000';
  const GLYPHS = ['triangle', 'eye', 'crescent', 'zigzag', 'diamond', 'cross'];
  const SHAPES = ['round', 'square', 'arch', 'diamond', 'slit'];
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Everything that changes between playthroughs. The film references
  // (pattern, symbol order, window shape, poster number, clock time, glyph)
  // never change; only where they appear does.
  function variant(seed) {
    const r = rng(seed);
    const shuffle = (a) => {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    };
    const decoy = r() < 0.5 ? ['101010101010', '111000111000'] : ['111000111000', '101010101010'];
    const V = { seed: seed >>> 0 };
    V.signs = { D0: decoy[0], D1: PAT_GOOD, D2: decoy[1] };
    V.sw = shuffle([0, 1, 3]);
    V.tiles = shuffle([0, 1, 2, 3, 4, 5]);
    V.win = shuffle([0, 1, 2, 3, 4]);
    V.winGood = V.win.indexOf(CORRECT_SHAPE);
    const nums = shuffle([1, 2, 3, 4, 5, 6, 8, 9]);
    V.posterSp = Math.floor(r() * 6);
    V.posters = [];
    for (let i = 0, k = 0; i < 6; i++) V.posters.push(i === V.posterSp ? FILM_POSTER : nums[k++]);
    const times = shuffle(['3:15', '8:20', '6:05', '1:30', '9:55']);
    V.clockSp = Math.floor(r() * 3);
    V.clocks = [];
    for (let i = 0, k = 0; i < 3; i++) V.clocks.push(i === V.clockSp ? FILM_CLOCK : times[k++]);
    V.arm = { b: r() < 0.5 ? 0 : 1, c: 2 + Math.floor(r() * 11) };
    const fd = ['D0', 'PRD', 'CRD', 'LB'];
    V.frameDoor = fd[Math.floor(r() * 4)];
    const other = shuffle([0, 1, 2, 3, 5]);
    V.frames = {};
    for (let i = 0, k = 0; i < 4; i++) V.frames[fd[i]] = fd[i] === V.frameDoor ? FILM_FRAME_GLYPH : other[k++];
    V.fx = [];
    for (let i = 0; i < 40; i++) V.fx.push(r());
    return V;
  }
  function armPos(V) {
    const x0 = V.arm.b ? 1.5 : -10.5;
    return { x: x0 + 0.3 + V.arm.c * 0.6 + 0.3, z: rowZ[4] };
  }
  const interFixed = [
    { id: 'NOTE', k: 'note', x: -5.9, z: 27.4, y: 0.95, r: 1.8, nm: 'read the note' },
    { id: 'PANEL', k: 'panel', x: -8.2, z: 22.7, y: 1.6, r: 2, nm: 'look at the panel' },
    { id: 'SW0', k: 'sw', i: 0, x: -13.2, z: 41.1, y: 1.2, r: 1.5, nm: 'flip the switch' },
    { id: 'SW1', k: 'sw', i: 1, x: -12, z: 41.1, y: 1.2, r: 1.5, nm: 'flip the switch' },
    { id: 'SW2', k: 'sw', i: 2, x: -10.8, z: 41.1, y: 1.2, r: 1.5, nm: 'flip the switch' },
    { id: 'WIN0', k: 'win', i: 0, x: 8, z: 38.6, y: 1.6, r: 1.9, nm: 'look through' },
    { id: 'WIN1', k: 'win', i: 1, x: 8, z: 39, y: 1.6, r: 1.9, nm: 'look through' },
    { id: 'WIN2', k: 'win', i: 2, x: 8, z: 39.4, y: 1.6, r: 1.9, nm: 'look through' },
    { id: 'WIN3', k: 'win', i: 3, x: 8, z: 39.8, y: 1.6, r: 1.9, nm: 'look through' },
    { id: 'WIN4', k: 'win', i: 4, x: 8, z: 40.2, y: 1.6, r: 1.9, nm: 'look through' },
    { id: 'LEVER', k: 'lever', x: 7.5, z: 40.45, y: 1.15, r: 1.6, nm: 'pull the lever' },
    { id: 'REEL', k: 'reel', x: -2.8, z: 25.4, y: 1, r: 1.7, nm: 'play the reel' },
    { id: 'PO0', k: 'poster', i: 0, x: -19, z: 15.5, y: 1.8, r: 1.9, nm: 'examine' },
    { id: 'PO1', k: 'poster', i: 1, x: -15, z: 15.5, y: 1.8, r: 1.9, nm: 'examine' },
    { id: 'PO2', k: 'poster', i: 2, x: -11, z: 15.5, y: 1.8, r: 1.9, nm: 'examine' },
    { id: 'PO3', k: 'poster', i: 3, x: -2.95, z: 16.0, y: 1.8, r: 1.9, nm: 'examine' },
    { id: 'PO4', k: 'poster', i: 4, x: -21.1, z: 24, y: 1.8, r: 1.9, nm: 'examine' },
    { id: 'PO5', k: 'poster', i: 5, x: -14.9, z: 39.5, y: 1.8, r: 1.9, nm: 'examine' },
    { id: 'CK0', k: 'clock', i: 0, x: -5.5, z: 15.5, y: 2.7, r: 2.2, nm: 'look at the clock' },
    { id: 'CK1', k: 'clock', i: 1, x: 2.95, z: 18.5, y: 2.7, r: 2.2, nm: 'look at the clock' },
    { id: 'CK2', k: 'clock', i: 2, x: -12, z: 36.5, y: 2.6, r: 2.2, nm: 'look at the clock' },
    { id: 'FR_D0', k: 'frame', d: 'D0', x: -19, z: 19.3, y: 2.5, r: 2, nm: 'look at the frame' },
    { id: 'FR_PRD', k: 'frame', d: 'PRD', x: -11.7, z: 25.4, y: 2.5, r: 2, nm: 'look at the frame' },
    { id: 'FR_CRD', k: 'frame', d: 'CRD', x: -13, z: 36, y: 2.5, r: 2, nm: 'look at the frame' },
    { id: 'FR_LB', k: 'frame', d: 'LB', x: -3.5, z: 17.4, y: 2.5, r: 2, nm: 'look at the frame' },
  ];
  for (const h of hide) interFixed.push({ id: h.id, k: 'hide', x: h.x, z: h.z, y: 1, r: h.r, ox: h.ox, oz: h.oz, nm: 'hide ' + h.nm });
  function inter(V) {
    const a = interFixed.slice();
    const p = armPos(V);
    a.push({ id: 'ARM', k: 'arm', x: p.x, z: p.z, y: 0.7, r: 1.2, nm: 'check the armrest' });
    return a;
  }
  const filmSeats = [[4.8, -2], [5.4, -2], [6, -2], [6.6, -2]];
  const spawnPre = [[-1.2, 17.6], [-0.4, 17.6], [0.4, 17.6], [1.2, 17.6]];
  const spawnGame = [[0.6, -2.9], [-0.6, -2.9], [0.6, -1.5], [-0.6, -1.5]];
  const listenerStart = [0, 18];
  return {
    rooms, doors, obst, nSeatBoxes, rowZ, hide, interFixed, inter, variant, armPos, rng,
    hitObst, nearSeat, inside, walkL, roomAt, doorAt, occlusion, inPass,
    FILM_SEQ, FILM_FRAME_GLYPH, CORRECT_SHAPE, FILM_POSTER, FILM_CLOCK, PAT_GOOD, GLYPHS, SHAPES,
    filmSeats, spawnPre, spawnGame, listenerStart,
  };
}
const WORLD = gtoWorld();
// ---------------------------------------------------------------------
// Server constants
// ---------------------------------------------------------------------
const MAX_PLAYERS = 4;
const CHAT_RANGE = 18;
const S = { IDLE: 0, LISTENING: 1, INVESTIGATING: 2, SEARCHING: 3, SUSPICIOUS: 4, HUNTING: 5, LOST: 6, RETURNING: 7 };
const DIFF = {
  normal: { hear: 1, spd: 1, search: 1, sight: 9, find: 1, ghost: false, ev: 1, blackout: false, noisy: 1 },
  hard: { hear: 1.25, spd: 1.08, search: 1.4, sight: 11, find: 1.3, ghost: false, ev: 1.4, blackout: true, noisy: 1.15 },
  nightmare: { hear: 1.5, spd: 1.18, search: 1.8, sight: 13, find: 1.7, ghost: true, ev: 1.9, blackout: true, noisy: 1.35 },
};
// seconds. FILM is the length of THE LAST SCREENING (the client film script runs 270s).
const TIMES = { pre: 48, ann: 30, film: 270, trans: 28, endA: 54, endB: 40, endC: 74 };
const BAD_WORDS = /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|asshole\w*|dick\w*|slut\w*|whore\w*|bastard\w*)\b/gi; // extend as needed

const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = (v) => Math.round(v * 100) / 100;
const cx = (v) => clampN(v, -21, 15);
const cz = (v) => clampN(v, -14, 41);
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
// Navigation grid + A* for the Listener. Doors are part of the search:
// closed unlocked doors can be opened (at a cost), locked ones cannot.
// ---------------------------------------------------------------------
const GRID = (function () {
  const cs = 0.5, ox = -23, oz = -16, nx = 80, nz = 122;
  const bl = new Uint8Array(nx * nz);
  const pass = new Uint8Array(nx * nz);
  const dids = Object.keys(WORLD.doors).filter((k) => {
    const d = WORLD.doors[k];
    return d.b && !WORLD.rooms[d.a].noL && !WORLD.rooms[d.b].noL;
  });
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = ox + (i + 0.5) * cs, z = oz + (j + 0.5) * cs;
      if (WORLD.walkL(x, z, 0.42)) continue;
      bl[j * nx + i] = 1;
      for (let k = 0; k < dids.length; k++) {
        if (WORLD.inPass(WORLD.doors[dids[k]], x, z, 0.3)) { pass[j * nx + i] = k + 1; break; }
      }
    }
  }
  return { cs, ox, oz, nx, nz, bl, pass, dids };
})();
const cellOf = (g, x, z) => [clampN(Math.floor((x - g.ox) / g.cs), 0, g.nx - 1), clampN(Math.floor((z - g.oz) / g.cs), 0, g.nz - 1)];
function blocked(g, idx, env) {
  if (!g.bl[idx]) return false;
  const p = g.pass[idx];
  if (!p) return true;
  const id = g.dids[p - 1];
  if (env.open[id] === 1) return false;
  return !!(env.lock[id] || env.seal[id]);
}
function snapFree(g, i, j, env) {
  if (!blocked(g, j * g.nx + i, env)) return [i, j];
  for (let r = 1; r < 16; r++) {
    let best = null, bd = 1e9;
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= g.nx || b >= g.nz || blocked(g, b * g.nx + a, env)) continue;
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
    const idx = c[1] * g.nx + c[0];
    if (g.bl[idx] && !g.pass[idx]) return false;
  }
  return true;
}
function findPath(g, sx, sz, tx, tz, env) {
  const [si, sj] = snapFree(g, ...cellOf(g, sx, sz), env);
  const [ti, tj] = snapFree(g, ...cellOf(g, tx, tz), env);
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
      if (closed[ni] || blocked(g, ni, env)) continue;
      if (di && dj && (blocked(g, cj * g.nx + a, env) || blocked(g, b * g.nx + ci, env))) continue;
      let ng = gs[idx] + (di && dj ? Math.SQRT2 : 1);
      if (g.bl[ni] && g.pass[ni] && env.open[g.dids[g.pass[ni] - 1]] !== 1) ng += 3; // a closed door has to be opened
      if (ng < gs[ni]) { gs[ni] = ng; from[ni] = idx; hpush(ng + h(a, b), ni); }
    }
  }
  if (!found) return [];
  const raw = [];
  for (let c = goal; c !== -1; c = from[c]) {
    raw.push({ x: g.ox + ((c % g.nx) + 0.5) * g.cs, z: g.oz + (((c / g.nx) | 0) + 0.5) * g.cs });
  }
  raw.reverse();
  if (WORLD.walkL(tx, tz, 0.42) && raw.length) raw[raw.length - 1] = { x: tx, z: tz };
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
    this.timer = null;
    this.reset();
  }
  now() { return this._now ? this._now() : Date.now(); }
  reset() {
    this.created = false;
    this.code = '';
    this.pub = false;
    this.players = new Map();
    this.host = null;
    this.phase = 'lobby';
    this.cfg = { mode: 'standard', diff: 'normal', hearVoice: false, seed: null };
    this.doors = {};
    this.lock = {};
    this.seal = {};
    this.nextId = 1;
    this.L = null;
    this.G = null;
    this.ph = null;
    this.noises = [];
    this.tickN = 0;
    this.lastTick = this.now();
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
      const now = this.now();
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
    const o = { t: 'sys', m, ts: this.now() };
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
  dsMsg(k, slow) {
    return { t: 'ds', open: this.doors, lock: this.lock, seal: this.seal, k: k || null, slow: slow ? 1 : 0 };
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
    const now = this.now();
    const p = {
      id: 'p' + this.nextId++, ws, name: '', look: cleanLook(m.look), ready: false, mic: 0, tk: false,
      x: 0, z: 0, yaw: 0, pitch: 0, a: 0, f: 0, hidden: false, sat: false, dead: false, hs: null, cans: 3,
      lastT: now, mvT: 0, thrT: 0, tok: 80, tokT: now, cb: 5, cbT: now, lastMsg: '', lastMsgT: 0, strikes: 0, mutedUntil: 0,
    };
    p.name = this.uniqueName(cleanName(m.name), p);
    this.players.set(p.id, p);
    if (!this.host) this.host = p.id;
    this.sendTo(p, {
      t: 'welcome', id: p.id, host: this.host, code: this.code, pub: this.pub, phase: this.phase, now,
      cfg: this.cfg, ds: this.dsMsg(), players: [...this.players.values()].map((q) => this.pub_(q)),
    });
    this.bc({ t: 'join', p: this.pub_(p) }, p);
    this.sys(p.name + ' joined.');
    if (!this.timer) { this.lastTick = this.now(); this.timer = setInterval(() => this.tick(), 100); }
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
    if (this.phase === 'game' && [...this.players.values()].every((q) => q.dead)) this.over('Everyone was caught.', 'X');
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
      case 'ping': this.sendTo(p, { t: 'pong', c: +m.c || 0, now: this.now() }); break;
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
      case 'throw': this.throwCan(p, m); break;
      default: break;
    }
  }
  setCfg(p, m) {
    if (p.id !== this.host || this.phase !== 'lobby') return;
    if (m.mode === 'standard' || m.mode === 'hardcore') this.cfg.mode = m.mode;
    if (DIFF[m.diff]) this.cfg.diff = m.diff;
    if (typeof m.hearVoice === 'boolean') this.cfg.hearVoice = m.hearVoice;
    if (m.seed === null || m.seed === '') this.cfg.seed = null;
    else if (m.seed !== undefined && isFinite(+m.seed)) this.cfg.seed = (Math.abs(Math.floor(+m.seed)) % 4294967295) >>> 0;
    this.bc({ t: 'cfg', cfg: this.cfg });
  }

  // ---- phases -------------------------------------------------------
  start(p) {
    if (p.id !== this.host || this.phase !== 'lobby') return;
    const others = [...this.players.values()].filter((q) => q !== p);
    if (!others.every((q) => q.ready)) { this.sys('Everyone must be ready first.', p); return; }
    const now = this.now();
    const seed = this.cfg.seed !== null ? this.cfg.seed : (Math.random() * 4294967295) >>> 0;
    const V = WORLD.variant(seed);
    this.R = WORLD.rng(seed ^ 0x9e3779b9);
    this.inter = new Map(WORLD.inter(V).map((i) => [i.id, i]));
    this.G = {
      seed, V, start: now, gameStart: 0, deaths: 0, heat: {}, evT: 20,
      sw: { prog: [], wrong: 0, solved: false }, win: { solved: false, bad: 0 }, lever: false, noteRead: false,
      opt: { poster: 0, clock: 0, arm: 0, frame: 0 }, optN: 0, zone: null, panelSeen: false,
    };
    this.phase = 'pre';
    this.ph = { start: now, len: TIMES.pre, annDone: false };
    this.noises = [];
    this.doors = {}; this.lock = {}; this.seal = {};
    for (const k in WORLD.doors) { this.doors[k] = 0; this.lock[k] = 1; this.seal[k] = 0; }
    this.doors.ENT = 1; this.lock.ENT = 0;
    const out = [];
    let i = 0;
    for (const q of this.players.values()) {
      const s = WORLD.spawnPre[i++ % 4];
      Object.assign(q, { x: s[0], z: s[1], yaw: 0, pitch: 0, a: 0, f: 0, hidden: false, sat: false, dead: false, hs: null, cans: 3, lastT: now, mvT: 0, ready: false });
      out.push({ id: q.id, x: q.x, z: q.z, yaw: 0 });
    }
    this.bc({ t: 'phase', phase: 'pre', now, start: now, len: TIMES.pre, annAt: TIMES.ann, seed, cfg: this.cfg, spawns: out, ds: this.dsMsg() });
    this.sys('Please take your seats. The screening will begin shortly.');
    this.dirUpdate();
  }
  startFilm() {
    const now = this.now();
    this.phase = 'film';
    this.ph = { start: now, len: TIMES.film };
    const seats = [];
    let i = 0;
    for (const q of this.players.values()) {
      const s = WORLD.filmSeats[i++ % 4];
      Object.assign(q, { x: s[0], z: s[1], yaw: 0, sat: true, hidden: false, a: 6, f: 0, hs: null });
      seats.push({ id: q.id, x: q.x, z: q.z, yaw: 0 });
    }
    this.doors.ENT = 0; this.lock.ENT = 1;
    this.bc({ t: 'phase', phase: 'film', now, start: now, len: TIMES.film, seats, ds: this.dsMsg() });
  }
  startTrans() {
    const now = this.now();
    this.phase = 'trans';
    this.ph = { start: now, len: TIMES.trans };
    this.bc({ t: 'phase', phase: 'trans', now, start: now, len: TIMES.trans });
  }
  startGame() {
    const now = this.now();
    this.phase = 'game';
    this.ph = { start: now, len: 0 };
    this.G.gameStart = now;
    for (const k in WORLD.doors) { this.doors[k] = 0; this.lock[k] = 0; this.seal[k] = 0; }
    this.seal.ENT = 1; this.lock.ENT = 1;
    this.lock.SV = 1; this.lock.FD = 1; this.lock.XP = 1; this.seal.XP = 1; this.lock.D2 = 1;
    const out = [];
    let i = 0;
    for (const q of this.players.values()) {
      const s = WORLD.spawnGame[i++ % 4];
      Object.assign(q, { x: s[0], z: s[1], yaw: 0, sat: false, hidden: false, a: 0, lastT: now, mvT: 0 });
      out.push({ id: q.id, x: q.x, z: q.z, yaw: 0 });
    }
    const ls = WORLD.listenerStart;
    this.L = { x: ls[0], z: ls[1], yaw: Math.PI, hy: Math.PI, s: S.IDLE, tx: 0, tz: 0, path: null, pi: 0, t: 0, wait: 6, interest: 0, searchT: 0, huntId: null, lastSeen: 0, repath: 0, ghostT: 25, grace: 10, turnDir: 1, aggr: 0, opening: null, openT: 0, freezeCd: 0 };
    this.bc({ t: 'phase', phase: 'game', now, start: now, cfg: this.cfg, spawns: out, ds: this.dsMsg() });
    this.sys('Thank you for watching. Please remain seated.');
    this.dirUpdate();
  }
  endGame(e, reason) {
    if (this.phase !== 'game') return;
    const now = this.now();
    const len = e === 'A' ? TIMES.endA : e === 'B' ? TIMES.endB : TIMES.endC;
    this.phase = 'end';
    this.ph = { start: now, len, e, reason };
    this.L = null;
    this.bc({ t: 'ending', e, now, start: now, len, stats: this.stats() });
  }
  stats() {
    const G = this.G;
    return { time: G ? Math.round((this.now() - (G.gameStart || G.start)) / 1000) : 0, deaths: G ? G.deaths : 0, wrongSw: G ? G.sw.wrong : 0, wrongWin: G ? G.win.bad : 0, opt: G ? G.optN : 0, seed: G ? G.seed : 0 };
  }
  over(reason, e) {
    const stats = this.stats();
    this.phase = 'lobby';
    this.L = null;
    this.ph = null;
    for (const q of this.players.values()) { q.ready = false; q.dead = false; q.hidden = false; q.sat = false; q.a = 0; q.hs = null; q.tk = false; }
    this.bc({ t: 'over', reason, e: e || 'X', stats, players: [...this.players.values()].map((q) => this.pub_(q)) });
    this.G = null;
    this.doors = {}; this.lock = {}; this.seal = {};
    this.dirUpdate();
  }

  // ---- movement and actions ----------------------------------------
  move(p, m) {
    if (this.phase === 'lobby' || p.dead) return;
    const yaw = isFinite(+m.yaw) ? +m.yaw : p.yaw;
    const pitch = clampN(isFinite(+m.pitch) ? +m.pitch : 0, -1.5, 1.5);
    if (p.sat || p.hidden || (this.phase !== 'game' && this.phase !== 'pre')) {
      p.yaw = yaw; p.pitch = pitch;
      return;
    }
    const now = this.now();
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
    p.x = x; p.z = z; p.a = A; p.yaw = yaw; p.pitch = pitch;
    const f = m.f ? 1 : 0;
    if (f !== p.f) { p.f = f; if (this.phase === 'game') this.noise(p.x, p.z, 3, 0.12, 'click'); }
  }
  noise(x, z, r, pri, type) {
    this.noises.push({ x, z, r, pri, type: type || 'noise', ts: this.now() });
    if (this.G) {
      const room = WORLD.roomAt(x, z);
      if (room) this.G.heat[room] = Math.min(12, (this.G.heat[room] || 0) + r / 10 * pri * 2);
    }
  }
  setDoor(id, open, by, slow) {
    const d = WORLD.doors[id];
    if (!d || this.doors[id] === (open ? 1 : 0)) return;
    this.doors[id] = open ? 1 : 0;
    this.bc(this.dsMsg(id, slow));
    if (this.phase === 'game') this.noise(d.x, d.z, (open ? d.nz[0] : d.nz[1]) * (by === 'L' ? 0.5 : 1), open ? 0.6 : 0.45, open ? 'door-open' : 'door-close');
  }
  unhide(p) {
    if (!p.hidden) return;
    const it = p.hs && p.hs !== 'seat' ? this.inter.get(p.hs) : null;
    p.hidden = false; p.a = 0;
    if (it) { p.x = it.ox; p.z = it.oz; }
    p.hs = null;
    this.bc({ t: 'hid', id: p.id, h: false, x: p.x, z: p.z });
    if (this.phase === 'game') this.noise(p.x, p.z, 5, 0.4, 'rustle');
  }
  use(p, m) {
    if ((this.phase !== 'game' && this.phase !== 'pre') || p.dead || p.sat) return;
    if (p.hidden) { this.unhide(p); return; }
    const id = String(m.id || '');
    if (id === 'hide') { // sit or crouch behind the auditorium seats
      if (WORLD.nearSeat(p.x, p.z, 1.3) && p.a !== 2 && WORLD.roomAt(p.x, p.z) === 'AUD') {
        p.hidden = true; p.a = 5; p.hs = 'seat';
        this.bc({ t: 'hid', id: p.id, h: true, x: p.x, z: p.z });
        if (this.phase === 'game') this.noise(p.x, p.z, 6, 0.5, 'rustle');
      }
      return;
    }
    const d = WORLD.doors[id];
    if (d) { this.useDoor(p, id, d); return; }
    if (this.phase !== 'game') return;
    const it = this.inter.get(id);
    if (!it || Math.hypot(p.x - it.x, p.z - it.z) > it.r + 0.7) return;
    const G = this.G;
    switch (it.k) {
      case 'hide':
        if (p.a === 2) return;
        p.hidden = true; p.a = 5; p.hs = it.id; p.x = it.x; p.z = it.z;
        this.bc({ t: 'hid', id: p.id, h: true, x: p.x, z: p.z });
        this.noise(p.x, p.z, 6, 0.5, 'rustle');
        break;
      case 'note':
        if (!G.noteRead) {
          G.noteRead = true;
          if (this.L) this.L.aggr = Math.max(this.L.aggr, 1); // after the warning the Listener starts searching the building in earnest
        }
        this.sendTo(p, { t: 'read', id: 'NOTE', ok: 1 });
        break;
      case 'panel': G.panelSeen = true; this.sendTo(p, { t: 'read', id: 'PANEL', ok: 1 }); break;
      case 'sw': this.useSwitch(p, it); break;
      case 'win': this.useWindow(p, it); break;
      case 'lever':
        if (!G.win.solved) { this.sendTo(p, { t: 'read', id: 'LEVER', ok: 0 }); return; }
        if (G.lever) return;
        G.lever = true;
        this.lock.FD = 0;
        this.setDoor('FD', true, 'P');
        this.noise(it.x, it.z, 30, 0.95, 'machinery');
        this.sys('Somewhere deep in the walls, a heavy lock gives way.');
        break;
      case 'reel':
        if (this.lock.XP) return;
        this.endGame('C', 'You found the extra scene.');
        break;
      case 'poster': this.optClue(p, it, 'poster', it.i === G.V.posterSp); break;
      case 'clock': this.optClue(p, it, 'clock', it.i === G.V.clockSp); break;
      case 'arm': this.optClue(p, it, 'arm', true); break;
      case 'frame': this.optClue(p, it, 'frame', G.V.frameDoor === it.d); break;
      default: break;
    }
  }
  optClue(p, it, kind, special) {
    const G = this.G;
    this.sendTo(p, { t: 'read', id: it.id, ok: special ? 1 : 0 });
    if (!special || G.opt[kind]) return;
    G.opt[kind] = 1;
    G.optN++;
    this.bc({ t: 'opt', n: G.optN, kind });
    if (G.optN === 4) {
      this.lock.XP = 0; this.seal.XP = 0;
      this.bc(this.dsMsg('XP'));
      this.noise(-5, 25.4, 14, 0.4, 'slide');
      this.sys('Somewhere behind the projector, something heavy slides aside.');
    }
  }
  useSwitch(p, it) {
    const G = this.G, sw = G.sw;
    if (sw.solved) return;
    const glyph = G.V.sw[it.i];
    if (glyph === WORLD.FILM_SEQ[sw.prog.length]) {
      sw.prog.push(glyph);
      this.bc({ t: 'puz', k: 'sw', n: sw.prog.length, i: it.i, ok: 1 });
      this.noise(it.x, it.z, 6, 0.3, 'switch');
      if (sw.prog.length === 3) {
        sw.solved = true;
        this.lock.SV = 0;
        this.bc(this.dsMsg('SV'));
        this.noise(it.x, it.z, 26, 0.9, 'machinery');
        this.sys('A door unlocks with a heavy clunk.');
      }
    } else {
      sw.prog = [];
      sw.wrong++;
      this.bc({ t: 'puz', k: 'sw', n: 0, i: it.i, ok: 0 });
      this.noise(it.x, it.z, 28, 0.95, 'alarm');
    }
  }
  useWindow(p, it) {
    const G = this.G, w = G.win;
    if (it.i === G.V.winGood) {
      if (!w.solved) {
        w.solved = true;
        this.bc({ t: 'puz', k: 'mech' });
      }
      this.sendTo(p, { t: 'peek', i: it.i, ok: 1, lvl: 0 });
    } else {
      w.bad++;
      this.sendTo(p, { t: 'peek', i: it.i, ok: 0, lvl: Math.min(3, w.bad) });
      if (w.bad >= 3) this.noise(it.x, it.z, 14, 0.6, 'knock');
    }
  }
  useDoor(p, id, d) {
    if (this.seal[id]) return;
    if (Math.hypot(p.x - d.x, p.z - d.z) > Math.max(2.6, d.w + 1)) return;
    if (this.lock[id]) {
      if (this.phase === 'pre') { this.sendTo(p, { t: 'read', id: 'LOCKED_PRE', ok: 0 }); return; }
      this.sendTo(p, { t: 'read', id: 'LOCKED_' + id, ok: 0 });
      this.noise(d.x, d.z, id === 'D2' ? 22 : 12, id === 'D2' ? 0.8 : 0.5, 'rattle');
      return;
    }
    const open = !this.doors[id];
    if (!open) { // never close a door on somebody standing in it
      for (const q of this.players.values()) {
        if (WORLD.inPass(d, q.x, q.z, -0.4)) { this.sys('Something is in the way.', p); return; }
      }
      const L = this.L;
      if (L && WORLD.inPass(d, L.x, L.z, -0.4)) return;
    }
    this.setDoor(id, open, 'P');
    if (id === 'R' && open && this.phase === 'game') {
      // the room behind the right door looks like the way on. Its door swings shut slowly behind you.
      this.G.rTrap = 3.2;
    }
  }
  throwCan(p, m) {
    if (this.phase !== 'game' || p.dead || p.sat || p.hidden || p.cans <= 0) return;
    const now = this.now();
    if (now - p.thrT < 800) return;
    p.thrT = now; p.cans--;
    const yaw = isFinite(+m.yaw) ? +m.yaw : p.yaw;
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    let x = p.x, z = p.z;
    for (let s = 0.3; s <= 11; s += 0.3) {
      const nx = p.x + dx * s, nz = p.z + dz * s;
      if (!WORLD.inside(nx, nz, this.doors, 0.05)) break;
      x = nx; z = nz;
    }
    this.sendTo(p, { t: 'cans', n: p.cans });
    this.bc({ t: 'thr', id: p.id, x0: r2(p.x), z0: r2(p.z), x1: r2(x), z1: r2(z) });
    this.noise(x, z, 24, 0.9, 'throw');
  }
  chat(p, m) {
    const now = this.now();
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
    const inGame = this.phase !== 'lobby';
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

  // ---- Listener ------------------------------------------------------
  setS(s) { this.L.s = s; }
  nav() { return { open: this.doors, lock: this.lock, seal: this.seal }; }
  goto(x, z) {
    const L = this.L;
    const path = findPath(GRID, L.x, L.z, x, z, this.nav());
    L.path = path.length ? path : null;
    L.pi = 0;
  }
  randPoint(room) {
    const o = WORLD.rooms[room];
    for (let i = 0; i < 30; i++) {
      const x = o.x0 + 0.6 + this.R() * (o.x1 - o.x0 - 1.2), z = o.z0 + 0.6 + this.R() * (o.z1 - o.z0 - 1.2);
      if (WORLD.walkL(x, z, 0.45)) return [x, z];
    }
    return null;
  }
  pickRoom() {
    const L = this.L, heat = this.G.heat;
    const names = Object.keys(WORLD.rooms).filter((k) => !WORLD.rooms[k].noL);
    const gain = L.aggr ? 3 : 1.5;
    let tot = 0;
    const w = names.map((k) => { const v = 1 + (heat[k] || 0) * gain; tot += v; return v; });
    let r = this.R() * tot;
    for (let i = 0; i < names.length; i++) { r -= w[i]; if (r <= 0) return names[i]; }
    return names[0];
  }
  wander() {
    const L = this.L;
    const pt = this.randPoint(this.pickRoom());
    if (pt) this.goto(pt[0], pt[1]);
    if (!L.path) L.wait = 1 + this.R() * 2;
  }
  follow(dt, sp) {
    const L = this.L;
    if (L.opening) {
      L.openT -= dt;
      if (L.openT <= 0) { const id = L.opening; L.opening = null; if (!this.lock[id] && !this.seal[id]) this.setDoor(id, true, 'L'); }
      return false;
    }
    if (!L.path || !L.path.length) return true;
    let step = sp * dt;
    while (step > 0 && L.pi < L.path.length) {
      const t = L.path[L.pi];
      const dx = t.x - L.x, dz = t.z - L.z, d = Math.hypot(dx, dz);
      L.yaw = turnTo(L.yaw, Math.atan2(-dx, -dz), dt * 5);
      const mv = Math.min(d, step);
      const nx = d ? L.x + (dx / d) * mv : L.x, nz = d ? L.z + (dz / d) * mv : L.z;
      const did = WORLD.doorAt(nx, nz);
      if (did && this.doors[did] !== 1) {
        if (this.lock[did] || this.seal[did]) { L.path = null; return true; }
        L.opening = did; L.openT = 0.9;
        return false;
      }
      if (d <= step) { L.x = t.x; L.z = t.z; step -= d; L.pi++; }
      else { L.x = nx; L.z = nz; step = 0; }
    }
    L.hy = L.yaw;
    return L.pi >= L.path.length;
  }
  kill(p) {
    p.dead = true; p.hidden = false; p.a = 0; p.tk = false; p.hs = null;
    this.G.deaths++;
    this.bc({ t: 'dead', id: p.id, x: r2(p.x), z: r2(p.z) });
    this.sys(p.name + ' was caught.');
    const L = this.L;
    L.path = null; L.tx = p.x; L.tz = p.z; L.searchT = 5; L.wait = 0;
    this.setS(S.SEARCHING);
    const all = [...this.players.values()];
    if (this.cfg.mode === 'hardcore') this.over(p.name + ' was caught. Hardcore run ended.', 'X');
    else if (all.every((q) => q.dead)) this.over('Everyone was caught.', 'X');
  }
  events(dt) {
    const G = this.G, D = DIFF[this.cfg.diff] || DIFF.normal;
    G.evT -= dt;
    if (G.evT > 0) return;
    G.evT = (16 + this.R() * 28) / D.ev;
    const kinds = ['flicker', 'creak', 'shadow', 'mimic', 'bang', 'whisper', 'ajar'];
    if (D.blackout) kinds.push('blackout');
    const k = kinds[Math.floor(this.R() * kinds.length)];
    const names = Object.keys(WORLD.rooms).filter((n) => !WORLD.rooms[n].noL);
    const pt = this.randPoint(names[Math.floor(this.R() * names.length)]) || [0, 0];
    let x = pt[0], z = pt[1];
    if (k === 'mimic' && this.L) { x = this.L.x; z = this.L.z; }
    if (k === 'bang') this.noise(x, z, 22, 0.55, 'bang');
    const doors = ['D0', 'LB', 'PRD', 'CRD', 'WD'];
    this.bc({ t: 'ev', k, x: r2(x), z: r2(z), s: Math.floor(this.R() * 1e6), d: k === 'ajar' ? doors[Math.floor(this.R() * doors.length)] : null });
  }
  sim(dt) {
    const L = this.L, G = this.G;
    if (!L) return;
    const D = DIFF[this.cfg.diff] || DIFF.normal;
    const now = this.now();
    const alive = [...this.players.values()].filter((p) => !p.dead);
    if (!alive.length) return;
    for (const k in G.heat) G.heat[k] = Math.max(0, G.heat[k] - dt * 0.06);
    if (G.rTrap > 0) {
      G.rTrap -= dt;
      if (G.rTrap <= 0 && this.doors.R === 1) {
        const anyIn = alive.some((p) => WORLD.roomAt(p.x, p.z) === 'R');
        if (anyIn) {
          this.setDoor('R', false, 'P', true);
          this.noise(8, 15.2, 18, 0.9, 'slam');
          if (L.s !== S.HUNTING && L.s !== S.LISTENING) { L.tx = 8; L.tz = 14.2; L.path = null; L.interest = 1; this.setS(S.INVESTIGATING); this.goto(8, 14.2); }
        }
      }
    }
    // 1. sound sources
    const src = [];
    for (const p of alive) {
      let r = 0, pri = 0;
      const room = WORLD.roomAt(p.x, p.z);
      const surf = room ? WORLD.rooms[room].sn : 1;
      if (!p.hidden && !p.sat && now - p.mvT < 350) {
        if (p.a === 2) { r = 20 * surf; pri = 0.8; }
        else if (p.a === 1) { r = 8 * surf; pri = 0.35; }
        else if (p.a === 3) { r = 2.5 * surf; pri = 0.1; }
      }
      if (this.cfg.hearVoice && p.tk && r < 13) { r = 13; pri = Math.max(pri, 0.55); }
      if (r > 0) { src.push({ x: p.x, z: p.z, r, pri, type: 'step' }); if (room) G.heat[room] = Math.min(12, (G.heat[room] || 0) + dt * r / 40); }
    }
    for (const n of this.noises) src.push(n);
    this.noises.length = 0;
    if (L.grace > 0) { L.grace -= dt; src.length = 0; }
    if (D.ghost) {
      L.ghostT -= dt;
      if (L.ghostT <= 0) {
        L.ghostT = 18 + this.R() * 28;
        const p = alive[Math.floor(this.R() * alive.length)];
        src.push({ x: cx(p.x + (this.R() - 0.5) * 16), z: cz(p.z + (this.R() - 0.5) * 16), r: 7, pri: 0.5, ghost: true, type: 'ghost' });
      }
    }
    // 2. perceive: the most interesting audible sound wins
    let best = null, bs = 0;
    const hearK = D.hear * (1 + 0.15 * L.aggr);
    for (const s of src) {
      const d = Math.hypot(s.x - L.x, s.z - L.z);
      const walls = WORLD.occlusion(s.x, s.z, L.x, L.z, this.doors);
      const er = s.r * hearK * Math.pow(0.5, walls) * (s.type === 'step' ? 1 : D.noisy);
      if (d >= er) continue;
      const sc = s.pri * (1 - d / er) + Math.random() * 0.06;
      if (sc > bs) { bs = sc; best = s; best.d = d; }
    }
    if (best && bs > 0.09 && L.s !== S.HUNTING && L.s !== S.LISTENING) {
      if (L.s !== S.INVESTIGATING || bs > L.interest * 1.2) {
        L.interest = bs;
        const j = 0.4 + best.d * 0.1; // the estimate gets worse with distance
        L.tx = cx(best.x + (Math.random() - 0.5) * 2 * j);
        L.tz = cz(best.z + (Math.random() - 0.5) * 2 * j);
        L.hy = Math.atan2(-(L.tx - L.x), -(L.tz - L.z));
        L.path = null; L.opening = null;
        if (bs < 0.2 && L.s !== S.INVESTIGATING) { this.setS(S.SUSPICIOUS); L.t = 0.6 + Math.random() * 0.9; }
        else { this.setS(S.LISTENING); L.t = 0.8 + Math.random() * 1.7; }
      }
    }
    // 3. vision (cone, distance, walls). Hidden players are only found up close.
    const vy = L.s === S.LISTENING || L.s === S.SUSPICIOUS ? L.hy : L.yaw;
    const fx = -Math.sin(vy), fz = -Math.cos(vy);
    let seen = null, seenD = 1e9;
    L.freezeCd -= dt;
    for (const p of alive) {
      const dx = p.x - L.x, dz = p.z - L.z, d = Math.hypot(dx, dz);
      const close = d < 2.2 && (L.s === S.SEARCHING || L.s === S.INVESTIGATING || L.s === S.HUNTING);
      if (p.hidden) {
        if (WORLD.occlusion(p.x, p.z, L.x, L.z, this.doors)) continue;
        // it may stop right outside and listen
        if (d < 2.8 && L.s === S.SEARCHING && L.freezeCd <= 0 && Math.random() < 0.7 * dt) {
          L.freezeCd = 14; L.tx = p.x; L.tz = p.z; L.path = null; L.opening = null;
          L.hy = Math.atan2(-dx, -dz); L.t = 2.5 + Math.random() * 2.5;
          this.setS(S.LISTENING);
        }
        if (close && Math.random() < 0.45 * D.find * dt) {
          this.unhide(p);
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
      if (L.s !== S.HUNTING) { this.setS(S.HUNTING); L.path = null; L.opening = null; L.repath = 0; }
      L.huntId = seen.id;
    }
    // 4. act
    const sp = D.spd;
    switch (L.s) {
      case S.IDLE:
      case S.RETURNING:
        if (!L.path) { L.wait -= dt; if (L.wait <= 0) this.wander(); }
        else if (this.follow(dt, 1.3 * sp)) { L.path = null; L.wait = (2 + this.R() * 5) * (L.aggr ? 0.6 : 1); if (L.s === S.RETURNING) this.setS(S.IDLE); }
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
        if (!L.path && !L.opening) this.goto(L.tx, L.tz);
        if ((!L.path && !L.opening) || this.follow(dt, (L.s === S.LOST ? 2.4 : 2.0) * sp)) {
          L.path = null; L.opening = null; this.setS(S.SEARCHING);
          L.searchT = (3 + this.R() * 4) * D.search; L.wait = 0; L.turnDir = this.R() < 0.5 ? -1 : 1;
        }
        break;
      case S.SEARCHING:
        L.searchT -= dt;
        if (L.path || L.opening) {
          if (this.follow(dt, 1.2 * sp)) { L.path = null; L.wait = 0.6 + this.R() * 1.2; }
        } else {
          L.wait -= dt;
          L.yaw += dt * 0.9 * L.turnDir; L.hy = L.yaw;
          if (L.wait <= 0) {
            const a = this.R() * 6.283, r = 1 + this.R() * 2.5;
            this.goto(cx(L.tx + Math.cos(a) * r), cz(L.tz + Math.sin(a) * r));
            L.turnDir = this.R() < 0.5 ? -1 : 1;
            if (!L.path) L.wait = 0.8;
          }
        }
        if (L.searchT <= 0) { this.setS(S.RETURNING); L.path = null; L.opening = null; L.wait = 0; this.wander(); }
        break;
      case S.HUNTING: {
        const tgt = this.players.get(L.huntId);
        if (!tgt || tgt.dead) { this.setS(S.SEARCHING); L.path = null; L.searchT = 4 * D.search; break; }
        L.repath -= dt;
        if (!L.opening && (L.repath <= 0 || !L.path)) { L.repath = 0.5; this.goto(L.tx, L.tz); }
        this.follow(dt, 3.3 * sp);
        const d = Math.hypot(tgt.x - L.x, tgt.z - L.z);
        if (!tgt.hidden && d < 0.95 && !WORLD.occlusion(tgt.x, tgt.z, L.x, L.z, this.doors)) { this.kill(tgt); break; }
        if (L.lastSeen > 2.5) { this.setS(S.LOST); L.path = null; L.opening = null; }
        break;
      }
      default: break;
    }
    // 5. building events and the way out
    this.events(dt);
    const z = G.zone;
    if (!z) {
      for (const p of alive) {
        const r = WORLD.roomAt(p.x, p.z);
        if (r === 'FIN') { G.zone = { e: 'A', t: 12 }; this.sys('The room beyond is warm. It smells like popcorn.'); break; }
        if (r === 'WRG') { G.zone = { e: 'B', t: 8 }; break; }
      }
    } else {
      z.t -= dt;
      const room = z.e === 'A' ? 'FIN' : 'WRG';
      if (z.t <= 0 || alive.every((p) => WORLD.roomAt(p.x, p.z) === room)) {
        this.endGame(z.e, z.e === 'A' ? 'You escaped. Or so it seems.' : 'The wrong screening.');
      }
    }
  }
  tick() {
    const now = this.now();
    const dt = Math.min(0.25, (now - this.lastTick) / 1000);
    this.lastTick = now;
    const ph = this.ph;
    if (this.phase === 'pre') {
      if (!ph.annDone && now - ph.start >= TIMES.ann * 1000) { ph.annDone = true; this.bc({ t: 'ann', now }); }
      if (now - ph.start >= TIMES.pre * 1000) this.startFilm();
    } else if (this.phase === 'film') {
      if (now - ph.start >= TIMES.film * 1000) this.startTrans();
    } else if (this.phase === 'trans') {
      if (now - ph.start >= TIMES.trans * 1000) this.startGame();
    } else if (this.phase === 'game') {
      this.sim(dt);
    } else if (this.phase === 'end') {
      if (now - ph.start >= ph.len * 1000) this.over(ph.reason, ph.e);
    }
    if (this.phase !== 'lobby') {
      const pl = [];
      for (const p of this.players.values()) pl.push([p.id, r2(p.x), r2(p.z), r2(p.yaw), r2(p.pitch), p.hidden ? 5 : p.sat ? 6 : p.a, p.f]);
      const L = this.L;
      this.bc({ t: 'st', now, p: pl, L: L ? { x: r2(L.x), z: r2(L.z), yaw: r2(L.yaw), hy: r2(L.hy), s: L.s } : null });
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
        body: JSON.stringify({ code: this.code, count: gone ? 0 : this.players.size, max: MAX_PLAYERS, host: host ? host.name : '', phase: this.phase === 'lobby' ? 'lobby' : 'game', diff: this.cfg.diff }),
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

.pfrow{display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid #2a1215;min-width:300px}
.pfrow .nm{flex:1;font-weight:600}
#sub{display:none;position:absolute;left:50%;bottom:14%;transform:translateX(-50%);max-width:70vw;padding:4px 12px;border-radius:4px;color:#f2ead8;text-align:center;opacity:0;transition:opacity .25s;text-shadow:0 0 4px #000;font-family:Georgia,serif}
#caps{position:absolute;right:18px;top:18px;max-width:40vw;padding:4px 10px;background:rgba(0,0,0,.55);border-left:3px solid #a8323d;color:#d8ccb8;font:italic 14px Georgia,serif;opacity:0;transition:opacity .25s}
#cans{position:absolute;right:18px;bottom:22px;font:12px ui-monospace,Consolas,monospace;letter-spacing:.2em;color:#8c7a70;display:none}
#card,#peek{position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.55)}
#card.on,#peek.on{display:flex}
.cardbox{background:#17110c;border:1px solid #5a4630;padding:22px 28px;max-width:420px;color:#e8dcc0;font:16px/1.5 Georgia,serif;box-shadow:0 0 60px #000;user-select:text}
.glyphs{display:flex;gap:8px;flex-wrap:wrap}
#peekC{border:6px solid #2a2018;border-radius:8px;background:#000;max-width:90vw}
#cine{position:fixed;inset:0;z-index:35;display:none;align-items:center;justify-content:center;text-align:center;font:italic 28px/1.5 Georgia,serif;padding:0 12vw}
#cine.on{display:flex}
#overS{max-width:360px;margin:10px auto}
#overS .row{justify-content:space-between}
#prevBox{position:absolute;right:calc(2vw + 360px);top:6vh;width:min(300px,24vw);height:64vh;pointer-events:auto;cursor:grab}
#lobby .panel{pointer-events:auto}

#touch{position:fixed;inset:0;z-index:13;display:none;touch-action:none;-webkit-user-select:none;pointer-events:none}
#touch *{touch-action:none;-webkit-tap-highlight-color:transparent}
#tlook{position:absolute;left:38%;right:0;top:0;bottom:0;pointer-events:auto}
#joy{position:absolute;left:22px;bottom:26px;width:150px;height:150px;border-radius:50%;background:rgba(255,255,255,.08);border:2px solid rgba(255,255,255,.25);pointer-events:auto}
#joyK{position:absolute;left:50px;top:50px;width:50px;height:50px;border-radius:50%;background:rgba(220,200,170,.45);border:2px solid rgba(255,255,255,.4)}
.tb{position:absolute;width:58px;height:58px;border-radius:50%;background:rgba(20,8,10,.6);border:2px solid rgba(220,200,170,.45);color:#e6dccb;font:700 16px system-ui;display:flex;align-items:center;justify-content:center;pointer-events:auto;padding:0}
.tb.dn,.tb.on{background:rgba(150,30,40,.75)}
#tE{right:24px;bottom:34px;width:76px;height:76px;font-size:22px}
#tF{right:114px;bottom:26px}#tG{right:24px;bottom:124px}#tC{right:104px;bottom:96px}#tV{right:24px;bottom:196px}
#tT{left:14px;top:14px}#tM{left:84px;top:14px}#tP{right:14px;top:14px}
#touch.replay .tb:not(#tP),#touch.replay #joy{display:none}
@media(max-width:900px){#lobby{overflow:auto!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;pointer-events:auto!important}#lobby .panel{position:static!important;width:94vw!important;margin:8px auto!important;max-height:none!important}#prevBox{position:static!important;width:62vw!important;height:38vh!important;margin:0 auto!important;flex:none}.pfrow{min-width:0}}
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
      <button id="bFilm" style="display:none"><b>00</b><span>REPLAY THE FILM</span><small>the last screening</small></button>
      <button id="bMulti"><b>02</b><span>BRING COMPANY</span><small>up to four seats</small></button>
      <button id="bCtl"><b>--</b><span>CONTROLS</span><small>tap to switch</small></button>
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

<div class="scr" id="lobby" style="align-items:flex-start;justify-content:flex-start;pointer-events:none">
<div class="panel" style="width:min(480px,94vw);position:absolute;left:2vw;top:3vh;max-height:92vh;background:rgba(8,4,5,.8);pointer-events:auto">
  <h2>LOBBY <span class="tag" id="lbCode"></span> <button id="bCopy" style="padding:2px 8px;font-size:12px">copy code</button></h2>
  <div id="roster"></div>
  <h2 style="margin-top:14px">SESSION</h2>
  <div class="row"><label>Mode</label><select id="cfgMode"><option value="standard">Standard</option><option value="hardcore">Hardcore</option></select></div>
  <div class="row"><label>Difficulty</label><select id="cfgDiff"><option value="normal">Normal</option><option value="hard">Hard</option><option value="nightmare">Nightmare</option></select></div>
  <div class="row"><label>Listener hears voice chat</label><input type="checkbox" id="cfgVoice"></div>
  <div class="row"><label>Layout seed (optional)</label><input type="text" id="cfgSeed" maxlength="10" style="width:120px" placeholder="random"></div>
  <div class="small" id="cfgNote">Only the host can change these.</div>
  <div class="row" style="margin-top:12px"><button id="bReady">Ready</button><button id="bStart" class="on">Start</button><button id="bLeave">Leave</button></div>
</div>
<div id="prevBox"></div>
<div class="panel" style="width:340px;position:absolute;right:2vw;top:3vh;max-height:92vh;background:rgba(8,4,5,.8);pointer-events:auto">
  <h2>YOUR CHARACTER</h2>
  <div class="row"><label style="width:70px">Name</label><input type="text" id="lbName" maxlength="16" style="width:170px"></div>
  <div id="look"></div>
  <h2 style="margin-top:14px">VOICE</h2>
  <div class="row"><button id="bMic">Enable microphone</button><button id="bMute">Mute</button></div>
  <div class="small">Push to talk: <b id="pttName"></b> &nbsp; Mute: M &nbsp; Chat: T &nbsp; View: V</div>
  <div class="row" style="margin-top:8px"><button id="bLSet">Settings</button></div>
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

<div class="scr" id="over"><div class="panel" style="text-align:center"><h2 id="overT">THANK YOU FOR ATTENDING</h2><p id="overM"></p><div id="overS"></div><button id="bOverBack" style="margin-top:10px">Back to lobby</button></div></div>

<div id="hud">
  <div id="vig"></div><div id="dot"></div><div id="hint">E</div>
  <div id="mic"><span class="dot" id="micDot"></span><span id="micTxt">MIC OFF</span></div>
  <div id="chat"><div id="chatlist"></div><input type="text" id="chatin" maxlength="200" autocomplete="off" placeholder="Say something nearby..."></div>
  <div id="plist"></div>
  <div id="sub"></div><div id="caps"></div><div id="cans"></div>
  <div id="deadov">YOU WERE CAUGHT<small>Spectating. Click to switch view.</small></div>
</div>
<div id="card"><div class="cardbox"><div id="cardBody"></div><button id="cardX" style="margin-top:10px">Close (E)</button></div></div>
<div id="peek"><div style="text-align:center"><canvas id="peekC" width="420" height="320"></canvas><div id="peekT" style="margin:8px;font:italic 16px Georgia,serif"></div><div class="small">Press E or Esc to step back</div></div></div>
<div id="cine"><div id="cineT"></div></div>
<svg width="0" height="0" style="position:absolute"><defs>
<filter id="cbP"><feColorMatrix type="matrix" values="0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0"/></filter>
<filter id="cbD"><feColorMatrix type="matrix" values="0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0"/></filter>
<filter id="cbT"><feColorMatrix type="matrix" values="0.95 0.05 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0"/></filter>
</defs></svg>
<div id="touch"><div id="tlook"></div><div id="joy"><div id="joyK"></div></div>
<button class="tb" id="tE">E</button><button class="tb" id="tF">F</button><button class="tb" id="tG">G</button><button class="tb" id="tC">C</button><button class="tb" id="tV">V</button>
<button class="tb" id="tT">T</button><button class="tb" id="tM">MIC</button><button class="tb" id="tP">II</button></div>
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

const __name = (fn) => fn; // the deploy bundler wraps functions with this helper; the browser copy of the world code needs it
const WORLD = __GTO_WORLD__;

/* ------------------------------ helpers ------------------------------ */
const $=s=>document.querySelector(s);
const h=(tag,props,...kids)=>{const e=document.createElement(tag);if(props)for(const k in props){if(k==='class')e.className=props[k];else if(k.slice(0,2)==='on')e.addEventListener(k.slice(2),props[k]);else if(k==='style')e.style.cssText=props[k];else e[k]=props[k];}for(const c of kids.flat())if(c!=null)e.append(c.nodeType?c:document.createTextNode(String(c)));return e;};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=THREE.MathUtils.lerp, damp=THREE.MathUtils.damp;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const angDiff=(a,b)=>{let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return d;};
let toastT=0;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),3200);}

/* ------------------------------ settings ----------------------------- */
const DEF={master:.8,voice:1,micMode:'ptt',vad:.04,ptt:'KeyB',mic:'',spk:'',sens:1,fov:75,bright:1,gfx:'high',bob:true,tags:true,chatSize:14,chatOp:.9,name:'',look:null,
  view:'fp',shake:true,calm:false,subs:true,subSize:20,subBg:true,caps:true,colour:'normal',seen:false,sub2:true};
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
const VIEWS=['fp','tp','sp'],VIEWN={fp:'First person',tp:'Third person',sp:'Second person (facing you)'};

/* ------------------------------ audio -------------------------------- */
let AC=null,master=null,stepBuf=null,filmBus=null,ambLP=null,ambG=null,ambN=null,noiseB=null;
function noiseBuf(sec){const b=AC.createBuffer(1,AC.sampleRate*sec,AC.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return b;}
function ensureAudio(){
  if(AC){if(AC.state==='suspended')AC.resume();return AC;}
  AC=new (window.AudioContext||window.webkitAudioContext)();
  master=AC.createGain();master.gain.value=S.master;master.connect(AC.destination);
  filmBus=AC.createGain();filmBus.gain.value=1;filmBus.connect(master);
  if(S.spk&&AC.setSinkId)AC.setSinkId(S.spk).catch(()=>{});
  noiseB=noiseBuf(2);
  const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=50;
  ambLP=AC.createBiquadFilter();ambLP.type='lowpass';ambLP.frequency.value=120;
  ambG=AC.createGain();ambG.gain.value=.004;o.connect(ambLP);ambLP.connect(ambG);ambG.connect(master);o.start();
  const ns=AC.createBufferSource();ns.buffer=noiseB;ns.loop=true;
  const bp=AC.createBiquadFilter();bp.type='bandpass';bp.frequency.value=900;bp.Q.value=.7;
  ambN=AC.createGain();ambN.gain.value=.004;ns.connect(bp);bp.connect(ambN);ambN.connect(master);ns.start();
  const n=Math.floor(AC.sampleRate*.09);stepBuf=AC.createBuffer(1,n,AC.sampleRate);
  const d=stepBuf.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);
  return AC;
}
function panAt(x,z,y,ref){const p=AC.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=ref||1.5;p.rolloffFactor=1.4;p.positionX.value=x;p.positionY.value=y==null?1:y;p.positionZ.value=z;return p;}
function footstep(x,z,vol){
  if(!AC||!stepBuf)return;
  const s=AC.createBufferSource();s.buffer=stepBuf;
  const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=450+vol*900;
  const g=AC.createGain();g.gain.value=vol*.45;
  s.connect(f);f.connect(g);g.connect(panAt(x,z,.1)).connect(master);s.start();
}
// one small synth for every effect: o = {f,f2,wave,dur,vol,noise,bp,lp,q,bus}
function snd(x,z,o){
  if(!AC)return;
  const t0=AC.currentTime,dur=o.dur||.3,out=AC.createGain();
  out.gain.setValueAtTime(0.0001,t0);out.gain.exponentialRampToValueAtTime(Math.max(.0002,o.vol||.3),t0+(o.at||.01));out.gain.exponentialRampToValueAtTime(.0001,t0+dur);
  let node=out;
  if(x!=null){const p=panAt(x,z,o.y,o.ref);out.connect(p);node=p;}
  node.connect(o.bus||master);
  let src=null;
  if(o.noise){src=AC.createBufferSource();src.buffer=noiseB;src.loop=true;}
  else{src=AC.createOscillator();src.type=o.wave||'sine';src.frequency.setValueAtTime(o.f||200,t0);if(o.f2)src.frequency.exponentialRampToValueAtTime(o.f2,t0+dur);}
  let last=src;
  if(o.bp){const b=AC.createBiquadFilter();b.type='bandpass';b.frequency.value=o.bp;b.Q.value=o.q||1;last.connect(b);last=b;}
  if(o.lp){const l=AC.createBiquadFilter();l.type='lowpass';l.frequency.value=o.lp;last.connect(l);last=l;}
  last.connect(out);src.start(t0);src.stop(t0+dur+.05);
}
const SFX={
  'door-open':{noise:1,bp:260,q:.8,dur:.9,vol:.35,at:.12},'door-close':{noise:1,lp:380,dur:.35,vol:.5},
  slam:{noise:1,lp:260,dur:.7,vol:.9},bang:{noise:1,lp:500,dur:.5,vol:.8},rattle:{noise:1,bp:1500,q:3,dur:.5,vol:.35},
  rustle:{noise:1,bp:3000,q:.7,dur:.4,vol:.12},click:{wave:'square',f:1800,dur:.04,vol:.08},'switch':{wave:'square',f:260,f2:120,dur:.12,vol:.25},
  alarm:{wave:'square',f:880,f2:620,dur:1.1,vol:.28},machinery:{wave:'sawtooth',f:40,f2:90,dur:2.2,vol:.45,lp:300,at:.5},
  knock:{noise:1,lp:200,dur:.2,vol:.7},throw:{wave:'triangle',f:900,f2:300,dur:.4,vol:.5},slide:{noise:1,lp:400,dur:1.6,vol:.4,at:.4},
  whisper:{noise:1,bp:2200,q:6,dur:1.8,vol:.07,at:.7},creak:{wave:'sawtooth',f:130,f2:70,dur:1.1,vol:.12,lp:500,at:.3},
  scrape:{noise:1,bp:700,q:2,dur:1.6,vol:.4,at:.3},hit:{wave:'sine',f:90,f2:40,dur:.5,vol:.8},tick:{wave:'square',f:900,dur:.05,vol:.06}
};
function sfx(type,x,z,vol,extra){const d=SFX[type]||SFX.click;snd(x,z,Object.assign({},d,{vol:(d.vol||.3)*(vol||1)},extra||{}));}
function mapNoise(t){return {'door-open':'door-open','door-close':'door-close',slam:'slam',bang:'bang',rattle:'rattle',rustle:'rustle',click:'click','switch':'switch',alarm:'alarm',machinery:'machinery',knock:'knock',slide:'slide',throw:'throw'}[t]||null;}

/* ------------------------------ renderer ----------------------------- */
const canvas=$('#gl');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
renderer.setPixelRatio(prFor());
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=S.bright;
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x0a0808);
scene.fog=new THREE.FogExp2(0x1a1412,.012);
{const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment(),.04).texture;pm.dispose();}
const cam=new THREE.PerspectiveCamera(S.fov,innerWidth/innerHeight,.05,120);
cam.rotation.order='YXZ';scene.add(cam);
const rt=new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,samples:4});
const composer=new EffectComposer(renderer,rt);
composer.addPass(new RenderPass(scene,cam));
const ssao=new SSAOPass(scene,cam,innerWidth,innerHeight);ssao.kernelRadius=.7;ssao.minDistance=.0008;ssao.maxDistance=.02;composer.addPass(ssao);
const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth/2,innerHeight/2),.45,.75,.85);
composer.addPass(bloom);
const fx=new ShaderPass({
  uniforms:{tDiffuse:{value:null},time:{value:0},amt:{value:.04},vig:{value:.45},ca:{value:.0018},focus:{value:0},decay:{value:0},fade:{value:0},fadeCol:{value:new THREE.Vector3(0,0,0)},glitch:{value:0}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform sampler2D tDiffuse;uniform float time,amt,vig,ca,focus,decay,fade,glitch;uniform vec3 fadeCol;varying vec2 vUv;float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){vec2 uv=vUv;if(glitch>0.){float row=floor(uv.y*40.);float j=(hs(vec2(row,floor(time*18.)))-.5)*glitch*.12;if(hs(vec2(row,floor(time*9.)))>.7)uv.x+=j;}vec2 d=uv-.5;float r=dot(d,d);vec3 c;float k=ca*(1.+decay*1.6+glitch*3.);c.r=texture2D(tDiffuse,uv+d*k*(1.+r*4.)).r;c.g=texture2D(tDiffuse,uv).g;c.b=texture2D(tDiffuse,uv-d*k*(1.+r*4.)).b;float g=hs(uv*vec2(1920.,1080.)+fract(time)*100.)-.5;c+=g*(amt+decay*.03+glitch*.2)*(1.-.4*c);float lm=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(lm),c,1.12-.5*decay);c*=mix(vec3(.97,.99,1.03),vec3(1.06,1.,.93),smoothstep(0.,.5,lm));c*=mix(vec3(1.),vec3(1.1,.84,.8),decay*.55);c+=vec3(.002,.003,.006)*decay;c*=1.-vig*(1.+decay*.7)*r*1.9*(1.+focus*2.2);c=mix(c,fadeCol,fade);gl_FragColor=vec4(c,1.);}'
});
composer.addPass(fx);composer.addPass(new OutputPass());
function onResize(){renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(prFor());composer.setPixelRatio(prFor());composer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();}
addEventListener('resize',onResize);onResize();
const CBF={normal:'none',protan:'url(#cbP)',deutan:'url(#cbD)',tritan:'url(#cbT)',mono:'grayscale(1) contrast(1.1)'};

/* ------------------------------ textures ----------------------------- */
function canvasTex(w,hh,draw,rep){const c=document.createElement('canvas');c.width=w;c.height=hh;draw(c.getContext('2d'),w,hh);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rep)t.repeat.set(rep[0],rep[1]);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;}
function speckle(g,w,hh,n,a){for(let i=0;i<n;i++){const v=Math.random()*255|0;g.fillStyle='rgba('+v+','+v+','+v+','+a+')';g.fillRect(Math.random()*w,Math.random()*hh,1+Math.random()*2,1+Math.random()*2);}}
const TEX={
  carpet:canvasTex(128,128,(g,w,hh)=>{g.fillStyle='#8a3040';g.fillRect(0,0,w,hh);g.strokeStyle='#b04858';g.lineWidth=3;for(let i=0;i<2;i++)for(let j=0;j<2;j++){const x=i*64+32,y=j*64+32;g.beginPath();g.moveTo(x,y-26);g.lineTo(x+26,y);g.lineTo(x,y+26);g.lineTo(x-26,y);g.closePath();g.stroke();g.fillStyle='#d8b060';g.fillRect(x-2,y-2,4,4);}speckle(g,w,hh,900,.08);}),
  tile:canvasTex(128,128,(g,w,hh)=>{for(let i=0;i<2;i++)for(let j=0;j<2;j++){g.fillStyle=(i+j)%2?'#d8d0c0':'#8a8478';g.fillRect(i*64,j*64,64,64);}g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=2;g.strokeRect(0,0,w,hh);g.strokeRect(0,0,64,64);g.strokeRect(64,64,64,64);speckle(g,w,hh,700,.08);}),
  concrete:canvasTex(128,128,(g,w,hh)=>{g.fillStyle='#8a8884';g.fillRect(0,0,w,hh);speckle(g,w,hh,2400,.16);g.strokeStyle='rgba(0,0,0,.25)';g.strokeRect(0,0,w,hh);}),
  wood:canvasTex(128,128,(g,w,hh)=>{for(let j=0;j<4;j++){g.fillStyle=j%2?'#9a7048':'#8a6038';g.fillRect(0,j*32,w,32);g.fillStyle='rgba(0,0,0,.4)';g.fillRect(0,j*32,w,2);}speckle(g,w,hh,1200,.1);}),
  metal:canvasTex(128,128,(g,w,hh)=>{g.fillStyle='#6c7078';g.fillRect(0,0,w,hh);g.strokeStyle='rgba(255,255,255,.18)';g.lineWidth=3;for(let i=0;i<4;i++){g.beginPath();g.moveTo(i*32,0);g.lineTo(i*32+32,hh);g.stroke();}speckle(g,w,hh,900,.12);}),
  paper:canvasTex(128,128,(g,w,hh)=>{g.fillStyle='#b89070';g.fillRect(0,0,w,hh);for(let x=0;x<w;x+=16){g.fillStyle=x%32?'#c09878':'#a88060';g.fillRect(x,0,8,hh);}g.fillStyle='rgba(120,40,40,.25)';for(let i=0;i<2;i++)for(let j=0;j<2;j++){g.beginPath();g.arc(i*64+32,j*64+32,8,0,7);g.fill();}speckle(g,w,hh,700,.05);}),
  plaster:canvasTex(128,128,(g,w,hh)=>{g.fillStyle='#b8b0a0';g.fillRect(0,0,w,hh);speckle(g,w,hh,2000,.1);}),
  panel:canvasTex(128,128,(g,w,hh)=>{g.fillStyle='#7a5a40';g.fillRect(0,0,w,hh);g.strokeStyle='#4a3020';g.lineWidth=4;g.strokeRect(10,10,108,108);g.strokeRect(24,24,80,80);speckle(g,w,hh,900,.08);}),
  fabric:canvasTex(64,64,(g,w,hh)=>{g.fillStyle='#b02838';g.fillRect(0,0,w,hh);for(let i=0;i<w;i+=2){g.fillStyle='rgba(0,0,0,.2)';g.fillRect(i,0,1,hh);}speckle(g,w,hh,500,.14);}),
  ceil:canvasTex(128,128,(g,w,hh)=>{g.fillStyle='#d8d0c4';g.fillRect(0,0,w,hh);g.strokeStyle='#8a8478';g.lineWidth=3;g.strokeRect(0,0,w,hh);speckle(g,w,hh,500,.08);}),
};
const ROOMTEX={AUD:['carpet','paper'],LOB:['tile','paper'],R:['concrete','plaster'],MC:['wood','panel'],STO:['concrete','plaster'],MT:['metal','concrete'],PRJ:['wood','plaster'],HPR:['wood','plaster'],CRM:['tile','plaster'],SVC:['metal','concrete'],WRG:['carpet','paper'],FIN:['carpet','paper']};

/* ------------------------------ level -------------------------------- */
const world=new THREE.Group();scene.add(world);
const TINTS=[]; // [material, clean colour, horror colour]
const TILE=2;
function tmat(tex,clean,horror,rough,extra){
  const m=new THREE.MeshStandardMaterial(Object.assign({map:tex?TEX[tex]:null,color:clean,roughness:rough==null?.9:rough,metalness:0,envMapIntensity:.25},extra||{}));
  TINTS.push([m,new THREE.Color(clean),new THREE.Color(horror)]);return m;
}
const stdMat=(c,r,m,extra)=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:r,metalness:m||0,envMapIntensity:.25},extra||{}));
function bxGeo(w,hh,d){const g=new THREE.BoxGeometry(w,hh,d),uv=g.attributes.uv,dm=[[d,hh],[d,hh],[w,d],[w,d],[w,hh],[w,hh]];for(let f=0;f<6;f++)for(let i=0;i<4;i++){const k=f*4+i;uv.setXY(k,uv.getX(k)*dm[f][0]/TILE,uv.getY(k)*dm[f][1]/TILE);}return g;}
function bx(w,hh,d,mat,x,y,z,grp,shadow){const m=new THREE.Mesh(bxGeo(w,hh,d),mat);m.position.set(x,y,z);m.castShadow=shadow===true;m.receiveShadow=true;(grp||world).add(m);return m;}
function plane(w,hh,mat,x,y,z,ry,grp,rx){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,hh),mat);m.position.set(x,y,z);m.rotation.y=ry||0;if(rx)m.rotation.x=rx;(grp||world).add(m);return m;}
const hz=new THREE.Group(),cl=new THREE.Group(),vg=new THREE.Group();world.add(hz,cl,vg);hz.visible=false;
const LV={doors:{},fix:[],signs:[],sw:[],bulbs:[],cur:null};
const WALLH=0.15,DOORH=2.6;
// floors, ceilings, walls with door gaps
function buildShell(){
  for(const k in WORLD.rooms){
    const o=WORLD.rooms[k],tx=ROOMTEX[k]||['concrete','plaster'],w=o.x1-o.x0,d=o.z1-o.z0,cx=(o.x0+o.x1)/2,cz=(o.z0+o.z1)/2;
    const fm=tmat(tx[0],'#ffffff','#4a3c3c',.95,{bumpMap:TEX[tx[0]],bumpScale:.4});
    const fg=new THREE.PlaneGeometry(w,d);{const uv=fg.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/TILE,uv.getY(i)*d/TILE);}
    const f=new THREE.Mesh(fg,fm);f.rotation.x=-Math.PI/2;f.position.set(cx,0,cz);f.receiveShadow=true;world.add(f);
    const cg=new THREE.PlaneGeometry(w,d);{const uv=cg.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/TILE,uv.getY(i)*d/TILE);}
    const cm=tmat('ceil','#e8e0d4','#2a2220',1);const c=new THREE.Mesh(cg,cm);c.rotation.x=Math.PI/2;c.position.set(cx,o.h,cz);world.add(c);
    const wm=tmat(tx[1],'#ffffff','#52403c',.9);
    // sides: [axis, fixed coordinate, range lo, range hi]
    const sides=[['z',o.z0,o.x0,o.x1],['z',o.z1,o.x0,o.x1],['x',o.x0,o.z0,o.z1],['x',o.x1,o.z0,o.z1]];
    for(const s of sides){
      const gaps=[];
      for(const id in WORLD.doors){const dd=WORLD.doors[id];
        if(dd.ax===s[0]&&Math.abs((s[0]==='z'?dd.z:dd.x)-s[1])<.45){const c0=s[0]==='z'?dd.x:dd.z;if(c0>s[2]&&c0<s[3])gaps.push([c0-dd.w/2,c0+dd.w/2]);}}
      gaps.sort((a,b)=>a[0]-b[0]);
      let p=s[2];const segs=[];
      for(const g of gaps){if(g[0]>p)segs.push([p,g[0]]);p=g[1];}
      if(p<s[3])segs.push([p,s[3]]);
      const put=(a,b,y0,y1)=>{const len=b-a,hh=y1-y0,mid=(a+b)/2;
        if(s[0]==='z')bx(len,hh,WALLH*2,wm,mid,y0+hh/2,s[1],null,false);else bx(WALLH*2,hh,len,wm,s[1],y0+hh/2,mid,null,false);};
      for(const g of segs)put(g[0],g[1],0,o.h);
      for(const g of gaps)put(g[0],g[1],DOORH,o.h);
    }
  }
}
// door leaves
const DSTY={double:['#3a1c14','#c8a860'],wood:['#5a3a24','#a89060'],wood2:['#6a2a22','#908060'],metal:['#5a5e66','#cfd2d6'],fire:['#8a2a22','#d0d0d0'],shelf:['#5a4026','#403020'],exit:['#2a3a2c','#cfd0c0'],final:['#2e3238','#9a9ea6']};
function buildDoors(){
  for(const id in WORLD.doors){
    const d=WORLD.doors[id],sty=DSTY[d.st]||DSTY.wood,leaves=[];
    const mk=(w,px,pz,dir)=>{
      const p=new THREE.Group();p.position.set(px,0,pz);
      const leaf=new THREE.Mesh(new THREE.BoxGeometry(d.ax==='z'?w:.08,DOORH-.05,d.ax==='z'?.08:w),stdMat(sty[0],.55,.15));
      leaf.position.set(d.ax==='z'?dir*w/2:0,(DOORH-.05)/2,d.ax==='z'?0:dir*w/2);leaf.castShadow=false;leaf.receiveShadow=true;p.add(leaf);
      const hd=new THREE.Mesh(new THREE.BoxGeometry(d.ax==='z'?.04:.1,.05,d.ax==='z'?.1:.04),stdMat(sty[1],.3,.9));
      hd.position.set(d.ax==='z'?dir*(w-.25):0,1.05,d.ax==='z'?0:dir*(w-.25));p.add(hd);
      if(d.st==='double'||d.st==='exit'||d.st==='final'||d.st==='metal'){const win=new THREE.Mesh(new THREE.BoxGeometry(d.ax==='z'?.35:.1,.5,d.ax==='z'?.1:.35),stdMat('#101418',.1,.6));win.position.set(d.ax==='z'?dir*w*.5:0,1.7,d.ax==='z'?0:dir*w*.5);p.add(win);}
      world.add(p);leaves.push({p,dir,a:0});};
    if(d.st==='double'){mk(d.w/2,d.x-d.w/2,d.z,1);mk(d.w/2,d.x+d.w/2,d.z,-1);}
    else if(d.ax==='z')mk(d.w,d.x-d.w/2,d.z,1);else mk(d.w,d.x,d.z-d.w/2,1);
    // lock lamp
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(.06,.06,.06),new THREE.MeshBasicMaterial({color:0xff3030,toneMapped:false}));
    lamp.position.set(d.ax==='z'?d.x+d.w/2-.2:d.x,2.2,d.ax==='z'?d.z:d.z+d.w/2-.2);world.add(lamp);
    LV.doors[id]={leaves,lamp,a:0};
  }
}
function setDoorsVisual(dt,open,lock,seal,skip){
  for(const id in LV.doors){
    const D=LV.doors[id],tgt=open[id]===1?1:0;
    D.a=damp(D.a,tgt,6,dt);
    for(const l of D.leaves)l.p.rotation.y=(WORLD.doors[id].ax==='z'?1:-1)*l.dir*D.a*1.5*(WORLD.doors[id].ax==='z'?-1:1);
    D.lamp.visible=!!(lock[id]||seal[id])&&id!=='ENT';
  }
}
// fixtures and the light pool
function bulb(x,y,z,room,cc,hc,ci,hi,fl){
  const m=new THREE.Mesh(new THREE.BoxGeometry(.5,.06,.5),new THREE.MeshBasicMaterial({color:cc,toneMapped:false}));m.position.set(x,y,z);world.add(m);
  LV.fix.push({x,y:y-.3,z,room,cc:new THREE.Color(cc),hc:new THREE.Color(hc),ci,hi,fl:fl||0,m,ph:Math.random()*50,on:1});
}
function buildFixtures(){
  const rm=WORLD.rooms;
  for(const s of[-1,1])for(const z of[-9,0,9])bulb(s*11.5,2.9,z,'AUD','#ffd9a0','#ff3a2a',85,10,0.2);
  for(const z of[-3.5,5])bulb(0,rm.AUD.h-.2,z,'AUD','#fff0d8','#a02020',70,3,.3);
  bulb(0,rm.LOB.h-.2,18,'LOB','#fff0d8','#c02020',90,14,.25);bulb(0,rm.LOB.h-.2,16.4,'LOB','#fff0d8','#c02020',60,6,.2);
  bulb(8,3.3,18.4,'R','#e8eaff','#601010',70,6,.3);
  for(const x of[-18,-12,-7])bulb(x,3.5,17.4,'MC','#ffe8c0','#ff2a1a',70,9,.4);
  bulb(-19,3.1,23.2,'STO','#fff0d0','#a01818',70,5,.4);
  for(const z of[22,26,30,34])bulb(-13,3.1,z,'MT','#f0f4ff','#a01818',60,6,.5);
  bulb(-8.2,3.1,25.4,'PRJ','#ffe8c0','#a01818',75,8,.4);bulb(-2.8,3.1,25.4,'HPR','#ffe8c0','#801010',50,5,.5);
  bulb(-12,3.1,39,'CRM','#f4f8ff','#a01818',75,7,.5);
  for(const x of[-5,0,5])bulb(x,2.8,39.4,'SVC','#f0f4ff','#a01818',60,6,.5);
  bulb(0,3,35.9,'WRG','#ffe8c0','#a01818',50,5,.4);bulb(12,3.8,39.4,'FIN','#ffd890','#ffb860',90,50,0);
}
const pool=[];
for(let i=0;i<10;i++){const l=new THREE.PointLight(0xffffff,0,16,2);scene.add(l);pool.push(l);}
const hemi=new THREE.HemisphereLight(0xffe4cc,0x604838,1.15);scene.add(hemi);
let poolT=0;
function assignPool(px,py,pz,dec,t,calm){
  const arr=LV.fix.map(f=>[(f.x-px)*(f.x-px)+(f.z-pz)*(f.z-pz),f]).sort((a,b)=>a[0]-b[0]);
  for(let i=0;i<pool.length;i++){const f=arr[i]&&arr[i][1];if(!f){pool[i].intensity=0;continue;}pool[i].position.set(f.x,f.y,f.z);pool[i].userData.f=f;}
}
function lightPool(dec,t,calm,dim){
  if(dim==null)dim=1;
  for(const f of LV.fix){
    let k=1;
    if(f.fl>0&&dec>.3){const s=Math.sin(t*(7+f.ph%5)+f.ph)*Math.sin(t*2.3+f.ph*3);k=calm?.75:(s>.75-f.fl*.5?.15:1);if(!calm&&Math.sin(t*.37+f.ph)>.985)k=0;}
    f.on=k;f.m.material.color.copy(f.cc).lerp(f.hc,dec).multiplyScalar(k*lerp(1,.6,dec)*Math.max(.04,dim));
  }
  for(const l of pool){const f=l.userData.f;if(!f){l.intensity=0;continue;}l.color.copy(f.cc).lerp(f.hc,dec);l.intensity=lerp(f.ci,f.hi,dec)*f.on*dim;}
}
let lightMul=1;
function applyDecay(d){
  for(const t of TINTS)t[0].color.copy(t[1]).lerp(t[2],d);
  hz.visible=d>.55;cl.visible=d<.5;
  hemi.intensity=lerp(1.15,.1,d);scene.fog.density=lerp(.012,.045,d);scene.fog.color.setHex(d>.5?0x180808:0x1a1412);
  fx.uniforms.decay.value=d;
}

/* ------------------------------ glyphs and signs --------------------- */
function drawGlyph(g,i,cx,cy,s,col){
  g.save();g.translate(cx,cy);g.strokeStyle=col;g.fillStyle=col;g.lineWidth=Math.max(2,s*.12);g.lineJoin='round';g.lineCap='round';g.beginPath();
  if(i===0){g.moveTo(0,-s);g.lineTo(s*.9,s*.7);g.lineTo(-s*.9,s*.7);g.closePath();g.stroke();}
  else if(i===1){g.moveTo(-s,0);g.quadraticCurveTo(0,-s*.95,s,0);g.quadraticCurveTo(0,s*.95,-s,0);g.stroke();g.beginPath();g.arc(0,0,s*.3,0,7);g.fill();}
  else if(i===2){g.arc(0,0,s*.85,.6,Math.PI*2-.6);g.arc(s*.3,0,s*.62,Math.PI*2-.9,.9,true);g.stroke();}
  else if(i===3){g.moveTo(-s,s*.7);g.lineTo(-s*.4,-s*.6);g.lineTo(0,s*.6);g.lineTo(s*.4,-s*.6);g.lineTo(s,s*.7);g.stroke();}
  else if(i===4){g.moveTo(0,-s);g.lineTo(s*.7,0);g.lineTo(0,s);g.lineTo(-s*.7,0);g.closePath();g.stroke();}
  else{g.moveTo(-s*.8,-s*.8);g.lineTo(s*.8,s*.8);g.moveTo(s*.8,-s*.8);g.lineTo(-s*.8,s*.8);g.stroke();}
  g.restore();
}
function drawShape(g,i,cx,cy,s,col,fill){
  g.save();g.translate(cx,cy);g.strokeStyle=col;g.fillStyle=fill||'transparent';g.lineWidth=Math.max(2,s*.1);g.beginPath();
  if(i===0)g.arc(0,0,s*.8,0,7);else if(i===1)g.rect(-s*.7,-s*.7,s*1.4,s*1.4);
  else if(i===2){g.moveTo(-s*.6,s*.9);g.lineTo(-s*.6,-s*.1);g.arc(0,-s*.1,s*.6,Math.PI,0);g.lineTo(s*.6,s*.9);g.closePath();}
  else if(i===3){g.moveTo(0,-s);g.lineTo(s*.8,0);g.lineTo(0,s);g.lineTo(-s*.8,0);g.closePath();}
  else g.rect(-s*.9,-s*.14,s*1.8,s*.28);
  if(fill)g.fill();g.stroke();g.restore();
}
function labelTex(w,hh,draw){return canvasTex(w,hh,draw);}
function signMat(){
  const t=canvasTex(128,48,(g,w,hh)=>{g.fillStyle='#04230e';g.fillRect(0,0,w,hh);g.strokeStyle='#5dff8a';g.lineWidth=3;g.strokeRect(3,3,w-6,hh-6);g.fillStyle='#5dff8a';g.font='bold 32px system-ui';g.textAlign='center';g.fillText('EXIT',w/2,hh*.7);});
  return new THREE.MeshBasicMaterial({map:t,toneMapped:false});
}

/* ------------------------------ static scenery ----------------------- */
const mw=(c,hc,r)=>tmat(null,c,hc,r==null?.8:r);
const stage=new THREE.Group();world.add(stage);
function buildAuditorium(){
  bx(24,.25,1.8,mw('#5a3a28','#1a0f0c'),0,.125,-14.1,stage,false);
  const curt=tmat(null,'#9a1828','#3a0a10',.95);
  for(const s of[-1,1])for(let i=0;i<6;i++){const c=new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,6.2,10),curt);c.position.set(s*(6.6+i*.9),3.1,-14.5+(i%2)*.15);c.receiveShadow=true;world.add(c);}
  bx(14,.9,.4,curt,0,5.9,-14.3,null,false);
  // seats
  const fab=tmat('fabric','#ffffff','#5a1a20',.85,{bumpMap:TEX.fabric,bumpScale:.6});
  const n=WORLD.rowZ.length*2*15;
  const iBase=new THREE.InstancedMesh(new THREE.BoxGeometry(.52,.14,.5),fab,n),iBack=new THREE.InstancedMesh(new THREE.BoxGeometry(.52,.62,.12),fab,n),iArm=new THREE.InstancedMesh(new THREE.BoxGeometry(.06,.07,.46),stdMat('#2a1c14',.6,.2),n);
  const m=new THREE.Matrix4(),q=new THREE.Quaternion(),one=new THREE.Vector3(1,1,1),qq=new THREE.Quaternion().setFromEuler(new THREE.Euler(.14,0,0));let k=0;
  for(const z of WORLD.rowZ)for(const x0 of[-10.5,1.5])for(let i=0;i<15;i++){const x=x0+.3+i*.6;
    m.compose(new THREE.Vector3(x,.42,z),q,one);iBase.setMatrixAt(k,m);m.compose(new THREE.Vector3(x,.82,z+.3),qq,one);iBack.setMatrixAt(k,m);m.compose(new THREE.Vector3(x+.28,.62,z-.02),q,one);iArm.setMatrixAt(k,m);k++;}
  for(const im of[iBase,iBack,iArm]){im.castShadow=true;im.receiveShadow=true;world.add(im);}
  for(const x of[-1.45,1.45])bx(.05,.03,12.4,new THREE.MeshBasicMaterial({color:0xffb060}),x,.03,-2,null,false);
  // screen
  LV.screen=new THREE.Mesh(new THREE.PlaneGeometry(11.6,5.1),new THREE.MeshBasicMaterial({color:0x111418,toneMapped:false}));LV.screen.position.set(0,3.45,-14.85);world.add(LV.screen);
  const fr=bx(12.2,5.7,.2,mw('#101010','#050505'),0,3.45,-14.95,null,false);fr.scale.z=.5;
  // wall posters (decor)
  const mk=(title,c1,c2)=>canvasTex(128,192,(g,w,hh)=>{const gr=g.createLinearGradient(0,0,0,hh);gr.addColorStop(0,c1);gr.addColorStop(1,c2);g.fillStyle=gr;g.fillRect(0,0,w,hh);g.fillStyle='rgba(0,0,0,.45)';g.beginPath();g.arc(w/2,hh*.42,34,0,7);g.fill();g.fillRect(w/2-9,hh*.42,18,60);g.fillStyle='#e8dcc0';g.font='bold 15px Georgia';g.textAlign='center';title.split(' ').forEach((wd,i)=>g.fillText(wd,w/2,hh*.82+i*16));g.strokeStyle='#000';g.lineWidth=4;g.strokeRect(0,0,w,hh);});
  const P=[['NIGHT SHIFT','#2a3b4a','#0b1118'],['THE QUIET HOUR','#4a2a2a','#140a0a'],['MIDNIGHT REEL','#2e3f2e','#0a120a'],['A LONG WAY DOWN','#3b2e4a','#0e0a14']];
  [-1,1].forEach((s,si)=>[-6,3,10].forEach((z,i)=>{const p=P[(si*2+i)%4];plane(1.2,1.8,new THREE.MeshStandardMaterial({map:mk(p[0],p[1],p[2]),roughness:.6}),s*11.83,2.3,z,-s*Math.PI/2);}));
  // exit signs over L and R door (inside the auditorium)
  for(const x of[-8,8]){const m2=signMat();plane(.9,.34,m2,x,3.35,14.82,Math.PI);}
  // projector housing
  bx(1.6,1.2,.8,mw('#2a2622','#0c0a09'),0,4.9,14.4,null,false);
}
// projector beam
const projPos=new THREE.Vector3(0,4.9,14.0),projTgt=new THREE.Vector3(0,3.45,-14.8);
const spot=new THREE.SpotLight(0xcfe0ff,2600,60,.2,.6,2);spot.position.copy(projPos);spot.target.position.copy(projTgt);spot.castShadow=true;spot.shadow.mapSize.set(2048,2048);spot.shadow.bias=-.0004;spot.shadow.camera.near=1;spot.shadow.camera.far=48;scene.add(spot,spot.target);
const beamMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{t:{value:0},k:{value:1}},
 vertexShader:'varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vN=normalMatrix*normal;vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}',
 fragmentShader:'uniform float t,k;varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){float fr=pow(abs(dot(normalize(vN),normalize(vV))),1.4);float a=fr*(.02+.05*vUv.y)*(.85+.15*sin(t*22.+vUv.y*30.))*k;gl_FragColor=vec4(.55,.68,1.,a);}'});
const beam=new THREE.Mesh(new THREE.CylinderGeometry(.06,5.4,projPos.distanceTo(projTgt),32,1,true),beamMat);
beam.position.copy(projPos).lerp(projTgt,.5);beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),projPos.clone().sub(projTgt).normalize());scene.add(beam);
const dustN=240,dustPos=new Float32Array(dustN*3),dustVel=[];
for(let i=0;i<dustN;i++){const t=Math.random();const p=projPos.clone().lerp(projTgt,t);const r=t*4.5*Math.sqrt(Math.random()),a=Math.random()*6.28;dustPos[i*3]=p.x+Math.cos(a)*r;dustPos[i*3+1]=p.y+Math.sin(a)*r*.5;dustPos[i*3+2]=p.z;dustVel.push([(Math.random()-.5)*.05,(Math.random()-.5)*.03+.01]);}
const dustGeo=new THREE.BufferGeometry();dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPos,3));
const dustPts=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xaabbdd,size:.03,transparent:true,opacity:.5,depthWrite:false,blending:THREE.AdditiveBlending}));scene.add(dustPts);
{const orig=ssao.render.bind(ssao);ssao.render=function(...a){const hid=[];const hide=o=>{if(o&&o.visible){o.visible=false;hid.push(o);}};hide(beam);hide(dustPts);for(const id in R){hide(R[id].tag);hide(R[id].mic3);}orig(...a);hid.forEach(o=>{o.visible=true;});};}

function buildProps(){
  const wood=mw('#8a6040','#2a1a14'),dark=mw('#3a2e28','#14100e'),metal=tmat('metal','#b8bcc4','#3a3c40',.5),red=mw('#b02828','#4a1414');
  // lobby
  bx(1.8,1.05,1,wood,-1.8,.525,19.7,null,true);bx(1.9,.06,1.1,mw('#d8d0c0','#2a2420'),-1.8,1.07,19.7,null,false);
  bx(1.2,1.9,1,red,2,.95,20.1,null,true);bx(1.0,.8,.04,stdMat('#a0c0d0',.1,.2,{transparent:true,opacity:.5}),2,1.35,19.57,null,false);
  const bm=new THREE.MeshBasicMaterial({color:0xffe090,toneMapped:false});plane(1.2,.3,bm,2,2.05,19.58,0);
  const now=canvasTex(256,64,(g,w,hh)=>{g.fillStyle='#180606';g.fillRect(0,0,w,hh);g.fillStyle='#ff4a5a';g.font='bold 30px Georgia';g.textAlign='center';g.fillText('NOW SHOWING',w/2,hh*.62);});
  plane(2.4,.6,new THREE.MeshBasicMaterial({map:now,toneMapped:false}),0,3,21.0-.05,Math.PI);
  // left corridor
  bx(.8,2.6,2.4,tmat(null,'#9a1828','#3a0a10',.95),-21.6,1.3,17.4,null,true);
  // storage
  bx(1,2,1.2,wood,-20.6,1,22,null,true);bx(1.6,.8,1.4,wood,-17.8,.4,25.5,null,true);bx(1.2,.7,1.1,wood,-18,1.15,25.4,null,true);bx(.5,2.2,3,dark,-17.05,1.1,22.5,null,true);
  for(let i=0;i<4;i++)bx(.3,.25,.35,mw('#a89060','#3a3020'),-17.05,.5+i*.5,21.5+(i%2)*1,null,false);
  // maintenance corridor: stacked seats + pipes
  for(let i=0;i<5;i++){bx(.52,.14,.5,tmat('fabric','#ffffff','#5a1a20'),-13.95,.2+i*.22,30.2+(i%2)*.4,null,true);bx(.52,.6,.1,tmat('fabric','#ffffff','#5a1a20'),-13.95,.6+i*.22,30.5+(i%2)*.4,null,false);}
  bx(.5,1.6,.5,tmat('fabric','#ffffff','#5a1a20'),-14,.8,29.6,null,true);bx(.5,1.2,.5,tmat('fabric','#ffffff','#5a1a20'),-13.9,.6,31.2,null,true);
  for(const x of[-14.1,-11.9])bx(.12,.12,16,metal,x,3,28,null,false);
  // projector room
  bx(1.6,1,1.6,dark,-8.4,.5,25.4,null,true);bx(1,.5,.6,metal,-8.4,1.25,25.4,null,false);
  const lens=new THREE.Mesh(new THREE.CylinderGeometry(.18,.18,.4,14),stdMat('#101418',.1,.8));lens.rotation.z=Math.PI/2;lens.position.set(-7.5,1.25,25.4);world.add(lens);
  bx(1,.85,1.6,wood,-5.9,.425,27.4,null,true);
  plane(.5,.38,new THREE.MeshStandardMaterial({map:canvasTex(128,96,(g,w,hh)=>{g.fillStyle='#e8dcb0';g.fillRect(0,0,w,hh);g.fillStyle='#3a2a1a';g.font='11px Georgia';g.fillText('DON\'T MAKE A SOUND.',8,22);g.fillText('IT HEARS EVERYTHING.',8,40);g.fillText('MAKE IT HEAR YOU.',8,58);g.fillText('HIDE. WAIT.',8,76);}),roughness:.9}),-5.9,.88,27.4,0,null,-Math.PI/2);
  // hidden projector room: table + old projector + reel
  bx(1.2,.9,1.6,wood,-2.8,.45,25.4,null,true);bx(.7,.4,.5,metal,-2.8,1.1,25.4,null,false);
  const reel=new THREE.Mesh(new THREE.TorusGeometry(.22,.06,8,18),stdMat('#c8c0a8',.4,.6));reel.position.set(-2.8,1.45,25.4);reel.rotation.y=Math.PI/2;world.add(reel);LV.reel=reel;
  // control room
  bx(4,1,.7,metal,-12,.5,41.55,null,true);bx(.7,2.1,1.4,metal,-14.55,1.05,37.7,null,true);
  // wrong room / escape room
  bx(.6,.06,.6,dark,0,.45,35.9,null,false);bx(.6,.9,.1,dark,0,.9,36.15,null,true);
  for(const s of[[11,36.5],[11,42.3],[12.8,36.5],[12.8,42.3]]){bx(.8,.5,3,tmat('fabric','#ffffff','#5a1a20'),s[0],.35,s[1],null,true);bx(.15,.9,3,tmat('fabric','#ffffff','#5a1a20'),s[0]+.35,.9,s[1],null,false);}
  LV.fscr=new THREE.Mesh(new THREE.PlaneGeometry(6,3),LV.screen.material);LV.fscr.position.set(15.85,2,39.4);LV.fscr.rotation.y=-Math.PI/2;world.add(LV.fscr);
  LV.wscr=new THREE.Mesh(new THREE.PlaneGeometry(2.4,1.4),LV.screen.material);LV.wscr.position.set(0,1.8,34.12);world.add(LV.wscr);
  // right room: false way out
  bx(.6,.9,.6,dark,8,.45,19.6,null,true);
  // service pipes
  for(const z of[38.5,40.3])bx(16,.14,.14,metal,0,2.7,z,null,false);
}
// horror dressing: only visible once the cinema has turned
function buildHorror(){
  const stain=canvasTex(128,128,(g,w,hh)=>{const gr=g.createRadialGradient(64,64,4,64,64,60);gr.addColorStop(0,'rgba(70,6,8,.95)');gr.addColorStop(.6,'rgba(50,4,6,.6)');gr.addColorStop(1,'rgba(30,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,w,hh);for(let i=0;i<7;i++){g.fillStyle='rgba(60,4,6,.7)';g.fillRect(40+Math.random()*50,60,3+Math.random()*3,20+Math.random()*60);}});
  const sm=new THREE.MeshBasicMaterial({map:stain,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,toneMapped:false,opacity:.75});
  const r=WORLD.rng(77);
  for(const k in WORLD.rooms){const o=WORLD.rooms[k];const n=k==='AUD'?10:3;
    for(let i=0;i<n;i++){const s=1+r()*1.5,side=Math.floor(r()*4);let x,z,ry;
      if(side===0){x=o.x0+1+r()*(o.x1-o.x0-2);z=o.z0+.2;ry=0;}else if(side===1){x=o.x0+1+r()*(o.x1-o.x0-2);z=o.z1-.2;ry=Math.PI;}
      else if(side===2){x=o.x0+.2;z=o.z0+1+r()*(o.z1-o.z0-2);ry=Math.PI/2;}else{x=o.x1-.2;z=o.z0+1+r()*(o.z1-o.z0-2);ry=-Math.PI/2;}
      plane(s,s*1.2,sm,x,.8+r()*1.8,z,ry,hz);}
    const f=plane(o.x1-o.x0-.2,o.z1-o.z0-.2,new THREE.MeshBasicMaterial({map:stain,transparent:true,opacity:.35,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1}),(o.x0+o.x1)/2,.02,(o.z0+o.z1)/2,0,hz,-Math.PI/2);f.visible=k==='AUD'||k==='LOB'||k==='MC';
  }
  const cm=stdMat('#101010',.9);
  for(let i=0;i<26;i++){const x=(r()-.5)*22,z=-12+r()*24,l=.8+r()*2;const c=new THREE.Mesh(new THREE.CylinderGeometry(.015,.015,l,5),cm);c.position.set(x,6.5-l/2,z);hz.add(c);}
  const sc=canvasTex(256,128,(g,w,hh)=>{g.strokeStyle='#000';g.lineWidth=2;for(let i=0;i<14;i++){g.beginPath();let x=128+(Math.random()-.5)*30,y=64+(Math.random()-.5)*20;g.moveTo(x,y);for(let j=0;j<8;j++){x+=(Math.random()-.5)*50;y+=(Math.random()-.5)*28;g.lineTo(x,y);}g.stroke();}});
  LV.crack=plane(11.6,5.1,new THREE.MeshBasicMaterial({map:sc,transparent:true,toneMapped:false,depthWrite:false}),0,3.45,-14.8,0,hz);
  for(let i=0;i<5;i++){const s=new THREE.Group();const b=bx(.52,.14,.5,tmat('fabric','#ffffff','#5a1a20'),0,0,0,s,false);s.position.set(-9+r()*18,.1,-8+r()*14);s.rotation.set(r()*2,r()*6,r()*2);hz.add(s);}
}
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
  if(spd>.6&&stepSign!==av.lastStep&&AC&&!av.mute){av.lastStep=stepSign;footstep(x,z,clamp(spd/6,.08,1)*(P.cr>.5?.35:1)*(self?.5:1));}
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

/* ------------------------------ seeded puzzle visuals ---------------- */
function clearGroup(g){while(g.children.length){const c=g.children[g.children.length-1];g.remove(c);c.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material&&o.material.map)o.material.map.dispose();});}}
const GLC='#e8d8a8';
function buildVariant(V){
  clearGroup(vg);LV.cur=V;LV.signs=[];LV.sw=[];
  // door exit signs with flickering patterns (the film shows the real one)
  const sg={D0:[-19,3.15,19.24,Math.PI],D1:[-13,3.15,19.24,Math.PI],D2:[-8,3.15,19.24,Math.PI]};
  for(const id in sg){const m=signMat(),p=sg[id];plane(.9,.34,m,p[0],p[1],p[2],p[3],vg);LV.signs.push({m,bits:V.signs[id],id});}
  // glyph panel in the projector room
  const pt=canvasTex(256,170,(g,w,hh)=>{g.fillStyle='#17130f';g.fillRect(0,0,w,hh);g.strokeStyle='#6a5a40';g.lineWidth=6;g.strokeRect(4,4,w-8,hh-8);
    for(let i=0;i<6;i++){const cx=45+(i%3)*83,cy=48+Math.floor(i/3)*76;g.strokeStyle='#3a3020';g.lineWidth=2;g.strokeRect(cx-34,cy-30,68,60);drawGlyph(g,V.tiles[i],cx,cy,20,GLC);}});
  plane(1.5,1,new THREE.MeshStandardMaterial({map:pt,roughness:.7}),-8.2,1.7,22.5,0,vg);
  // switch console
  const cs=[-13.2,-12,-10.8];
  for(let i=0;i<3;i++){
    const lab=canvasTex(64,64,(g,w,hh)=>{g.fillStyle='#14110e';g.fillRect(0,0,w,hh);drawGlyph(g,V.sw[i],32,32,18,GLC);});
    plane(.4,.4,new THREE.MeshStandardMaterial({map:lab,roughness:.6}),cs[i],1.55,41.19,Math.PI,vg);
    bx(.3,.3,.06,stdMat('#2a2c30',.4,.5),cs[i],1.15,41.15,vg,false);
    const lv=new THREE.Mesh(new THREE.BoxGeometry(.05,.3,.05),stdMat('#d0d4da',.3,.8));lv.position.set(cs[i],1.2,41.08);lv.rotation.x=.5;vg.add(lv);
    const lm=new THREE.MeshBasicMaterial({color:0x331010,toneMapped:false}),lp=new THREE.Mesh(new THREE.SphereGeometry(.04,8,6),lm);lp.position.set(cs[i],1.4,41.12);vg.add(lp);
    LV.sw.push({lv,lm,on:false});
  }
  // windows on the final door and the lever
  for(let i=0;i<5;i++){
    const tx=canvasTex(64,80,(g,w,hh)=>{g.fillStyle='#0a0c10';g.fillRect(0,0,w,hh);drawShape(g,V.win[i],32,40,22,'#b0a890','#141820');});
    plane(.3,.38,new THREE.MeshStandardMaterial({map:tx,roughness:.4,metalness:.3}),8.07,1.6,38.6+i*.4,-Math.PI/2,vg);
  }
  bx(.2,.5,.1,stdMat('#2a2c30',.4,.5),7.5,1.15,40.52,vg,false);
  const lever=new THREE.Mesh(new THREE.BoxGeometry(.06,.5,.06),stdMat('#c0c4ca',.3,.8));lever.position.set(7.5,1.4,40.4);lever.rotation.x=-.6;vg.add(lever);LV.lever=lever;LV.leverOn=false;
  // posters with numbers, clocks, door frames, the carved armrest
  const PO=[[-19,1.8,15.55,0],[-15,1.8,15.55,0],[-11,1.8,15.55,0],[-2.88,1.8,16,Math.PI/2],[-21.08,1.8,24,Math.PI/2],[-14.88,1.8,39.5,Math.PI/2]];
  PO.forEach((p,i)=>{const tx=canvasTex(128,192,(g,w,hh)=>{g.fillStyle='#16202c';g.fillRect(0,0,w,hh);g.fillStyle='#6a1a22';g.fillRect(0,hh*.62,w,hh*.38);g.fillStyle='#e8dcc0';g.font='bold 22px Georgia';g.textAlign='center';g.fillText('FEATURE',w/2,36);g.font='bold 70px Georgia';g.fillText(String(V.posters[i]),w/2,hh*.5+10);g.font='12px Georgia';g.fillText('NOW SHOWING',w/2,hh*.62+26);g.strokeStyle='#000';g.lineWidth=5;g.strokeRect(0,0,w,hh);});
    plane(.9,1.35,new THREE.MeshStandardMaterial({map:tx,roughness:.6}),p[0],p[1],p[2],p[3],vg);});
  const CK=[[-5.5,2.7,15.55,0],[2.88,2.7,18.5,-Math.PI/2],[-12,2.6,36.55,0]];
  CK.forEach((p,i)=>{const tx=canvasTex(128,128,(g,w,hh)=>{g.fillStyle='#e8e0d0';g.beginPath();g.arc(64,64,60,0,7);g.fill();g.strokeStyle='#1a1410';g.lineWidth=6;g.stroke();g.fillStyle='#101010';g.font='bold 26px ui-monospace,monospace';g.textAlign='center';g.fillText(V.clocks[i],64,74);});
    plane(.6,.6,new THREE.MeshStandardMaterial({map:tx,roughness:.5}),p[0],p[1],p[2],p[3],vg);});
  const FR=[['D0',-19,2.85,19.24,Math.PI],['PRD',-11.76,2.85,25.4,-Math.PI/2],['CRD',-13,2.85,35.84,Math.PI],['LB',-3.56,2.85,17.4,-Math.PI/2]];
  for(const f of FR){const tx=canvasTex(64,64,(g,w,hh)=>{g.fillStyle='#120e0c';g.fillRect(0,0,w,hh);drawGlyph(g,V.frames[f[0]],32,32,17,GLC);});
    plane(.34,.34,new THREE.MeshStandardMaterial({map:tx,roughness:.5}),f[1],f[2],f[3],f[4],vg);}
  const ap=WORLD.armPos(V);
  bx(.075,.02,.2,stdMat('#0a0605',.9),ap.x,.66,ap.z-.02,vg,false);
  // glyph lamps over the arms on seats are intentionally absent: the film shows it
}
function setSwitchVisual(i,on){const s=LV.sw[i];if(!s)return;s.on=on;s.lv.rotation.x=on?-.5:.5;s.lm.color.setHex(on?0x40ff80:0x331010);}
function resetSwitches(){for(let i=0;i<3;i++)setSwitchVisual(i,false);}

/* ------------------------------ build everything --------------------- */
buildShell();buildDoors();buildFixtures();buildAuditorium();buildProps();buildHorror();
buildVariant(WORLD.variant(1));
for(const d of Object.keys(LV.doors)){}
const hold={}; // reserved

/* ------------------------------ customisation preview ---------------- */
const pscene=new THREE.Scene();pscene.background=null;
const pcam=new THREE.PerspectiveCamera(32,.7,.1,20);pcam.position.set(0,1.25,4.4);pcam.lookAt(0,.95,0);
pscene.add(new THREE.HemisphereLight(0xfff0e0,0x302824,1.6));
{const k=new THREE.DirectionalLight(0xffeedd,2.6);k.position.set(2,3,3);pscene.add(k);const r2=new THREE.DirectionalLight(0x8090ff,1.2);r2.position.set(-3,2,-2);pscene.add(r2);
 const fl=new THREE.Mesh(new THREE.CircleGeometry(.9,40),new THREE.MeshStandardMaterial({color:0x201816,roughness:.8}));fl.rotation.x=-Math.PI/2;fl.position.y=.001;pscene.add(fl);}
let prevAv=null,prevYaw=.4,prevDrag=false,prevAuto=true;
function rebuildPreview(){if(prevAv){pscene.remove(prevAv.root);prevAv.root.traverse(o=>{if(o.geometry)o.geometry.dispose();});}prevAv=buildAvatar(S.look);prevAv.mute=true;pscene.add(prevAv.root);}
function renderPreview(dt,t){
  const box=$('#prevBox');if(!box||!box.offsetParent||!prevAv)return;
  const r=box.getBoundingClientRect();if(r.width<20||r.height<20)return;
  if(prevAuto&&!prevDrag)prevYaw+=dt*.6;
  prevAv.root.rotation.y=prevYaw;poseAvatar(prevAv,0,t,dt,0,0,0,true);
  pcam.aspect=r.width/r.height;pcam.updateProjectionMatrix();
  const y=innerHeight-r.bottom;
  renderer.setScissorTest(true);renderer.setViewport(r.left,y,r.width,r.height);renderer.setScissor(r.left,y,r.width,r.height);
  renderer.autoClear=false;renderer.clearDepth();renderer.render(pscene,pcam);renderer.autoClear=true;
  renderer.setScissorTest(false);renderer.setViewport(0,0,innerWidth,innerHeight);
}

/* ------------------------------ THE LAST SCREENING ------------------- */
// The film is the puzzle manual. It is rendered live from the real cinema by a second camera
// into a render target that is shown on the screen. Everything below is data-driven.
const FW=960,FH=400;
const filmRT=new THREE.WebGLRenderTarget(FW,FH,{type:THREE.HalfFloatType,samples:0});
const fcam=new THREE.PerspectiveCamera(46,FW/FH,.05,80);
const ovC=document.createElement('canvas');ovC.width=512;ovC.height=214;const ovG=ovC.getContext('2d');
const ovTex=new THREE.CanvasTexture(ovC);ovTex.colorSpace=THREE.SRGBColorSpace;
const screenMat=new THREE.ShaderMaterial({
  uniforms:{map:{value:filmRT.texture},ov:{value:ovTex},time:{value:0},mode:{value:3},fade:{value:0},gain:{value:1.15},glitch:{value:0}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform sampler2D map,ov;uniform float time,fade,gain,glitch;uniform int mode;varying vec2 vUv;float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){vec2 uv=vUv;vec3 c=vec3(0.);if(mode==0){float wv=(hs(vec2(floor(time*24.),1.))-.5)*.004;uv+=vec2(wv,wv*.7);if(glitch>0.&&hs(vec2(floor(uv.y*30.),floor(time*20.)))>.8)uv.x+=(hs(vec2(floor(time*20.),3.))-.5)*glitch*.1;vec3 f=texture2D(map,uv).rgb;f=f/(1.+f);f=pow(f,vec3(.82));float l=dot(f,vec3(.3,.59,.11));f=mix(vec3(l),f,.7)*vec3(1.04,1.0,.9);float g=hs(uv*vec2(900.,400.)+fract(time)*70.)-.5;f+=g*.09;float sc=step(.997,hs(vec2(floor(uv.x*220.),floor(time*24.))));f+=sc*.12;f*=1.-.5*dot(uv-.5,uv-.5)*2.2;f*=.94+.06*sin(time*120.);c=f;float bar=step(.065,uv.y)*step(uv.y,.935);c*=bar;}else if(mode==1){c=texture2D(ov,uv).rgb*(1.5+.15*sin(time*3.));float g=hs(uv*vec2(700.,300.)+fract(time)*70.)-.5;c+=g*.05;}else if(mode==2){float g=hs(uv*vec2(480.,200.)+floor(time*30.)*13.1);c=vec3(g)*.55;c*=.6+.4*step(.5,hs(vec2(floor(uv.y*60.),floor(time*30.))));}c=mix(c,vec3(0.),fade);if(mode==0||mode==1){vec4 o=texture2D(ov,vUv);if(mode==0)c=mix(c,o.rgb,o.a);}gl_FragColor=vec4(pow(c,vec3(2.2))*gain,1.);}'
});
LV.screen.material=screenMat;
// film-only set dressing, only visible in the film pass
const fprops=new THREE.Group();scene.add(fprops);fprops.visible=false;
const DANIEL=buildAvatar({skin:1,hair:1,hairC:1,outfit:2,outC:1,pants:0,acc:0});scene.add(DANIEL.root);DANIEL.root.visible=false;
DANIEL.mute=true;
const FCRE=buildListener();FCRE.g.visible=false;
const FIG=buildAvatar({skin:2,hair:1,hairC:0,outfit:1,outC:5,pants:2,acc:0});FIG.root.position.set(12,.1,39.4);FIG.root.rotation.y=-Math.PI/2;fprops.add(FIG.root);FIG.mute=true;
const fLamp=new THREE.PointLight(0xffe8c8,0,12,2);scene.add(fLamp);
const fAmb=new THREE.HemisphereLight(0xffffff,0x504038,0);scene.add(fAmb);
const FP={};
function glyphPlane(w,hh,x,y,z,ry,draw){const c=document.createElement('canvas');c.width=256;c.height=Math.round(256*hh/w);const g=c.getContext('2d');const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(w,hh),new THREE.MeshBasicMaterial({map:t,toneMapped:false}));m.position.set(x,y,z);m.rotation.y=ry;fprops.add(m);return {m,c,g,t,draw,last:-1};}
FP.poster=glyphPlane(.9,1.35,-2.86,1.9,18.2,Math.PI/2,(g,w,hh)=>{g.fillStyle='#101820';g.fillRect(0,0,w,hh);g.fillStyle='#6a1a22';g.fillRect(0,hh*.62,w,hh*.38);g.fillStyle='#e8dcc0';g.textAlign='center';g.font='bold 30px Georgia';g.fillText('FEATURE',w/2,50);g.font='bold 140px Georgia';g.fillText(String(WORLD.FILM_POSTER),w/2,hh*.55);g.strokeStyle='#000';g.lineWidth=8;g.strokeRect(0,0,w,hh);});
FP.clock=glyphPlane(.7,.7,-2.2,4.3,14.8,Math.PI,(g,w,hh)=>{g.fillStyle='#e8e0d0';g.beginPath();g.arc(w/2,hh/2,w/2-4,0,7);g.fill();g.strokeStyle='#1a1410';g.lineWidth=8;g.stroke();g.fillStyle='#101010';g.font='bold 56px ui-monospace,monospace';g.textAlign='center';g.fillText(WORLD.FILM_CLOCK,w/2,hh/2+20);});
FP.arm=new THREE.Mesh(new THREE.BoxGeometry(.07,.08,.46),new THREE.MeshStandardMaterial({color:0x2a1c14,roughness:.6}));FP.arm.position.set(3.7,.62,-2);fprops.add(FP.arm);
{const dm=new THREE.Mesh(new THREE.BoxGeometry(.09,.03,.18),new THREE.MeshBasicMaterial({color:0xff7a30,toneMapped:false}));dm.position.set(3.74,.67,-2.02);fprops.add(dm);}
FP.sign=signMat();{const m=new THREE.Mesh(new THREE.PlaneGeometry(.9,.34),FP.sign);m.position.set(-8,3.75,14.8);m.rotation.y=Math.PI;fprops.add(m);}
FP.signPos=glyphPlane(.1,.1,0,-10,0,0,()=>{});
FP.panel=glyphPlane(1.5,.8,-8.2,1.75,22.53,0,(g,w,hh,st)=>{g.fillStyle='#120e0a';g.fillRect(0,0,w,hh);g.strokeStyle='#6a5a40';g.lineWidth=6;g.strokeRect(4,4,w-8,hh-8);const seq=WORLD.FILM_SEQ;for(let i=0;i<3;i++){const cx=50+i*78,on=st===i;g.fillStyle=on?'rgba(255,230,160,.18)':'rgba(0,0,0,0)';g.fillRect(cx-34,hh/2-34,68,68);drawGlyph(g,seq[i],cx,hh/2,22,on?'#fff2c0':'#5a4a30');}});
FP.frame=glyphPlane(.38,.38,-11.72,2.85,25.4,-Math.PI/2,(g,w,hh)=>{g.fillStyle='#120e0c';g.fillRect(0,0,w,hh);drawGlyph(g,WORLD.FILM_FRAME_GLYPH,w/2,hh/2,70,'#ffe8b0');});
FP.sw=[0,1,2].map(i=>glyphPlane(.4,.4,[-13.2,-12,-10.8][i],1.55,41.17,Math.PI,(g,w,hh,st)=>{g.fillStyle='#14110e';g.fillRect(0,0,w,hh);drawGlyph(g,WORLD.FILM_SEQ[i],w/2,hh/2,70,st?'#fff2c0':'#6a5a40');}));
FP.win=glyphPlane(.8,1,7.8,1.7,39.4,-Math.PI/2,(g,w,hh)=>{g.fillStyle='#0a0c10';g.fillRect(0,0,w,hh);drawShape(g,WORLD.CORRECT_SHAPE,w/2,hh/2,90,'#e8dcb0','#2a2418');});
// timelines. DAN: [t,x,z,pose,yaw?]  pose w=walk i=idle s=sit h=hide
const DAN=[[0,0,19.2,'w'],[8,0,16,'w'],[13,0,13,'w'],[26,0,-2,'w'],[31,3.4,-2,'w'],[33,3.4,-2,'s',0],[70,3.4,-2,'s',0],[72,3.4,-2,'i',0],[76,0,-1,'w'],[84,0,13,'w'],[88,7.6,13.6,'w'],[90,7.6,13.6,'i',Math.PI],[95,7.6,13.6,'i',Math.PI],[98,3,13.5,'w'],[106,-7.2,13.8,'w'],[107,-7.2,13.8,'i',Math.PI],[136,-7.2,13.8,'i',Math.PI],[140,-8,14.6,'w'],[144,-8,17.3,'w'],[148,-13,17.4,'w'],[152,-13,21,'w'],[158,-13,25.4,'w'],[161,-10.5,25.4,'w'],[166,-6.9,27.2,'w'],[167,-6.9,27.2,'i',-Math.PI/2],[174,-6.9,27.2,'i',-Math.PI/2],[180,-8.3,23.6,'w'],[181,-8.3,23.6,'i',0],[192,-8.3,23.6,'i',0],[194,-10.4,25.4,'w'],[198,-12.8,26.5,'w'],[204,-12.3,30.2,'w'],[205,-12.3,30.2,'h',0],[221,-12.3,30.2,'h',0],[222,-12.3,30.2,'w'],[226,-13,36.8,'w'],[228,-12.6,38.6,'w'],[232,-12.6,40.2,'w'],[233,-12.6,40.2,'i',Math.PI],[241,-12.6,40.2,'i',Math.PI],[243,-9.5,39.4,'w'],[247,-7,39.4,'w'],[252,0,39.4,'w'],[253,0,39.4,'i',0],[257,0,39.4,'i',0],[259,6.5,39.4,'w'],[262,7.4,39.4,'i',-Math.PI/2],[263,7.4,39.4,'i',-Math.PI/2],[266,8.8,39.4,'w'],[270,9.8,39.4,'w']];
const CRE=[[0,0,0,0],[90,8,17.4,0],[91,8,17.4,1,0],[95.5,8,17.4,1,0],[96,8,17.4,0],[123,0,-11.5,0],[124,0,-11.5,1,Math.PI],[135,0,-11.5,1,Math.PI],[135.5,0,-11.5,0],[199,-13.2,36,0],[200,-13.2,35.5,1,0],[206,-13.2,32.5,1,0],[216,-13.2,32.5,1,0],[221,-13.2,26,1,0],[223,-13.2,24,0]];
const SHOTS=[
 [0,7,[0,1.7,20.8],[0,1.65,20.3],'D','D'],[7,14,[1.5,1.7,19.8],[.5,1.7,18.2],[-2.9,1.9,18.2],[-2.9,1.9,18.2]],
 [14,22,[0,2.3,14.4],[.6,2,13.4],'D','D'],[22,27,[0,2.6,9],[0,3,10.5],[-2.2,4.3,14.8],[-2.2,4.3,14.8]],
 [27,40,[.9,1.5,2],[.9,1.4,.2],'D','D'],[40,52,[3,1,-.95],[3.5,.9,-1.3],[3.72,.65,-2],[3.72,.65,-2]],
 [52,72,[0,2.6,-13.4],[.4,2.4,-12.6],[0,1.2,6],[3.8,1,-2]],[72,96,[5.5,1.7,11.8],[6.4,1.7,12.6],[8,1.5,15.2],[8,1.5,16]],
 [96,122,[-4,1.7,12.2],[-3.6,1.6,12.6],[-8,3.4,15],[-8,3.4,15]],[122,136,[0,3,13.6],[0,2.6,12.4],[0,1.4,-10],[0,1.4,-11]],
 [136,148,[-6.5,1.9,13.2],[-6.2,1.9,13],'D','D'],[148,160,[-9.5,1.9,16],[-12.4,1.8,16.2],'D','D'],
 [160,180,[-10.4,2,23],[-10,1.9,23.6],'D','D'],[180,194,[-6,1.7,24.2],[-6.4,1.7,24],[-8.2,1.65,22.5],[-8.2,1.65,22.5]],
 [194,222,[-12.1,2,22.4],[-12.3,1.9,23.4],[-13,1.2,29],[-13,1.2,31]],[222,236,[-9.4,2,37],[-10,2,38.4],'D','D'],
 [236,244,[-10,1.7,39.5],[-10.1,1.7,39.6],[-12,1.3,41.15],[-12,1.3,41.15]],[244,252,[-4,2.3,38.45],[-1.5,2.3,38.45],'D','D'],
 [252,258,[1.9,1.7,39.9],[1.4,1.7,39.9],[0,1.6,38.05],[0,1.6,38.05]],[258,262,[5.2,1.8,39.9],[6.2,1.8,39.9],[8,1.7,39.4],[8,1.7,39.4]],
 [262,271,[8.7,1.6,38.7],[9,1.6,38.9],[12,1.1,39.4],[12,1.1,39.4]]];
const FDOORS=[['ENT',6,16],['R',88,96.5],['L',132,146],['D1',148,162],['PRD',160,170],['CRD',224,236],['SV',241,250],['FD',261,272]];
const CAPS=[[0,5,'[quiet evening street]'],[6,13,'[a door opens]'],[22,27,'[a clock ticks]'],[34,60,'[the film hums softly]'],[85,95,'[a slow knocking]'],[96,99,'[metal scraping on metal]'],[100,121,'[an electric buzz stutters]'],[122,134,'[ALL SOUND STOPS]'],[134,137,'[a heavy thud]'],[150,157,'[footsteps echo in a narrow corridor]'],[198,222,'[a heartbeat. slow, heavy footsteps]'],[232,241,'[switches clunk]'],[243,251,'[footsteps on metal]'],[262,270,'[silence]']];
const FSUBS=[[0,3.5,'THE LAST SCREENING'],[90,95,'Wrong door.'],[122,134,'...'],[176,181,'Don\'t make a sound.'],[205,221,'Stay still. Stay quiet.'],[253,257,'Not that one.'],[262,269,'Please remain seated.']];
function ipol(a,b,k){return a+(b-a)*k;}
function trackAt(arr,t,st){
  let i=0;while(i<arr.length-1&&arr[i+1][0]<=t)i++;const a=arr[i],b=arr[Math.min(arr.length-1,i+1)];
  const k=b[0]>a[0]?clamp((t-a[0])/(b[0]-a[0]),0,1):0;
  const x=ipol(a[1],b[1],k),z=ipol(a[2],b[2],k);
  const dx=b[1]-a[1],dz=b[2]-a[2];
  let yaw=st.yaw;
  if(Math.hypot(dx,dz)>.05&&k<1)yaw=Math.atan2(-dx,-dz);else if(b[4]!=null)yaw=b[4];else if(a[4]!=null)yaw=a[4];
  st.yaw=yaw;return {x,z,yaw,pose:a[3],vis:a[3],a,b};
}
const dst={yaw:Math.PI},cst={yaw:0};
const FS={last:-1,stepT:0,evt:{},sub:'',cap:'',sw:[0,0,0],glitch:0,lastRender:0,lastPos:null};
function drawFP(p,st){if(p.last===st)return;p.last=st;p.g.clearRect(0,0,p.c.width,p.c.height);p.draw(p.g,p.c.width,p.c.height,st);p.t.needsUpdate=true;}
function filmFrame(tf){
  // cameras
  let sh=SHOTS[SHOTS.length-1];for(const s of SHOTS)if(tf>=s[0]&&tf<s[1]){sh=s;break;}
  const k=clamp((tf-sh[0])/(sh[1]-sh[0]),0,1),e=k*k*(3-2*k)*.5+k*.5;
  const dp=trackAt(DAN,tf,dst);
  fcam.position.set(ipol(sh[2][0],sh[3][0],e),ipol(sh[2][1],sh[3][1],e),ipol(sh[2][2],sh[3][2],e));
  const dl=[dp.x,dp.pose==='h'?.8:dp.pose==='s'?.9:1.35,dp.z];
  const l0=sh[4]==='D'?dl:sh[4],l1=sh[5]==='D'?dl:sh[5];
  fcam.lookAt(ipol(l0[0],l1[0],e),ipol(l0[1],l1[1],e),ipol(l0[2],l1[2],e));
  return {dp,sh};
}
function filmPass(tf,dt,t){
  const {dp}=filmFrame(tf);
  // actors
  const dm=dp.pose;DANIEL.root.visible=true;DANIEL.root.position.set(dp.x,dm==='s'?.0:0,dp.z);DANIEL.root.rotation.y=dp.yaw;
  const spd=dm==='w'?3:0;poseAvatar(DANIEL,dm==='s'?3:dm==='h'?5:0,t,dt,spd,dp.x,dp.z,true);
  const cp=trackAt(CRE,tf,cst);FCRE.g.visible=cp.vis===1&&!!cp.a[3]&&cp.a[3]!==0||(cp.a[3]===1);
  FCRE.g.visible=cp.a[3]===1;FCRE.x=FCRE.tx=cp.x;FCRE.z=FCRE.tz=cp.z;FCRE.g.position.set(cp.x,0,cp.z);FCRE.g.rotation.y=cp.yaw;
  const cm=Math.hypot(cp.b[1]-cp.a[1],cp.b[2]-cp.a[2])>.05&&cp.a[3]===1;FCRE.ph+=cm?dt*4:0;const sn=Math.sin(FCRE.ph);FCRE.legs[0].rotation.x=cm?sn*.6:0;FCRE.legs[1].rotation.x=cm?-sn*.6:0;FCRE.head.rotation.y=cp.a[3]===1&&tf>207&&tf<216?Math.sin(tf*1.3)*.8:0;
  // props
  fprops.visible=true;
  FP.poster.m.visible=tf<20;FP.clock.m.visible=tf>=20&&tf<30;FP.arm.visible=tf>=36&&tf<60;
  const pat=WORLD.PAT_GOOD;let bit=0;
  if(tf>=98&&tf<121){const pass=Math.floor((tf-98)/11.4),w=(tf-98)-pass*11.4;if(w<10.8)bit=pat[Math.floor(w/.9)]==='1'?1:0;}
  FP.sign.color.setScalar(bit?1:.12);FP.sign.map&&0;
  const stp=tf<183?-1:tf<186?0:tf<189?1:tf<192?2:-1;drawFP(FP.panel,tf<180||tf>194?-2:stp);FP.panel.m.visible=tf>=180&&tf<194;
  FP.frame.m.visible=tf>=154&&tf<168;drawFP(FP.frame,1);
  for(let i=0;i<3;i++){const on=tf>=[232,235,238][i]?1:0;drawFP(FP.sw[i],on);FP.sw[i].m.visible=tf>=228&&tf<245;}
  FP.win.m.visible=tf>=256&&tf<264;drawFP(FP.win,1);FIG.root.visible=tf>=258;poseAvatar(FIG,3,t,dt,0,12,39.4,true);
  for(const p of[FP.poster,FP.clock])drawFP(p,1);
  fLamp.position.set(dp.x,2.4,dp.z);fLamp.intensity=26;
  fAmb.intensity=.55+(tf>192&&tf<222?-.25:0);
  // doors follow the film
  const saved=[];
  for(const id in LV.doors){let tgt=0;for(const d of FDOORS)if(d[0]===id&&tf>=d[1]&&tf<d[2])tgt=1;const D=LV.doors[id];const ang=smooth(0,1.6,tgt?Math.min(1.6,tf-FDOORS.find(d=>d[0]===id&&tf>=d[1]&&tf<d[2])[1]):0);
    for(const l of D.leaves){saved.push([l.p,l.p.rotation.y]);l.p.rotation.y=-l.dir*ang*1.5*(id==='ENT'?1:1);}}
  // render
  const vis=[LV.screen,LV.fscr,LV.wscr,beam,dustPts,LST.g,hz,cl];const pv=vis.map(o=>o.visible);
  for(const o of vis)o.visible=false;cl.visible=true;
  for(const id in R){R[id].tag.visible=false;R[id].mic3.visible=false;}
  assignPool(fcam.position.x,fcam.position.y,fcam.position.z);lightPool(0,t,true,1);hemi.intensity=.7;
  const oldFog=scene.fog.density;scene.fog.density=.006;
  renderer.shadowMap.autoUpdate=false;const rt0=renderer.getRenderTarget();
  renderer.setRenderTarget(filmRT);renderer.clear();renderer.render(scene,fcam);renderer.setRenderTarget(rt0);
  renderer.shadowMap.autoUpdate=true;scene.fog.density=oldFog;
  vis.forEach((o,i)=>{o.visible=pv[i];});fprops.visible=false;DANIEL.root.visible=false;FCRE.g.visible=false;fLamp.intensity=0;fAmb.intensity=0;
  saved.forEach(s=>{s[0].rotation.y=s[1];});
  return {bit,dp};
}
function filmAudio(tf,dt,info){
  if(!AC)return;
  const at=(a,b)=>tf>=a&&tf<b,once=(k,t0,fn)=>{if(tf>=t0&&tf<t0+1.2&&!FS.evt[k]){FS.evt[k]=1;fn();}};
  const silent=at(122,134);
  filmBus.gain.setTargetAtTime(silent?.04:1,AC.currentTime,silent?.05:.15);
  const sx=0,sz=-14.4;
  const dp=info.dp;
  if(dp.pose==='w'&&Math.hypot(dp.b[1]-dp.a[1],dp.b[2]-dp.a[2])>.05){FS.stepT-=dt;if(FS.stepT<=0){FS.stepT=.5;snd(sx,sz,{noise:1,lp:520,dur:.1,vol:.16,bus:filmBus,ref:6});}}
  once('open',88,()=>sfx('door-open',sx,sz,.8,{bus:filmBus,ref:6}));once('knock',85,()=>{sfx('knock',sx,sz,.7,{bus:filmBus,ref:6});setTimeout(()=>sfx('knock',sx,sz,.7,{bus:filmBus,ref:6}),700);});
  once('hit1',91,()=>sfx('hit',sx,sz,.6,{bus:filmBus,ref:6}));once('slam',96,()=>sfx('slam',sx,sz,.8,{bus:filmBus,ref:6}));
  once('scr',97,()=>sfx('scrape',sx,sz,1,{bus:filmBus,ref:6}));
  if(at(98,121)&&info.bit&&!FS.bitOn){FS.bitOn=1;snd(sx,sz,{wave:'square',f:120,dur:.22,vol:.1,lp:600,bus:filmBus,ref:6});}else if(!info.bit)FS.bitOn=0;
  once('thud',134,()=>sfx('hit',sx,sz,1,{bus:filmBus,ref:6}));
  if(at(205,221)){FS.hbT=(FS.hbT||0)-dt;if(FS.hbT<=0){FS.hbT=.85;sfx('hit',sx,sz,.35,{bus:filmBus,ref:6});setTimeout(()=>sfx('hit',sx,sz,.25,{bus:filmBus,ref:6}),230);}}
  if(at(200,223)){FS.cT=(FS.cT||0)-dt;if(FS.cT<=0){FS.cT=.9;snd(sx,sz,{wave:'sine',f:70,f2:40,dur:.4,vol:.5,bus:filmBus,ref:6});}}
  for(let i=0;i<3;i++)once('sw'+i,[232,235,238][i],()=>sfx('switch',sx,sz,1,{bus:filmBus,ref:6}));
  once('sv',241,()=>sfx('machinery',sx,sz,.7,{bus:filmBus,ref:6}));once('fd',261,()=>sfx('machinery',sx,sz,.9,{bus:filmBus,ref:6}));
  if(at(0,3)&&!FS.evt.t0){FS.evt.t0=1;snd(sx,sz,{wave:'sawtooth',f:60,f2:55,dur:3,vol:.25,lp:300,bus:filmBus,ref:6});}
}
function filmOverlay(tf){
  // title card and burned in subtitles are drawn on the overlay canvas
  const g=ovG,w=ovC.width,hh=ovC.height;let key='';
  let sub='';for(const s of FSUBS)if(tf>=s[0]&&tf<s[1])sub=s[2];
  const title=tf<3.5?Math.min(1,tf/.8)*(tf>2.8?(3.5-tf)/.7:1):0;
  key=sub+'|'+title.toFixed(2);if(key===FS.ovKey)return;FS.ovKey=key;
  g.clearRect(0,0,w,hh);
  if(title>0){g.fillStyle='rgba(0,0,0,'+(.85*title)+')';g.fillRect(0,0,w,hh);g.fillStyle='rgba(230,215,185,'+title+')';g.font='bold 40px Georgia';g.textAlign='center';g.fillText('THE LAST SCREENING',w/2,hh/2+10);}
  if(sub&&tf>=3.5){g.fillStyle='rgba(0,0,0,.55)';g.fillRect(w/2-150,hh-40,300,24);g.fillStyle='#e8e4d8';g.font='16px Georgia';g.textAlign='center';g.fillText(sub,w/2,hh-23);}
  ovTex.needsUpdate=true;
}
// pre-show card and the idle screen
function cardOverlay(lines,col){const g=ovG,w=ovC.width,hh=ovC.height,key=lines.join('|')+col;if(FS.cardKey===key)return;FS.cardKey=key;FS.ovKey=null;g.clearRect(0,0,w,hh);
  const gr=g.createRadialGradient(w/2,hh/2,10,w/2,hh/2,w*.6);gr.addColorStop(0,'#5a2a30');gr.addColorStop(1,'#14080a');g.fillStyle=gr;g.fillRect(0,0,w,hh);
  g.strokeStyle='#d8b878';g.lineWidth=4;g.strokeRect(10,10,w-20,hh-20);g.lineWidth=1.5;g.strokeRect(18,18,w-36,hh-36);
  g.fillStyle=col||'#f0dcb0';g.textAlign='center';lines.forEach((l,i)=>{g.font=(i?'22px':'bold 40px')+' Georgia';g.fillText(l,w/2,hh/2-(lines.length-1)*18+i*40);});ovTex.needsUpdate=true;}
let filmClockOff=0;const serverNow=()=>Date.now()+filmClockOff;

/* ------------------------------ state -------------------------------- */
let ws=null,myId=null,hostId=null,phase='menu',roomCode='',cfg={mode:'standard',diff:'normal',hearVoice:false,seed:null},ICE=[{urls:['stun:stun.l.google.com:19302']}];
let doors={},lockM={},sealM={},curV=WORLD.variant(1),seedNow=0,phStart=0,phLen=0,decayNow=0,dimNow=1,annDone=false;
const R={},order=[];
const P={x:0,z:17.6,yaw:0,pitch:0,hidden:false,dead:false,sat:false,a:0,crouch:false,spd:0,interactT:0,eye:1.62,bobT:0,fl:false,cans:3,view:S.view||'fp'};
let paused=false,locked=false,chatOpen=false,histOpen=false,specId=null,lastChatT=-1e9,overT=0,replayT0=0;
const keys={};
fetch('/api/ice').then(r=>r.json()).then(j=>{if(Array.isArray(j))ICE=j;}).catch(()=>{});
const phaseT=()=>(serverNow()-phStart)/1000;

function addPlayer(info){
  if(R[info.id]){Object.assign(R[info.id],info);return R[info.id];}
  const r=Object.assign({},info,{av:buildAvatar(info.look),tag:null,mic3:micSprite(),pos:new THREE.Vector3(),yaw:0,pitch:0,tyaw:0,a:0,spd:0,tx:0,tz:0,self:info.id===myId,muted:false,f:0});
  r.tag=tagSprite(info.name);r.av.root.add(r.tag);r.tag.position.y=2.05;r.av.root.add(r.mic3);r.mic3.position.y=2.4;
  scene.add(r.av.root);R[info.id]=r;order.push(info.id);return r;
}
function refreshTag(r){r.av.root.remove(r.tag);r.tag.material.map.dispose();r.tag=tagSprite(r.name+(phase==='lobby'&&r.ready?'  [READY]':''));r.tag.position.y=2.05;r.av.root.add(r.tag);}
function rebuildAvatar(r){const p=r.av.root.position.clone(),ry=r.av.root.rotation.y;scene.remove(r.av.root);r.av.root.traverse(o=>{if(o.geometry)o.geometry.dispose();});r.av=buildAvatar(r.look);r.av.root.position.copy(p);r.av.root.rotation.y=ry;r.av.root.add(r.tag);r.av.root.add(r.mic3);scene.add(r.av.root);}
function removePlayer(id){const r=R[id];if(!r)return;scene.remove(r.av.root);r.av.root.traverse(o=>{if(o.geometry)o.geometry.dispose();});delete R[id];const i=order.indexOf(id);if(i>=0)order.splice(i,1);closePeer(id);}
function clearPlayers(){for(const id of Object.keys(R))removePlayer(id);}

/* ------------------------------ subtitles, speech, captions ---------- */
let subT=0,capT=0,voiceOk=true;
function sub(text,secs){const e=$('#sub');if(!text||!S.subs){e.textContent='';e.style.opacity=0;e.style.display='none';subT=0;return;}e.style.display='';e.textContent=text;e.style.opacity=1;e.style.fontSize=S.subSize+'px';e.style.background=S.subBg?'rgba(0,0,0,.6)':'transparent';subT=secs||3;}
function caption(text){if(!S.caps)return;const e=$('#caps');e.textContent=text;e.style.opacity=1;capT=2.6;}
function speak(text){
  sub('Announcer: '+text,5);
  try{if(!window.speechSynthesis)return;const u=new SpeechSynthesisUtterance(text);u.rate=.82;u.pitch=.6;u.volume=Math.min(1,S.master);speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){}
}
const ANN_PRE=['Welcome. The feature presentation will begin shortly.','Please silence your phones, and remain seated.'];
let evFlickT=0,evDarkT=0,shakeT=0;
const EVF=buildListener();EVF.g.visible=false;let evFigT=0;

/* ------------------------------ networking --------------------------- */
function send(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o));}
function codeGen(){const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<5;i++)s+=a[rnd(a.length)];return s;}
function connect(code,create,pub){
  ensureAudio();clearPlayers();
  const u=(location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws?room='+code;
  ws=new WebSocket(u);const mine=ws;
  mine.onopen=()=>send({t:'hello',code,create:create?1:0,pub:pub?1:0,name:S.name,look:S.look});
  mine.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(x){return;}onMsg(m);};
  mine.onclose=()=>{if(ws!==mine)return;ws=null;if(phase!=='menu'&&phase!=='replay')toast('Disconnected from the lobby.');if(phase!=='menu'&&phase!=='replay')toMenu();};
}
function syncClock(now){const o=now-Date.now();filmClockOff=filmClockOff?filmClockOff*.8+o*.2:o;}
function applyDS(m){
  const old=Object.assign({},doors);doors=m.open||{};lockM=m.lock||{};sealM=m.seal||{};
  for(const k in doors){if(old[k]!==undefined&&old[k]!==doors[k]&&WORLD.doors[k]&&phase!=='film'){const d=WORLD.doors[k];sfx(doors[k]?'door-open':'door-close',d.x,d.z,1);
    const dd=Math.hypot(d.x-P.x,d.z-P.z);if(dd>3&&dd<22)caption(doors[k]?'[a door creaks open]':'[a door shuts]');}}
  if(lockM.FD===0&&!LV.leverOn){LV.leverOn=true;LV.lever.rotation.x=.6;}
  if(lockM.FD===1&&LV.leverOn){LV.leverOn=false;LV.lever.rotation.x=-.6;}
}
function onMsg(m){
  switch(m.t){
  case 'err':toast(m.m);break;
  case 'welcome':
    myId=m.id;hostId=m.host;roomCode=m.code;cfg=m.cfg;syncClock(m.now);applyDS(m.ds);phase='lobby';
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
  case 'phase':onPhase(m);break;
  case 'st':onState(m);break;
  case 'chat':addChat({n:m.n,m:m.m,ts:m.ts,sc:m.sc});break;
  case 'sys':addChat({n:'',m:m.m,ts:m.ts,sc:'sys'});break;
  case 'sig':onSignal(m.from,m.d);break;
  case 'ds':applyDS(m);break;
  case 'ann':{annDone=true;speak(ANN_PRE[0]+' '+ANN_PRE[1]);break;}
  case 'hid':{const r=R[m.id];if(r)r.hidden=m.h;if(m.id===myId){P.hidden=m.h;if(!m.h){P.x=m.x;P.z=m.z;}}break;}
  case 'dead':{const r=R[m.id];if(r){r.dead=true;}sfx('hit',m.x,m.z,1);if(m.id===myId){P.dead=true;P.hidden=false;$('#deadov').classList.add('on');specId=null;}renderRoster();break;}
  case 'corr':P.x=m.x;P.z=m.z;break;
  case 'read':onRead(m);break;
  case 'peek':peekView(m);break;
  case 'puz':onPuz(m);break;
  case 'opt':toast('Something shifts behind the walls ('+m.n+'/4)');break;
  case 'cans':P.cans=m.n;$('#cans').textContent='CANS '+m.n;break;
  case 'thr':throwVis(m);break;
  case 'ev':onEv(m);break;
  case 'ending':startEnding(m);break;
  case 'over':endGame(m);break;
  }
}
function setPlayers(arr,sat){
  for(const s of arr){const r=R[s.id];if(!r)continue;r.dead=false;r.hidden=false;r.ready=false;r.tx=s.x;r.tz=s.z;r.av.root.position.set(s.x,0,s.z);r.yaw=r.tyaw=s.yaw;r.sat=!!sat;
    if(s.id===myId){P.x=s.x;P.z=s.z;P.sat=!!sat;P.dead=false;P.hidden=false;}}
}
function onPhase(m){
  syncClock(m.now);cfg=m.cfg||cfg;phStart=m.start;phLen=m.len||0;
  if(m.ds)applyDS(m.ds);
  const prev=phase;phase=m.phase;paused=false;
  if(m.phase==='pre'){
    seedNow=m.seed;curV=WORLD.variant(seedNow);buildVariant(curV);resetSwitches();annDone=false;
    P.yaw=0;P.pitch=0;P.crouch=false;P.spd=0;P.cans=3;P.fl=false;LST.g.visible=false;$('#cans').textContent='';
    setPlayers(m.spawns,false);startPlayUI();
    addChat({n:'',m:'Take your seats before the film starts. T: chat, V: change view, E: interact.',ts:Date.now(),sc:'sys'});
  }else if(m.phase==='film'){
    setPlayers(m.seats,true);P.yaw=0;P.pitch=-.05;sub('',0);
    addChat({n:'',m:'Watch the film. Everything in it matters.',ts:Date.now(),sc:'sys'});
  }else if(m.phase==='trans'){
    S.seen=true;save();FS.tr={};
  }else if(m.phase==='game'){
    setPlayers(m.spawns,false);P.yaw=0;P.pitch=0;P.cans=3;$('#cans').textContent='CANS 3';fx.uniforms.fade.value=1;fx.uniforms.fadeCol.value.set(0,0,0);
    for(const id in R)refreshTag(R[id]);
    $('#deadov').classList.remove('on');startPlayUI();
    sub('',0);addChat({n:'',m:'F: flashlight. G: throw a can. Shift: run (loud). C: crouch (quiet). The Listener hears everything.',ts:Date.now(),sc:'sys'});
  }
  renderRoster();
}
function startPlayUI(){
  for(const id in R){R[id].av.head.visible=true;refreshTag(R[id]);}
  stageDecor(false);showScreen(null);$('#hud').classList.add('on');
  $('#hud').querySelectorAll('#dot,#hint,#mic,#vig').forEach(e=>e.style.display='');
  try{const pr=canvas.requestPointerLock();if(pr&&pr.catch)pr.catch(()=>{});}catch(e){}
}
function onState(m){
  syncClock(m.now);
  for(const e of m.p){const r=R[e[0]];if(!r)continue;
    if(r.self)continue;
    r.tx=e[1];r.tz=e[2];r.tyaw=e[3];r.pitch=e[4];r.a=e[5]===6?3:e[5];r.hidden=e[5]===5;r.sat=e[5]===6;r.f=e[6];}
  if(m.L){LST.tx=m.L.x;LST.tz=m.L.z;LST.tyaw=m.L.yaw;LST.thy=m.L.hy;if(!LST.g.visible){LST.x=m.L.x;LST.z=m.L.z;LST.yaw=m.L.yaw;LST.hy=m.L.hy;LST.g.visible=true;}LST.s=m.L.s;}
  else LST.g.visible=false;
}
function toMenu(){
  if(ws){const w=ws;ws=null;w.close();}
  closeAllPeers();clearPlayers();phase='menu';myId=null;LST.g.visible=false;stopCine();
  document.exitPointerLock&&document.exitPointerLock();$('#hud').classList.remove('on');showScreen('menu');refreshMenuBtns();
}
function endGame(m){
  phase='lobby';for(const p of m.players){const r=R[p.id];if(r){r.ready=false;r.dead=false;r.hidden=false;r.sat=false;}}
  P.dead=false;P.hidden=false;P.sat=false;$('#deadov').classList.remove('on');LST.g.visible=false;stopCine();
  document.exitPointerLock&&document.exitPointerLock();
  const st=m.stats||{},E={A:'ENDING A: ESCAPE',B:'ENDING B: THE WRONG SCREENING',C:'ENDING C: THE EXTRA SCENE',X:'THE SCREENING IS OVER'};
  $('#overT').textContent=E[m.e]||E.X;$('#overM').textContent=m.reason||'';
  const mm=Math.floor((st.time||0)/60),ss=String((st.time||0)%60).padStart(2,'0');
  $('#overS').innerHTML='';for(const [k,v] of [['Time in the dark',mm+':'+ss],['Times caught',st.deaths||0],['Wrong switches',st.wrongSw||0],['Wrong windows',st.wrongWin||0],['Hidden clues found',(st.opt||0)+' / 4'],['Seed',st.seed||0]])$('#overS').append(h('div',{class:'row'},h('label',null,k),h('b',null,String(v))));
  showScreen('over');$('#hud').classList.remove('on');overT=14;S.seen=true;save();
}
$('#bOverBack').addEventListener('click',()=>{overT=.01;});

/* ------------------------------ interaction -------------------------- */
function nearest(){
  if(P.dead||P.sat)return null;
  if(P.hidden)return {id:'hide',nm:'leave hiding spot',d:0};
  let best=null,bd=1e9;
  if(phase==='game'){
    for(const it of WORLD.inter(curV)){
      if(it.k==='reel'&&lockM.XP)continue;
      const d=Math.hypot(P.x-it.x,P.z-it.z);if(d>it.r||d>=bd)continue;
      bd=d;best={id:it.id,nm:it.nm,d};
    }
  }
  for(const id in WORLD.doors){const d=WORLD.doors[id];if(sealM[id])continue;const dd=Math.hypot(P.x-d.x,P.z-d.z);if(dd>Math.max(2.3,d.w*.9+.6)||dd>=bd+.2)continue;bd=dd;best={id,nm:(doors[id]?'close':'open')+' door'+(lockM[id]&&phase==='game'?' (locked)':''),d:dd};}
  if(!best&&WORLD.nearSeat(P.x,P.z,1.3)&&WORLD.roomAt(P.x,P.z)==='AUD'&&phase==='game')best={id:'hide',nm:'duck behind the seats',d:1};
  return best;
}
function interact(){
  const n=nearest();if(!n)return;
  P.interactT=.5;send({t:'use',id:n.id});
}
const CARD_TXT={
  NOTE:['A torn note','DON\'T MAKE A SOUND.\nIT HEARS EVERYTHING.\nIT FINDS YOU BY WHAT YOU LEAVE BEHIND.\nHIDE. WAIT. WATCH THE FILM AGAIN IN YOUR HEAD.'],
  ARM:['Carved into the armrest','A shaky hand carved four letters here:\nR E M A I N.\nThe wood is still pale underneath.'],
  LEVER:['The lever','It will not move. Something has to be solved first.'],
  LOCKED_PRE:['','The doors are closed. Please take your seats.'],
};
function glyphCard(g,idx){const c=h('canvas',{width:120,height:120});const x=c.getContext('2d');x.fillStyle='#120e0c';x.fillRect(0,0,120,120);drawGlyph(x,idx,60,60,38,'#e8d8a8');return c;}
function onRead(m){
  const id=m.id;
  if(id.indexOf('LOCKED_')===0){if(id==='LOCKED_PRE')toast('The doors are closed. Please take your seats.');else{toast('It is locked.');sfx('rattle',P.x,P.z,.5);}return;}
  const body=$('#cardBody');body.innerHTML='';let title='',txt='',extra=null;
  if(CARD_TXT[id]){title=CARD_TXT[id][0];txt=CARD_TXT[id][1];}
  else if(id==='PANEL'){title='A panel of marks';txt='Six symbols, scratched into the metal.';extra=h('div',{class:'glyphs'},curV.tiles.map(i=>glyphCard(null,i)));}
  else if(id.indexOf('PO')===0){const n=+id.slice(2);title='A film poster';txt='FEATURE No. '+curV.posters[n]+(m.ok?'\nThe number looks familiar. You saw it earlier, up on the screen.':'');}
  else if(id.indexOf('CK')===0){const n=+id.slice(2);title='A wall clock';txt='The hands read '+curV.clocks[n]+'.'+(m.ok?'\nYou have seen this exact time before.':'');}
  else if(id.indexOf('FR_')===0){const d=id.slice(3);title='A mark above the door';txt=m.ok?'This one matches a mark from the film.':'A symbol is painted above the frame.';extra=h('div',{class:'glyphs'},[glyphCard(null,curV.frames[d])]);}
  else return;
  body.append(h('h2',null,title),h('div',{style:'white-space:pre-line;margin:8px 0'},txt));if(extra)body.append(extra);
  $('#card').classList.add('on');document.exitPointerLock&&document.exitPointerLock();
  if(m.ok&&(id.indexOf('PO')===0||id.indexOf('CK')===0||id.indexOf('FR_')===0||id==='ARM'))toast('A hidden clue clicks into place.');
}
$('#cardX').addEventListener('click',closeCard);
function closeCard(){$('#card').classList.remove('on');$('#peek').classList.remove('on');if(phase==='game'||phase==='pre')try{canvas.requestPointerLock();}catch(e){}}
function peekView(m){
  const c=$('#peekC'),g=c.getContext('2d'),w=c.width,hh=c.height;
  const shp=curV.win[m.i];
  g.fillStyle='#000';g.fillRect(0,0,w,hh);
  g.save();g.beginPath();g.translate(w/2,hh/2);
  const s=130;if(shp===0)g.arc(0,0,s,0,7);else if(shp===1)g.rect(-s,-s,s*2,s*2);else if(shp===2){g.moveTo(-s*.8,s);g.lineTo(-s*.8,-s*.2);g.arc(0,-s*.2,s*.8,Math.PI,0);g.lineTo(s*.8,s);}else if(shp===3){g.moveTo(0,-s);g.lineTo(s,0);g.lineTo(0,s);g.lineTo(-s,0);}else g.rect(-s*1.2,-s*.2,s*2.4,s*.4);
  g.closePath();g.clip();g.translate(-w/2,-hh/2);
  if(m.ok){const gr=g.createLinearGradient(0,0,0,hh);gr.addColorStop(0,'#ffe2a0');gr.addColorStop(1,'#a06030');g.fillStyle=gr;g.fillRect(0,0,w,hh);g.fillStyle='#4a2418';g.fillRect(w*.3,hh*.55,w*.4,hh*.12);g.fillStyle='#2a1410';g.beginPath();g.arc(w/2,hh*.45,26,0,7);g.fill();g.fillRect(w/2-18,hh*.5,36,70);}
  else{g.fillStyle='#07090c';g.fillRect(0,0,w,hh);const k=m.lvl||1;g.fillStyle='#c02030';for(let i=0;i<k*2;i++){g.beginPath();g.arc(w*.3+Math.random()*w*.4,hh*.3+Math.random()*hh*.4,3+k*2,0,7);g.fill();}g.fillStyle='rgba(255,255,255,.05)';for(let i=0;i<300;i++)g.fillRect(Math.random()*w,Math.random()*hh,2,2);}
  g.restore();
  $('#peekT').textContent=m.ok?'Warm light. A way out, you think.':(m.lvl>=3?'Something is looking back at you.':'Nothing good is through here.');
  $('#peek').classList.add('on');document.exitPointerLock&&document.exitPointerLock();
  if(m.ok)toast('The mechanism recognises the shape.');
}
function onPuz(m){
  if(m.k==='sw'){
    if(m.ok){setSwitchVisual(m.i,true);const s=curV.sw.indexOf(WORLD.FILM_SEQ[m.n-1]);sfx('switch',-12,41,1);caption('[a switch clunks]');}
    else{resetSwitches();sfx('alarm',-12,41,1);caption('[an alarm blares]');toast('Wrong order. The alarm echoes through the building.');}
  }else if(m.k==='mech'){sfx('machinery',8,39.4,1);toast('Something inside the door recognises the shape.');caption('[a heavy mechanism turns]');}
}
function throwVis(m){
  const g=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,.12,8),stdMat('#b0b4b8',.3,.8));g.position.set(m.x0,1.4,m.z0);scene.add(g);
  const t0=performance.now();const run=()=>{const k=(performance.now()-t0)/450;if(k>=1){scene.remove(g);sfx('throw',m.x1,m.z1,1);caption('[a can clatters in the distance]');return;}
    g.position.set(ipol(m.x0,m.x1,k),1.4+Math.sin(k*Math.PI)*1.2-k*1.3,ipol(m.z0,m.z1,k));g.rotation.x=k*14;requestAnimationFrame(run);};run();
}
function onEv(m){
  const near=Math.hypot(m.x-P.x,m.z-P.z);
  if(m.k==='flicker'){evFlickT=1.6;}
  else if(m.k==='blackout'){evDarkT=3.5;sfx('hit',P.x,P.z,.6);}
  else if(m.k==='creak'){sfx('creak',m.x,m.z,1);if(near<22)caption('[a floorboard creaks]');}
  else if(m.k==='bang'){sfx('bang',m.x,m.z,1);if(near<30)caption('[a loud bang]');}
  else if(m.k==='whisper'){sfx('whisper',m.x,m.z,1);caption('[a whisper]');}
  else if(m.k==='shadow'){EVF.g.position.set(m.x,0,m.z);EVF.g.rotation.y=Math.atan2(P.x-m.x,P.z-m.z)+Math.PI;EVF.g.visible=true;evFigT=.45;}
  else if(m.k==='mimic'){for(let i=0;i<4;i++)setTimeout(()=>footstep(m.x,m.z,.6),i*480);if(near<26)caption('[footsteps. they are not yours]');}
  else if(m.k==='ajar'&&m.d&&WORLD.doors[m.d]){sfx('creak',WORLD.doors[m.d].x,WORLD.doors[m.d].z,1);caption('[a door creaks]');}
}

/* ------------------------------ transition and endings --------------- */
const FSX={};
function transUpdate(dt,e){
  // e: seconds since the film ended (0 to 28). The building turns from the cinema you know into the one it was hiding.
  const blk=(a,b)=>e>=a&&e<b;
  let d=smooth(9,23,e);if(blk(12,13.2)||blk(16.4,17.4)||blk(20.5,21.6)||blk(23.2,24))d=Math.max(0,d-.2);
  decayNow=e>=24?1:d;
  dimNow=e<2?.1:blk(2,5)?(Math.random()<.5?.1:.5):e<9?.12:(blk(12,13.2)||blk(16.4,17.4)||blk(20.5,21.6)||blk(23.2,24))?.02:e<24?.5+d*.3:1;
  screenMat.uniforms.mode.value=e<1.5?0:2;screenMat.uniforms.glitch.value=e<1.5?clamp(e/1.5,0,1):0;fx.uniforms.glitch.value=blk(2,10)?.4+Math.random()*.4:e>10&&e<24&&Math.random()<.04?.8:0;
  if(e>6&&!FSX.sp){FSX.sp=1;speak('Thank you for watching. Please remain seated.');}
  if(e>2&&!FSX.cut){FSX.cut=1;sfx('hit',0,-14,1);}
  if(e>10&&!FSX.rum){FSX.rum=1;sfx('machinery',0,0,1);sub('[the building groans]',3);}
  if(e>17&&!FSX.wh){FSX.wh=1;sfx('whisper',-2,0,1);sfx('whisper',3,6,1);}
  if(e>23.5&&!FSX.sir){FSX.sir=1;sfx('alarm',0,5,.8);}
  if(S.shake)shakeT=e>9?Math.max(shakeT,.012):0;
  if(ambG){ambG.gain.value=lerp(.004,.05,smooth(8,24,e));ambN.gain.value=lerp(.004,.025,smooth(8,24,e));ambLP.frequency.value=lerp(120,200,decayNow);}
}
let cineT=0,cineE=null,cineLines=[];
const CINE={
 A:{len:54,bg:'radial-gradient(ellipse at center,#fff6e0,#d8c090)',col:'#2a1e10',lines:[[1,'The door opens onto the lobby.'],[9,'It is clean. It is warm. It smells like popcorn.'],[18,'Nobody is behind the counter.'],[27,'The posters are the same posters.'],[36,'The screen in the auditorium is already playing.'],[45,'Please remain seated.']]},
 B:{len:40,bg:'radial-gradient(ellipse at center,#2a0408,#000)',col:'#e0c0b8',lines:[[1,'The room is the right shape.'],[9,'The seats are the right seats.'],[17,'It is the wrong film.'],[26,'The screen shows you. All of you. Sitting very still.'],[34,'Thank you for watching.']]},
 C:{len:74,bg:'linear-gradient(180deg,#07080c,#000)',col:'#d8d4c8',lines:[[1,'EXTRA SCENE'],[8,'The reel was not meant to be played.'],[17,'It shows the cinema, a long time ago.'],[27,'A full house. A bright screen. Everyone laughing.'],[38,'Then the film ends, and nobody gets up.'],[49,'They are still in their seats.'],[60,'They are watching you leave.'],[68,'Thank you for attending.']]},
};
function startEnding(m){
  phase='end';phStart=m.start;phLen=m.len;syncClock(m.now);cineE=m.e;cineT=0;
  const c=CINE[m.e]||CINE.A;$('#cine').style.background=c.bg;$('#cine').style.color=c.col;$('#cineT').textContent='';$('#cine').classList.add('on');
  cineLines=c.lines.slice();document.exitPointerLock&&document.exitPointerLock();$('#hud').classList.remove('on');
  if(m.e==='A'){speak('Thank you for attending.');sfx('door-open',0,15,1);}
  if(m.e==='B'){sfx('machinery',0,0,1);}
  if(m.e==='C'&&LV.reel)sfx('machinery',-2.8,25.4,1);
  S.seen=true;save();
}
function cineUpdate(dt){
  if(!cineE)return;cineT+=dt;
  while(cineLines.length&&cineT>=cineLines[0][0]){const l=cineLines.shift();$('#cineT').textContent=l[1];$('#cineT').style.opacity=1;if(S.subs)sub('',0);if(cineE!=='A')sfx('whisper',0,0,.6);}
  const c=CINE[cineE];if(c){const tail=c.len-cineT;$('#cine').style.opacity=tail<2?Math.max(0,tail/2):cineT<1.2?cineT/1.2:1;}
}
function stopCine(){cineE=null;$('#cine').classList.remove('on');$('#cine').style.opacity=1;}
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


/* ------------------------------ touch controls ----------------------- */
if(S.touch==null)S.touch=!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches);
function refreshCtl(){const b=$('#bCtl');if(b)b.querySelector('span').textContent=S.touch?'CONTROLS: TOUCH':'CONTROLS: KEYBOARD';}
const TCH={joy:null,look:null,jx:0,jy:0};
function tkey(c,v){keys[c]=v;}
function setJoy(dx,dy){
  const m=Math.hypot(dx,dy),mx=56,k=m>mx?mx/m:1;dx*=k;dy*=k;
  $('#joyK').style.transform='translate('+dx+'px,'+dy+'px)';
  const nx=dx/mx,ny=dy/mx;
  tkey('KeyW',ny<-.3);tkey('KeyS',ny>.3);tkey('KeyA',nx<-.3);tkey('KeyD',nx>.3);tkey('ShiftLeft',ny<-.92);
}
function clearJoy(){$('#joyK').style.transform='';for(const c of['KeyW','KeyS','KeyA','KeyD','ShiftLeft'])keys[c]=false;}
{
  const joy=$('#joy'),look=$('#tlook');let jo=null;
  joy.addEventListener('pointerdown',e=>{e.preventDefault();TCH.joy=e.pointerId;const r=joy.getBoundingClientRect();jo=[r.left+r.width/2,r.top+r.height/2];setJoy(e.clientX-jo[0],e.clientY-jo[1]);joy.setPointerCapture(e.pointerId);});
  joy.addEventListener('pointermove',e=>{if(e.pointerId===TCH.joy&&jo)setJoy(e.clientX-jo[0],e.clientY-jo[1]);});
  const jend=e=>{if(e.pointerId===TCH.joy){TCH.joy=null;clearJoy();}};joy.addEventListener('pointerup',jend);joy.addEventListener('pointercancel',jend);
  let lx=0,ly=0;
  look.addEventListener('pointerdown',e=>{e.preventDefault();TCH.look=e.pointerId;lx=e.clientX;ly=e.clientY;look.setPointerCapture(e.pointerId);});
  look.addEventListener('pointermove',e=>{if(e.pointerId!==TCH.look||chatOpen||paused)return;P.yaw-=(e.clientX-lx)*.005*S.sens;P.pitch=clamp(P.pitch-(e.clientY-ly)*.005*S.sens,-1.45,1.45);lx=e.clientX;ly=e.clientY;});
  const lend=e=>{if(e.pointerId===TCH.look)TCH.look=null;};look.addEventListener('pointerup',lend);look.addEventListener('pointercancel',lend);
  const btn=(id,fn,up)=>{const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();b.classList.add('dn');fn();});const u=()=>{b.classList.remove('dn');if(up)up();};b.addEventListener('pointerup',u);b.addEventListener('pointercancel',u);b.addEventListener('pointerleave',u);};
  btn('#tE',()=>{if(phase==='pre'||phase==='game')interact();});
  btn('#tF',()=>{if(phase==='game'&&!P.dead){P.fl=!P.fl;sfx('click',P.x,P.z,1);}});
  btn('#tG',()=>{if(phase==='game'&&!P.dead)send({t:'throw',yaw:P.yaw});});
  btn('#tC',()=>{keys.KeyC=!keys.KeyC;$('#tC').classList.toggle('on',!!keys.KeyC);});
  btn('#tV',()=>{const i=(VIEWS.indexOf(P.view)+1)%3;P.view=S.view=VIEWS[i];save();toast(VIEWN[P.view]);});
  btn('#tT',()=>{openChat();});
  btn('#tM',()=>{Voice.ptt=true;if(!Voice.on)voiceEnable();},()=>{Voice.ptt=false;});
  btn('#tP',()=>{if(phase==='replay'){exitReplay();return;}paused=true;showScreen('pause');});
}
function touchShow(){
  const on=S.touch&&(phase==='pre'||phase==='film'||phase==='trans'||phase==='game'||phase==='replay')&&!paused&&!$('#card').classList.contains('on')&&!$('#peek').classList.contains('on');
  $('#touch').style.display=on?'block':'none';
  $('#touch').classList.toggle('replay',phase==='replay');
}
$('#bCtl').onclick=()=>{S.touch=!S.touch;save();refreshCtl();toast(S.touch?'Touch controls on: joystick, drag to look, buttons on screen.':'Keyboard and mouse controls on.');};
refreshCtl();

/* ------------------------------ UI ----------------------------------- */
function stageDecor(){}
function showScreen(id){document.querySelectorAll('.scr').forEach(s=>s.classList.toggle('on',s.id===id));}
function lookEditor(){
  const box=$('#look');box.innerHTML='';
  const apply=()=>{save();const r=R[myId];if(r){r.look=Object.assign({},S.look);rebuildAvatar(r);}rebuildPreview();send({t:'look',look:S.look});lookEditor();};
  const sel=(label,key,names)=>{const s=h('select',{onchange:e=>{S.look[key]=+e.target.value;apply();}},names.map((n,i)=>h('option',{value:i},n)));s.value=S.look[key];box.append(h('div',{class:'row'},h('label',{style:'width:90px'},label),s));};
  const sw=(label,key,cols)=>{const d=h('div',{class:'row'},h('label',{style:'width:90px'},label));cols.forEach((c,i)=>d.append(h('span',{class:'sw'+(S.look[key]===i?' sel':''),style:'background:'+c,onclick:()=>{S.look[key]=i;apply();}})));box.append(d);};
  sw('Skin','skin',SKIN);sel('Hair','hair',HAIRN);sw('Hair color','hairC',HAIRC);sel('Outfit','outfit',OUTN);sw('Outfit color','outC',OUTC);sel('Pants','pants',PANN);sel('Accessory','acc',ACCN);
  box.append(h('div',{class:'row'},h('button',{onclick:()=>{S.look={skin:rnd(6),hair:rnd(6),hairC:rnd(8),outfit:rnd(5),outC:rnd(8),pants:rnd(4),acc:rnd(5)};apply();}},'Randomize')));
}
function renderRoster(){
  const fill=(box,withMute)=>{
    box.innerHTML='';
    for(const id of order){const r=R[id];if(!r)continue;
      const row=h('div',{class:'pfrow'});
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
  if(document.activeElement!==$('#cfgSeed'))$('#cfgSeed').value=cfg.seed==null?'':cfg.seed;
  for(const id of['#cfgMode','#cfgDiff','#cfgVoice','#cfgSeed'])$(id).disabled=!host;
  $('#cfgNote').textContent=host?'You are the host. Leave the seed empty for a random layout.':'Only the host can change these.';
  $('#bReady').style.display=host?'none':'';$('#bStart').style.display=host?'':'none';
  const me=R[myId];$('#bReady').textContent=me&&me.ready?'Not ready':'Ready';$('#bReady').className=me&&me.ready?'on':'';
  const others=order.filter(i=>i!==myId).map(i=>R[i]);
  $('#bStart').disabled=!others.every(r=>r&&r.ready);
  $('#pttName').textContent=keyName(S.ptt);
  renderRoster();
}
function enterLobby(){lookEditor();rebuildPreview();$('#lbName').value=S.name;updateLobbyUI();refreshMicUI();layoutLobby();for(const id in R)R[id].av.head.visible=true;$('#hud').classList.add('on');$('#hud').querySelectorAll('#dot,#hint,#mic,#vig').forEach(e=>e.style.display=e.id==='mic'?'':'none');}
function layoutLobby(){
  const n=order.length;
  order.forEach((id,i)=>{const r=R[id];r.av.root.position.set((i-(n-1)/2)*1.5,.25,-13.7);r.av.root.rotation.y=Math.PI;r.av.pose.cr=0;});
}
function refreshMenuBtns(){const b=$('#bFilm');if(b)b.style.display=S.seen?'':'none';}
function menuFx(){
  const lines=['Please remain seated.','The exits are on your left.','It hears what you leave behind.','Do not leave your seat.','Thank you for attending.','Please remain seated until the film has completely finished.'];
  const el=$('#annc');let i=0;
  const show=()=>{el.style.opacity=0;setTimeout(()=>{el.textContent='"'+lines[i++%lines.length]+'"';el.style.opacity=1;},900);};
  show();setInterval(show,5200);
  const tick=f=>{if(!AC||!master)return;const o=AC.createOscillator(),g=AC.createGain();o.type='square';o.frequency.value=f;g.gain.value=.018;g.gain.exponentialRampToValueAtTime(.0001,AC.currentTime+.09);o.connect(g);g.connect(master);o.start();o.stop(AC.currentTime+.1);};
  document.querySelectorAll('.mnu button').forEach(b=>{b.addEventListener('mouseenter',()=>tick(180));b.addEventListener('click',()=>tick(90));});
  addEventListener('pointerdown',()=>{try{ensureAudio();}catch(e){}},{once:true});
}
const SPEC=[['Master volume','master','range',0,1,.01],['Voice volume','voice','range',0,2,.01],['Microphone mode','micMode','select',[['ptt','Push to talk'],['vad','Voice activation'],['off','Off']]],['Voice activation sensitivity','vad','range',.005,.2,.005],['Push-to-talk key','ptt','key'],['Microphone','mic','dev','audioinput'],['Speakers','spk','dev','audiooutput'],
 ['Camera view','view','select',[['fp','First person'],['tp','Third person'],['sp','Second person (facing you)']]],['Mouse sensitivity','sens','range',.2,3,.05],['Field of view','fov','range',60,110,1],['Brightness','bright','range',.6,1.8,.05],['Graphics quality','gfx','select',[['low','Low'],['high','High (SSAO)'],['ultra','Ultra (SSAO, 4K shadows, 2x res)']]],['Camera head bob','bob','check'],['Camera shake','shake','check'],['Reduce flashing lights','calm','check'],['Show name tags','tags','check'],
 ['Subtitles','subs','check'],['Subtitle size','subSize','range',14,36,1],['Subtitle background','subBg','check'],['Sound captions (door, steps...)','caps','check'],['Colour mode','colour','select',[['normal','Normal'],['protan','Protanopia'],['deutan','Deuteranopia'],['tritan','Tritanopia'],['mono','Monochrome']]],['Chat text size','chatSize','range',11,22,1],['Chat opacity','chatOp','range',.3,1,.05]];
let lastGfx='';
function applyGfx(){const g=S.gfx;if(lastGfx===g)return;lastGfx=g;ssao.enabled=g!=='low';ssao.kernelRadius=g==='ultra'?1.1:.7;const sz=g==='ultra'?4096:g==='low'?1024:2048;if(spot.shadow.mapSize.x!==sz){spot.shadow.mapSize.set(sz,sz);if(spot.shadow.map){spot.shadow.map.dispose();spot.shadow.map=null;}}bloom.strength=g==='low'?.3:.45;onResize();}
function applySettings(){
  applyGfx();
  if(master)master.gain.value=S.master;cam.fov=S.fov;cam.updateProjectionMatrix();renderer.toneMappingExposure=S.bright;
  P.view=S.view;canvas.style.filter=CBF[S.colour]||'none';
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
    for(const r of l)box.append(h('div',{class:'pfrow'},h('span',{class:'nm'},r.host+"'s lobby"),h('span',{class:'tag'},r.count+'/'+r.max),h('span',{class:'tag'},r.diff),h('button',{onclick:()=>joinCode(r.code)},'Join')));
  }catch(e){box.textContent='Could not load lobbies.';}
}
function createLobby(pub){S.name=($('#mpName').value||S.name).trim().slice(0,16)||S.name;save();phase='connecting';connect(codeGen(),true,pub);}
function joinCode(c){S.name=($('#mpName').value||S.name).trim().slice(0,16)||S.name;save();c=c.toUpperCase().replace(/[^A-Z0-9]/g,'');if(c.length<4){toast('Enter a lobby code.');return;}phase='connecting';connect(c,false,false);}
function startReplay(){ensureAudio();clearPlayers();phase='replay';replayT0=performance.now();showScreen(null);$('#hud').classList.add('on');$('#hud').querySelectorAll('#dot,#hint,#mic,#vig').forEach(e=>e.style.display='none');sub('Press Esc to leave the screening.',4);}
function exitReplay(){phase='menu';$('#hud').classList.remove('on');showScreen('menu');sub('',0);filmBus&&filmBus.gain.setTargetAtTime(1,AC.currentTime,.1);}
$('#bPlay').onclick=()=>{ensureAudio();phase='connecting';connect(codeGen(),true,false);};
$('#bFilm').onclick=startReplay;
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
$('#bLSet').onclick=()=>openSettings('lobby');$('#bLeave').onclick=toMenu;$('#bPLeave').onclick=toMenu;
$('#bCopy').onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(roomCode);toast('Code copied: '+roomCode);};
$('#bReady').onclick=()=>{const r=R[myId];send({t:'ready',r:!(r&&r.ready)});};
$('#bStart').onclick=()=>send({t:'start'});
$('#bMic').onclick=()=>{if(Voice.on)voiceDisable();else voiceEnable();};
$('#bMute').onclick=toggleMute;
$('#cfgMode').onchange=e=>send({t:'cfg',mode:e.target.value});
$('#cfgDiff').onchange=e=>send({t:'cfg',diff:e.target.value});
$('#cfgVoice').onchange=e=>send({t:'cfg',hearVoice:e.target.checked});
$('#cfgSeed').onchange=e=>send({t:'cfg',seed:e.target.value.trim()===''?null:e.target.value.trim()});
$('#lbName').onchange=e=>{S.name=e.target.value.trim().slice(0,16)||S.name;save();send({t:'name',name:S.name});};
$('#bResume').onclick=()=>{paused=false;showScreen(null);if(!S.touch)canvas.requestPointerLock();};
$('#bPSet').onclick=()=>openSettings('pause');
$('#deadov').addEventListener('click',()=>{specId=null;specNext=true;});
$('#prevBox').addEventListener('pointerdown',e=>{prevDrag=true;prevAuto=false;e.target.setPointerCapture&&e.target.setPointerCapture(e.pointerId);});
$('#prevBox').addEventListener('pointermove',e=>{if(prevDrag)prevYaw+=e.movementX*.012;});
addEventListener('pointerup',()=>{prevDrag=false;});
let specNext=false;

/* ------------------------------ input -------------------------------- */
const typing=e=>{const t=e.target;return t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT');};
const playing=()=>phase==='pre'||phase==='film'||phase==='trans'||phase==='game'||phase==='end';
addEventListener('keydown',e=>{
  if(typing(e))return;
  if(phase==='replay'){if(e.code==='Escape')exitReplay();return;}
  if($('#card').classList.contains('on')||$('#peek').classList.contains('on')){if(e.code==='Escape'||e.code==='KeyE'||e.code==='Enter'){e.preventDefault();closeCard();}return;}
  if(phase==='pre'||phase==='film'||phase==='trans'||phase==='game'||phase==='lobby'){
    if(e.code==='KeyT'&&!chatOpen){e.preventDefault();openChat();return;}
    if(e.code==='Tab'&&phase!=='lobby'){e.preventDefault();$('#plist').classList.add('on');return;}
    if(e.code==='KeyH'&&!e.repeat){histOpen=!histOpen;renderChat();return;}
    if(e.code==='KeyM'&&!e.repeat){toggleMute();return;}
    if(e.code===S.ptt)Voice.ptt=true;
  }
  if(!playing()||chatOpen||paused)return;
  keys[e.code]=true;
  if(e.code==='KeyV'&&e.code!==S.ptt&&!e.repeat){const i=(VIEWS.indexOf(P.view)+1)%3;P.view=S.view=VIEWS[i];save();toast(VIEWN[P.view]);}
  if(e.code==='KeyE'&&!e.repeat)interact();
  if(e.code==='KeyF'&&!e.repeat&&phase==='game'&&!P.dead){P.fl=!P.fl;sfx('click',P.x,P.z,1);}
  if(e.code==='KeyG'&&!e.repeat&&phase==='game'&&!P.dead)send({t:'throw',yaw:P.yaw});
});
addEventListener('keyup',e=>{
  if(e.code==='Tab')$('#plist').classList.remove('on');
  if(e.code===S.ptt)Voice.ptt=false;
  keys[e.code]=false;
});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;Voice.ptt=false;});
document.addEventListener('pointerlockchange',()=>{
  locked=document.pointerLockElement===canvas;
  if(!locked&&!S.touch&&playing()&&phase!=='end'){
    if(chatOpen||performance.now()-chatClosedAt<300||$('#card').classList.contains('on')||$('#peek').classList.contains('on'))return;
    paused=true;for(const k in keys)keys[k]=false;showScreen('pause');
  }
});
document.addEventListener('mousemove',e=>{
  if(!locked||chatOpen)return;
  P.yaw-=e.movementX*.0022*S.sens;P.pitch=clamp(P.pitch-e.movementY*.0022*S.sens,-1.45,1.45);
});
canvas.addEventListener('click',()=>{if(playing()&&phase!=='end'&&!S.touch&&!locked&&!paused&&!chatOpen)canvas.requestPointerLock();});

/* ------------------------------ movement and camera ------------------ */
const clock=new THREE.Clock();let netT=0,hudT=0,t=0,lastDec=-1,lastDim=-1;
function localStep(dt){
  const can=(phase==='pre'||phase==='game')&&(locked||S.touch)&&!chatOpen&&!paused&&!P.dead&&!P.hidden&&!P.sat;
  const f=can?((keys.KeyW?1:0)-(keys.KeyS?1:0)):0,s=can?((keys.KeyD?1:0)-(keys.KeyA?1:0)):0;
  P.crouch=can&&!!keys.KeyC;
  const sprint=can&&keys.ShiftLeft&&f>0&&!P.crouch;
  const sp=P.crouch?1.5:sprint?5.6:3.2;
  let vx=0,vz=0;
  if(f||s){const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw),rx=Math.cos(P.yaw),rz=-Math.sin(P.yaw);vx=fx*f+rx*s;vz=fz*f+rz*s;const l=Math.hypot(vx,vz);vx/=l;vz/=l;}
  const nx=P.x+vx*sp*dt,nz=P.z+vz*sp*dt;
  if(WORLD.inside(nx,P.z,doors,.3))P.x=nx;
  if(WORLD.inside(P.x,nz,doors,.3))P.z=nz;
  const moved=Math.hypot(vx,vz)>0;
  P.spd=damp(P.spd,moved?sp:0,12,dt);
  P.interactT=Math.max(0,P.interactT-dt);
  P.a=P.sat?3:P.hidden?5:P.interactT>0&&!moved?4:P.crouch?3:moved?(sprint?2:1):0;
  P.eye=damp(P.eye,P.hidden?.85:P.sat?1.12:P.crouch?1.15:1.62,10,dt);
  if(S.bob&&moved)P.bobT+=dt*(sprint?11:7.5);
}
let camLook=new THREE.Vector3();
function updateCamera(dt){
  let x=P.x,z=P.z,yaw=P.yaw,pitch=P.pitch,eye=P.eye,view=P.view,seat=P.sat;
  if(P.dead){
    const alive=order.filter(i=>i!==myId&&R[i]&&!R[i].dead);
    if(specNext||!specId||!R[specId]||R[specId].dead){specId=alive.length?alive[(Math.max(0,alive.indexOf(specId))+(specNext?1:0))%alive.length]:null;specNext=false;}
    const r=R[specId];if(r){x=r.av.root.position.x;z=r.av.root.position.z;yaw=r.yaw;pitch=r.pitch;eye=r.a===3?1.15:1.62;}
  }
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  const bob=S.bob?Math.sin(P.bobT)*.035*(P.spd/3):0;
  const mine=R[myId];
  if(view==='fp'||phase==='replay'){
    cam.position.set(x+fx*.13,eye+bob,z+fz*.13);cam.rotation.set(pitch,yaw,S.bob?Math.cos(P.bobT*.5)*.004*(P.spd/3):0);
    if(mine)mine.av.head.visible=false;
  }else{
    const sgn=view==='tp'?-1:1,want=view==='tp'?2.7:2.3;let d=.3;
    const cp=Math.cos(pitch),sp=Math.sin(pitch);
    for(;d<=want;d+=.15){const px=x+sgn*fx*d,pz=z+sgn*fz*d;if(!WORLD.inside(px,pz,doors,.12)&&!WORLD.inside(px,pz,{},.0)){d-=.15;break;}}
    d=Math.max(.45,Math.min(d,want));
    const head=eye+.1;
    camLook.set(x,head-.1,z);
    cam.position.set(x+sgn*fx*d*cp,Math.max(.35,head+(view==='tp'?-sp*d*.8+.35:sp*d*.5)),z+sgn*fz*d*cp);
    cam.lookAt(camLook);
    if(mine)mine.av.head.visible=true;
  }
  if(shakeT>0&&S.shake){cam.position.x+=(Math.random()-.5)*shakeT;cam.position.y+=(Math.random()-.5)*shakeT;shakeT*=.96;if(shakeT<.0008)shakeT=0;}
}

/* ------------------------------ frame -------------------------------- */
const flash=new THREE.SpotLight(0xfff0d0,0,22,.5,.6,1.6);scene.add(flash,flash.target);
const FLR=[0,1].map(()=>{const l=new THREE.SpotLight(0xfff0d0,0,16,.45,.6,1.6);scene.add(l,l.target);return l;});
function setView(){
  const mode=phase;
  if(mode==='lobby'){decayNow=0;dimNow=.75;}
  else if(mode==='menu'||mode==='connecting'){decayNow=1;dimNow=1;}
  else if(mode==='pre'){decayNow=0;dimNow=1;}
  else if(mode==='film'||mode==='replay'){decayNow=0;dimNow=.1;}
  else if(mode==='trans'){transUpdate(0,phaseT());}
  else{decayNow=1;dimNow=1;}
}
function frame(){
  requestAnimationFrame(frame);
  const dt=Math.min(.05,clock.getDelta());t+=dt;
  fx.uniforms.time.value=t;beamMat.uniforms.t.value=t;screenMat.uniforms.time.value=t;
  setView();
  if(phase!=='trans'){fx.uniforms.glitch.value=0;fx.uniforms.fade.value=damp(fx.uniforms.fade.value,0,1.5,dt);}
  if(phase!=='trans'&&FSX.sp)for(const k in FSX)delete FSX[k];
  // screen content
  const tf=phase==='film'?phaseT():phase==='replay'?(performance.now()-replayT0)/1000:-1;
  if(phase==='replay'&&tf>272)exitReplay();
  if(tf>=0){
    screenMat.uniforms.mode.value=tf<271?0:3;screenMat.uniforms.glitch.value=0;
    if(t-FS.lastRender>1/24){const prev=FS.lastRender;FS.lastRender=t;FS.cardKey=null;const info=filmPass(tf,Math.min(.1,t-prev),t);filmOverlay(tf);filmAudio(tf,Math.min(.1,t-prev),info);}
    screenMat.uniforms.fade.value=clamp((tf-269.3)/.7,0,1);
    if(S.subs&&phase==='replay'){let s='';for(const c of FSUBS)if(tf>=c[0]&&tf<c[1])s=c[2];if(s&&!subT)sub(s,1.2);}
    if(S.caps){let c='';for(const k of CAPS)if(tf>=k[0]&&tf<k[1])c=k[2];if(c&&c!==FS.cap){FS.cap=c;caption(c);}}
  }else if(phase==='pre'){screenMat.uniforms.mode.value=1;screenMat.uniforms.fade.value=0;cardOverlay(['PLEASE REMAIN SEATED','The feature will begin shortly','Silence your phones'],'#d8d0c0');}
  else if(phase==='lobby'||phase==='connecting'||phase==='menu'){screenMat.uniforms.mode.value=1;screenMat.uniforms.fade.value=0;cardOverlay(['THE LAST SCREENING','Now showing'],'#d8d0c0');}
  else if(phase==='game'){screenMat.uniforms.mode.value=2;screenMat.uniforms.fade.value=.55+(Math.sin(t*3)>.9?-.4:0);screenMat.uniforms.glitch.value=0;}
  else if(phase==='end'){screenMat.uniforms.mode.value=2;screenMat.uniforms.fade.value=.5;}
  if(phase!=='film'&&phase!=='replay'&&filmBus&&AC)filmBus.gain.setTargetAtTime(1,AC.currentTime,.1);
  const beamOn=phase==='film'||phase==='replay'||phase==='pre'||phase==='lobby'||(phase==='trans'&&phaseT()<9);
  beam.visible=beamOn;dustPts.visible=beamOn;beamMat.uniforms.k.value=phase==='film'?1:.5;spot.intensity=beamOn?2600:0;
  LV.crack.visible=true;
  // ambient audio by state
  if(ambG&&phase!=='trans'){const hzr=decayNow>.5;ambG.gain.value=damp(ambG.gain.value,hzr?.04:.003,2,dt);ambN.gain.value=damp(ambN.gain.value,hzr?.018:.003,2,dt);}
  // decay and lights
  evFlickT=Math.max(0,evFlickT-dt);evDarkT=Math.max(0,evDarkT-dt);
  if(Math.abs(decayNow-lastDec)>.002){lastDec=decayNow;applyDecay(decayNow);}
  let dim=dimNow*(evDarkT>0?.02:evFlickT>0&&!S.calm?(Math.random()<.5?.1:1):1);
  hemi.intensity=lerp(1.15,.1,decayNow)*lerp(.15,1,Math.min(1,dim));
  const flicker=S.calm?.4:1;
  LV.signs.forEach((s,i)=>{const sp=LV.cur.signs[s.id],w=((t+i*.7)%(sp.length*.5+2.5)),b=w<sp.length*.5?sp[Math.floor(w/.5)]==='1':false;const on=decayNow>.5?(b?1:.1):1;s.m.color.setScalar(on);});
  // doors
  setDoorsVisual(dt,doors,lockM,sealM);
  for(const id in LV.doors)if(decayNow<.5)LV.doors[id].lamp.visible=false;
  // dust
  for(let i=0;i<dustN;i++){dustPos[i*3]+=dustVel[i][0]*dt;dustPos[i*3+1]+=dustVel[i][1]*dt;if(dustPos[i*3+1]>6)dustPos[i*3+1]=1;}dustGeo.attributes.position.needsUpdate=true;
  if(LV.reel)LV.reel.rotation.x+=dt*(phase==='end'&&cineE==='C'?6:.4);
  // gameplay
  const playPhase=phase==='pre'||phase==='game'||phase==='film'||phase==='trans'||phase==='end';
  if(playPhase){
    localStep(dt);
    netT+=dt;if(netT>=.066){netT=0;if(!P.dead&&(phase==='pre'||phase==='game'||phase==='film'))send({t:'p',x:+P.x.toFixed(2),z:+P.z.toFixed(2),yaw:+P.yaw.toFixed(2),pitch:+P.pitch.toFixed(2),a:P.a>=5||P.a===3&&P.sat?0:P.a,f:P.fl?1:0});}
    const me=R[myId];
    if(me){me.av.root.position.set(P.x,P.sat?.0:0,P.z);me.av.root.rotation.y=P.yaw;me.tag.visible=false;me.mic3.visible=false;me.yaw=P.yaw;me.pitch=P.pitch;me.a=P.a;poseAvatar(me.av,P.dead?0:P.a,t,dt,P.spd,P.x,P.z,true);me.av.root.visible=!P.dead;}
    for(const id in R){const r=R[id];if(r.self)continue;
      const p=r.av.root.position,px=p.x,pz=p.z;
      p.x=damp(p.x,r.tx,12,dt);p.z=damp(p.z,r.tz,12,dt);p.y=0;
      r.yaw+=angDiff(r.yaw,r.tyaw)*Math.min(1,dt*12);r.av.root.rotation.y=r.yaw;
      r.spd=damp(r.spd,Math.hypot(p.x-px,p.z-pz)/Math.max(dt,.001),6,dt);
      poseAvatar(r.av,r.dead?0:r.a,t,dt,r.spd,p.x,p.z,false);
      r.av.root.visible=!r.dead&&!(r.hidden&&phase==='game');
      r.av.head.visible=true;
      const d=Math.hypot(p.x-cam.position.x,p.z-cam.position.z);
      r.tag.visible=S.tags&&d<14&&!r.hidden;r.tag.material.opacity=clamp(1.2-d/14,.2,1);
      r.mic3.visible=!!r.tk&&d<40&&!r.dead;
    }
    updateListener(dt,t);cineUpdate(dt);
    if(evFigT>0){evFigT-=dt;if(evFigT<=0)EVF.g.visible=false;}
    updateCamera(dt);
    // hint
    hudT+=dt;
    const nr=phase==='pre'||phase==='game'?nearest():null;
    $('#hint').style.opacity=nr?.85:0;if(nr)$('#hint').textContent='E  '+nr.nm;
    let focus=0,vig=P.hidden?.55:0;
    if(P.hidden&&LST.g.visible){const d=Math.hypot(LST.x-P.x,LST.z-P.z);focus=clamp(1-d/9,0,1);vig=.55+focus*.4;}
    fx.uniforms.focus.value=damp(fx.uniforms.focus.value,focus,3,dt);$('#vig').style.opacity=phase==='game'?Math.max(vig,.25):vig;
    if(phase==='game'&&S.caps&&LST.g.visible&&!P.dead){const d=Math.hypot(LST.x-P.x,LST.z-P.z);if(d<13&&Math.hypot(LST.tx-LST.x,LST.tz-LST.z)>.1&&t-(FS.lastLC||0)>3.5){FS.lastLC=t;const ang=angDiff(P.yaw,Math.atan2(-(LST.x-P.x),-(LST.z-P.z)));caption('[heavy footsteps '+(Math.abs(ang)<.8?'ahead':Math.abs(ang)>2.3?'behind you':ang>0?'to your left':'to your right')+']');}}
    if(phase==='game'){$('#cans').style.display='';}else $('#cans').style.display='none';
  }else if(phase==='lobby'){
    for(const id in R){const r=R[id];poseAvatar(r.av,0,t,dt,0,0,0,false);r.mic3.visible=!!r.tk;r.tag.visible=true;r.tag.material.opacity=1;r.av.root.visible=true;r.av.head.visible=true;}
    fx.uniforms.focus.value=0;$('#vig').style.opacity=0;
    cam.position.set(Math.sin(t*.25)*.6,1.6,-9.6);cam.rotation.set(0,0,0);cam.lookAt(0,1.2,-13.7);
    if(overT>0){overT-=dt;if(overT<=0&&$('#over').classList.contains('on')){showScreen('lobby');enterLobby();}}
  }else{
    const k=t*.05;cam.position.set(Math.sin(k)*4,1.7,13-(Math.sin(k*.7)*.5+.5)*7);cam.lookAt(0,2.4,-12);
    fx.uniforms.focus.value=0;$('#vig').style.opacity=0;
  }
  if(phase==='replay'){cam.position.set(0,1.35,4.4);cam.rotation.set(.02,0,0);}
  // flashlights
  const lt=phase==='game'&&!P.dead&&P.fl;
  flash.intensity=lt?90:0;if(lt){flash.position.copy(cam.position);flash.target.position.set(cam.position.x-Math.sin(P.yaw)*Math.cos(P.pitch)*5,cam.position.y+Math.sin(P.pitch)*5,cam.position.z-Math.cos(P.yaw)*Math.cos(P.pitch)*5);}
  let fi=0;if(phase==='game')for(const id in R){const r=R[id];if(r.self||!r.f||r.dead||fi>=2)continue;const l=FLR[fi++],p=r.av.root.position;l.intensity=70;l.position.set(p.x,1.5,p.z);l.target.position.set(p.x-Math.sin(r.yaw)*5,1.2+Math.sin(r.pitch)*4,p.z-Math.cos(r.yaw)*5);}
  for(;fi<2;fi++)FLR[fi].intensity=0;
  // lights
  assignPool(cam.position.x,cam.position.y,cam.position.z);lightPool(decayNow,t,S.calm,dim);
  // overlays
  touchShow();
  if(subT>0){subT-=dt;if(subT<=0)$('#sub').style.opacity=0;}
  if(capT>0){capT-=dt;if(capT<=0)$('#caps').style.opacity=0;}
  const showChat=chatOpen||histOpen||performance.now()-lastChatT<9000;
  $('#chat').classList.toggle('show',showChat);
  voiceUpdate(dt);voice3D(dt);
  composer.render();
  if(phase==='lobby')renderPreview(dt,t);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){for(const k in keys)keys[k]=false;Voice.ptt=false;}});
applySettings();refreshMicUI();renderChat();refreshMenuBtns();
menuFx();
frame();
window.__gtoReady=1;
</script>
</body></html>`;
