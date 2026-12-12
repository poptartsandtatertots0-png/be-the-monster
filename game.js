// BE THE MONSTER — переносимое ядро игры: комнаты, фазы, роли, голосование, симуляция.
// Работает и в Node.js (сервер), и в браузере (режим P2P: создатель комнаты — хост).
// Сокет — любой объект с send(строка), readyState (1 = открыт), close().
import { getMap, LAB_PLATFORMS } from './maps.js';
import { MAP_IDS, MODE_IDS, stepBody, newBody, BODY, speedOf, decayBoost, PHYS, depenetrate, sanitizeLook } from './core.js';

const gcrypto = globalThis.crypto;
function randInt(n) { const a = new Uint32Array(1); gcrypto.getRandomValues(a); return a[0] % n; }
function randHex(bytes) { const a = new Uint8Array(bytes); gcrypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); }
let allowClientCode = false;
export function setAllowClientCode(v) { allowClientCode = !!v; }

const FAST = typeof process !== 'undefined' && !!(process.env && process.env.BTM_FAST);
export const T = FAST
  ? { vote: 12, announce: 1, intro: 1, monsterDelay: 1, play: 40, results: 2, transform: 1.6, grace: 6 }
  : { vote: 20, announce: 5, intro: 5, monsterDelay: 6, play: 240, results: 10, transform: 1.6, grace: 30 };
const MAX_PLAYERS = 10;
const SIM_DT = 1 / 60;
const SNAP_EVERY = 3;
const COLORS = 10;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LAB_PHASES = new Set(['lobby', 'voteMap', 'voteMode']);

export const rooms = new Map();
const now = () => Date.now() / 1000;

// ---------------- утилиты ----------------
function genCode() {
  for (let tries = 0; tries < 1000; tries++) {
    let c = '';
    for (let i = 0; i < 5; i++) c += CODE_ALPHABET[randInt(CODE_ALPHABET.length)];
    if (!rooms.has(c)) return c;
  }
  throw new Error('Не удалось создать код комнаты');
}
function cleanName(n) {
  let s = String(n || '').normalize('NFC').replace(/[^\p{L}\p{N} _\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  if (!s) s = 'Игрок' + (100 + randInt(900));
  return s;
}
function shuffle(a) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}
const r2 = (v) => Math.round(v * 100) / 100;
function send(p, obj) {
  if (p.ws && p.ws.readyState === 1) {
    try { p.ws.send(JSON.stringify(obj)); } catch { /* сокет закрывается */ }
  }
}
function bcast(room, obj, exceptId) {
  const s = JSON.stringify(obj);
  for (const p of room.players.values()) {
    if (p.id !== exceptId && p.ws && p.ws.readyState === 1) {
      try { p.ws.send(s); } catch { /* ignore */ }
    }
  }
}
const connectedList = (room) => [...room.players.values()].filter((p) => p.connected);

// ---------------- комнаты ----------------
function createRoom(pub, code) {
  const room = {
    code: code || genCode(), pub, players: new Map(), nextId: 1, hostId: 0,
    phase: 'lobby', phaseStart: now(), phaseEnd: 0, mapId: null, modeId: null, note: '', tie: false,
    tick: 0, allVotedSince: 0, endInfo: null, playStart: 0, emptySince: 0, killFeed: [],
  };
  rooms.set(room.code, room);
  return room;
}
function addPlayer(room, name, look) {
  const used = new Set([...room.players.values()].map((p) => p.color));
  let color = 0;
  while (used.has(color) && color < COLORS - 1) color++;
  const p = {
    id: room.nextId++, name: cleanName(name), color, token: randHex(12), look: sanitizeLook(look),
    ws: null, connected: true, dropAt: 0,
    body: newBody(0, 0.1, 0), yaw: 0, in: { mx: 0, mz: 0, jump: false },
    boost: 0, lastTap: 0, tapTokens: 8, hp: 100, lastDmg: 0,
    alive: true, role: 'survivor', form: 'human', transformEnd: 0, slashReady: 0, slashUntil: 0, frozenUntil: 0,
    vote: null, spawn: [0, 0],
  };
  room.players.set(p.id, p);
  if (!room.hostId) room.hostId = p.id;
  placeInLab(room, p);
  return p;
}
function removePlayer(room, p, why) {
  room.players.delete(p.id);
  if (room.hostId === p.id) {
    const next = connectedList(room)[0] || [...room.players.values()][0];
    room.hostId = next ? next.id : 0;
  }
  bcast(room, { t: 'ev', k: 'left', id: p.id, name: p.name, why: why || 'left' });
  sendRoster(room);
  if (room.phase === 'play' || room.phase === 'intro') checkWin(room);
  if (room.players.size === 0) rooms.delete(room.code);
  else if (connectedList(room).length === 0) room.emptySince = room.emptySince || now();
}
function labSpawn(room, p) {
  const sp = getMap('lab').spawns.humans;
  const idx = [...room.players.keys()].indexOf(p.id);
  return sp[(idx < 0 ? 0 : idx) % sp.length];
}
function resetPlayerState(p) {
  p.alive = true; p.role = 'survivor'; p.form = 'human'; p.hp = 100; p.boost = 0;
  p.transformEnd = 0; p.slashReady = 0; p.slashUntil = 0; p.frozenUntil = 0; p.vote = null;
  p.in = { mx: 0, mz: 0, jump: false };
}
function placeInLab(room, p) {
  resetPlayerState(p);
  const [x, z] = labSpawn(room, p);
  p.body = newBody(x, 0.3, z);
  p.spawn = [x, z];
}
function sendRoster(room) {
  bcast(room, {
    t: 'room', code: room.code, host: room.hostId, phase: room.phase,
    players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, on: p.connected, look: p.look })),
  });
}
function phaseMsg(room) {
  return {
    t: 'phase', phase: room.phase, rem: Math.max(0, room.phaseEnd - now()), total: Math.max(0, room.phaseEnd - room.phaseStart),
    mapId: room.mapId, modeId: room.modeId, note: room.note, tie: room.tie,
  };
}
function setPhase(room, phase, dur) {
  room.phase = phase;
  room.phaseStart = now();
  room.phaseEnd = dur ? now() + dur : 0;
  room.allVotedSince = 0;
  bcast(room, phaseMsg(room));
  sendRoster(room);
}

// ---------------- голосование ----------------
function platformUnder(p, kind) {
  if (!p.alive || !p.body.onGround || p.body.y > 0.6) return null;
  for (const pl of LAB_PLATFORMS) {
    if (pl.kind !== kind) continue;
    if (Math.hypot(p.body.x - pl.x, p.body.z - pl.z) < pl.r) return pl.value;
  }
  return null;
}
function voteCounts(room, kind) {
  const ids = kind === 'map' ? MAP_IDS : MODE_IDS;
  const c = {};
  ids.forEach((i) => (c[i] = 0));
  for (const p of room.players.values()) if (p.vote && c[p.vote] !== undefined) c[p.vote]++;
  return c;
}
function resolveVote(room, kind) {
  const c = voteCounts(room, kind);
  const ids = Object.keys(c);
  const best = Math.max(...ids.map((i) => c[i]));
  const pool = best === 0 ? ids : ids.filter((i) => c[i] === best);
  const pick = pool[randInt(pool.length)];
  return { pick, tie: pool.length > 1 };
}

// ---------------- матч ----------------
function startVoting(room) {
  for (const p of room.players.values()) p.vote = null;
  room.mapId = null; room.modeId = null; room.note = ''; room.tie = false;
  setPhase(room, 'voteMap', T.vote);
}
function beginMatch(room) {
  const list = connectedList(room);
  // выбывшие из сети в лаборатории не участвуют
  for (const p of [...room.players.values()]) if (!p.connected) removePlayer(room, p, 'timeout');
  if (list.length < 2) {
    room.note = 'Недостаточно игроков';
    bcast(room, { t: 'err', code: 'few', msg: 'Недостаточно игроков для матча (нужно минимум 2).' });
    for (const p of room.players.values()) placeInLab(room, p);
    setPhase(room, 'lobby', 0);
    return;
  }
  let mode = room.modeId;
  room.note = '';
  if (mode === 'two' && list.length < 3) {
    mode = 'classic';
    room.modeId = mode;
    room.note = 'Для режима «Два монстра» нужно 3+ игрока — выбрана КЛАССИКА';
  }
  const def = getMap(room.mapId);
  const order = shuffle(list);
  const nMon = mode === 'two' ? 2 : 1;
  // В тестовом режиме (BTM_FAST) все появляются в открытой части карты, чтобы боты-тесты не упирались в стены.
  const humanSp = shuffle(FAST ? def.spawns.humans.slice(0, 5) : def.spawns.humans);
  const monSp = shuffle(FAST ? def.spawns.monsters.slice(0, 1) : def.spawns.monsters);
  let hi = 0, mi = 0;
  order.forEach((p, i) => {
    resetPlayerState(p);
    if (i < nMon) {
      p.role = mode === 'shifter' ? 'shifter' : 'monster';
      p.form = mode === 'shifter' ? 'human' : 'monster';
    }
    let sp;
    if (p.role === 'monster') sp = monSp[mi++ % monSp.length];
    else sp = humanSp[hi++ % humanSp.length];
    p.spawn = sp;
    p.body = newBody(sp[0], 0.3, sp[1]);
    p.yaw = Math.random() * Math.PI * 2;
    if (p.form === 'monster') depenetrate(p.body, BODY.monster, def.solids);
  });
  room.endInfo = null;
  setPhase(room, 'intro', T.intro);
  const monsters = order.filter((p) => p.role !== 'survivor');
  for (const p of order) {
    send(p, { t: 'role', role: p.role, mates: p.role === 'monster' ? monsters.filter((m) => m.id !== p.id).map((m) => m.id) : [] });
  }
}
function beginPlay(room) {
  room.playStart = now();
  for (const p of room.players.values()) {
    if (p.role === 'monster') p.frozenUntil = now() + T.monsterDelay;
  }
  setPhase(room, 'play', T.play);
}
function endMatch(room, winner, reason) {
  if (room.phase === 'results') return;
  room.endInfo = {
    winner, reason,
    players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, role: p.role, alive: p.alive })),
  };
  setPhase(room, 'results', T.results);
  bcast(room, { t: 'result', ...room.endInfo });
}
function checkWin(room) {
  if (room.phase !== 'play' && room.phase !== 'intro') return;
  const ps = [...room.players.values()];
  const survivors = ps.filter((p) => p.role === 'survivor' && p.alive);
  const monsters = ps.filter((p) => p.role !== 'survivor');
  if (monsters.length === 0) return endMatch(room, 'survivors', 'Монстр покинул игру');
  if (survivors.length === 0) return endMatch(room, 'monsters', 'Все выжившие пойманы');
}
function backToLab(room) {
  for (const p of [...room.players.values()]) {
    if (!p.connected) { removePlayer(room, p, 'timeout'); continue; }
    placeInLab(room, p);
  }
  room.mapId = null; room.modeId = null; room.note = ''; room.tie = false;
  setPhase(room, 'lobby', 0);
}

function eliminate(room, victim, by) {
  victim.alive = false;
  victim.in = { mx: 0, mz: 0, jump: false };
  bcast(room, { t: 'ev', k: 'elim', id: victim.id, by: by.id, name: victim.name, x: r2(victim.body.x), y: r2(victim.body.y), z: r2(victim.body.z) });
}
function doSlash(room, p, yaw) {
  const t = now();
  if (room.phase !== 'play' || !p.alive || p.role === 'survivor' || p.form !== 'monster') return;
  if (t < p.frozenUntil || t < p.slashReady || p.transformEnd) return;
  if (Number.isFinite(yaw)) p.yaw = yaw;
  p.slashReady = t + 1.0;
  p.slashUntil = t + 0.45;
  bcast(room, { t: 'ev', k: 'slash', id: p.id, yaw: r2(p.yaw) });
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  for (const v of room.players.values()) {
    if (v.role !== 'survivor' || !v.alive) continue;
    const dx = v.body.x - p.body.x, dz = v.body.z - p.body.z;
    const d = Math.hypot(dx, dz);
    if (d > 3.5 || Math.abs(v.body.y - p.body.y) > 2.4) continue;
    if (d > 0.6 && (dx * fx + dz * fz) / d < 0.1) continue;
    eliminate(room, v, p);
  }
  checkWin(room);
}
function doTransform(room, p) {
  if (room.phase !== 'play' || !p.alive || p.role !== 'shifter' || p.form !== 'human' || p.transformEnd) return;
  p.transformEnd = now() + T.transform;
  p.in = { mx: 0, mz: 0, jump: false };
  bcast(room, { t: 'ev', k: 'transform', id: p.id, dur: T.transform });
}

// ---------------- симуляция ----------------
function simPlayers(room, dt) {
  const t = now();
  const matchPhase = !LAB_PHASES.has(room.phase) && room.phase !== 'announce';
  const def = getMap(matchPhase && room.mapId ? room.mapId : 'lab');
  for (const p of room.players.values()) {
    if (!p.alive) continue;
    const monster = p.form === 'monster';
    if (p.transformEnd && t >= p.transformEnd) {
      p.transformEnd = 0;
      p.form = 'monster';
      p.slashReady = t + 0.6;
      depenetrate(p.body, BODY.monster, def.solids);
    }
    const dims = p.form === 'monster' ? BODY.monster : BODY.human;
    const frozen = t < p.frozenUntil || p.transformEnd > 0 || room.phase === 'results' || room.phase === 'intro' || !p.connected;
    p.boost = decayBoost(p.boost, dt, t - p.lastTap);
    p.tapTokens = Math.min(8, p.tapTokens + 16 * dt);
    const speed = speedOf(p.boost, monster, p.hp);
    const inp = frozen ? { mx: 0, mz: 0, jump: false } : p.in;
    const impact = stepBody(p.body, inp, dt, def.solids, dims, speed);
    if (impact > PHYS.FALL_SAFE) {
      // урон от падения никогда не убивает: здоровье не опускается ниже 1
      p.hp = Math.max(1, p.hp - (impact - PHYS.FALL_SAFE) * PHYS.FALL_DMG);
      p.lastDmg = t;
    } else if (p.hp < 100 && t - p.lastDmg > 6) {
      p.hp = Math.min(100, p.hp + 3 * dt);
    }
    if (p.body.y < -20) {
      p.body = newBody(p.spawn[0], 0.5, p.spawn[1]);
    }
  }
}
function updateVoting(room) {
  const t = now();
  const kind = room.phase === 'voteMap' ? 'map' : room.phase === 'voteMode' ? 'mode' : null;
  if (!kind) return;
  let allVoted = true, any = false;
  for (const p of room.players.values()) {
    p.vote = platformUnder(p, kind);
    if (p.connected) { any = true; if (!p.vote) allVoted = false; }
  }
  if (any && allVoted) {
    if (!room.allVotedSince) room.allVotedSince = t;
  } else room.allVotedSince = 0;
  const early = room.allVotedSince && t - room.allVotedSince > 2.0 && t - room.phaseStart > 3;
  if (t >= room.phaseEnd || early) {
    const res = resolveVote(room, kind);
    if (kind === 'map') {
      room.mapId = res.pick;
      room.tie = res.tie;
      for (const p of room.players.values()) p.vote = null;
      setPhase(room, 'voteMode', T.vote);
    } else {
      room.modeId = res.pick;
      room.tie = res.tie;
      for (const p of room.players.values()) p.vote = null;
      setPhase(room, 'announce', T.announce);
    }
  }
}
function updateRoom(room, dt) {
  const t = now();
  room.tick++;
  // отключённые игроки: ожидание переподключения
  for (const p of [...room.players.values()]) {
    if (!p.connected && t > p.dropAt) removePlayer(room, p, 'timeout');
  }
  if (!rooms.has(room.code)) return;
  if (connectedList(room).length === 0) {
    if (!room.emptySince) room.emptySince = t;
    if (t - room.emptySince > 60) { rooms.delete(room.code); return; }
  } else room.emptySince = 0;

  switch (room.phase) {
    case 'voteMap':
    case 'voteMode':
      updateVoting(room);
      break;
    case 'announce':
      if (t >= room.phaseEnd) beginMatch(room);
      break;
    case 'intro':
      if (t >= room.phaseEnd) beginPlay(room);
      break;
    case 'play':
      if (t >= room.phaseEnd) endMatch(room, 'survivors', 'Время вышло — выжившие победили');
      break;
    case 'results':
      if (t >= room.phaseEnd) backToLab(room);
      break;
    default:
  }
  simPlayers(room, dt);
  if (room.phase === 'play') checkWin(room);

  if (room.tick % SNAP_EVERY === 0) sendSnapshots(room);
}

function sendSnapshots(room) {
  const t = now();
  const voting = room.phase === 'voteMap' ? voteCounts(room, 'map') : room.phase === 'voteMode' ? voteCounts(room, 'mode') : null;
  const arr = [];
  let aliveSurv = 0;
  for (const p of room.players.values()) {
    const b = p.body;
    let fl = 0;
    if (p.alive) fl |= 1;
    if (p.form === 'monster') fl |= 2;
    if (t < p.slashUntil) fl |= 4;
    if (p.transformEnd) fl |= 8;
    if (p.connected) fl |= 16;
    if (t < p.frozenUntil) fl |= 32;
    if (b.onGround) fl |= 64;
    if (p.role === 'survivor' && p.alive) aliveSurv++;
    arr.push([p.id, r2(b.x), r2(b.y), r2(b.z), r2(p.yaw), r2(Math.hypot(b.vx, b.vz)), fl]);
  }
  const base = {
    t: 's', n: room.tick, rem: Math.max(0, r2(room.phaseEnd - t)), p: arr, v: voting, alive: aliveSurv,
    mt: Math.max(0, r2(room.playStart ? room.playStart + T.monsterDelay - t : 0)),
  };
  for (const p of room.players.values()) {
    if (!p.ws || p.ws.readyState !== 1) continue;
    base.me = { hp: Math.round(p.hp), boost: r2(p.boost), sc: Math.max(0, r2(p.slashReady - t)), vy: r2(p.body.vy) };
    try { p.ws.send(JSON.stringify(base)); } catch { /* ignore */ }
  }
}

// ---------------- сеть ----------------
function joinedMsg(room, p) {
  return {
    t: 'joined', you: p.id, code: room.code, token: p.token, host: room.hostId,
    players: [...room.players.values()].map((q) => ({ id: q.id, name: q.name, color: q.color, on: q.connected, look: q.look })),
    phase: phaseMsg(room), max: MAX_PLAYERS,
  };
}
function attach(ws, room, p, resumed) {
  p.ws = ws;
  p.connected = true;
  p.dropAt = 0;
  room.emptySince = 0;
  ws.ctx = { room, p };
  send(p, joinedMsg(room, p));
  if (!LAB_PHASES.has(room.phase)) {
    const mates = p.role === 'monster' ? [...room.players.values()].filter((q) => q.id !== p.id && q.role === 'monster').map((q) => q.id) : [];
    send(p, { t: 'role', role: p.role, mates, resumed: true });
  }
  // итоги отправляем после роли, чтобы карточка роли не перекрыла экран результатов
  if (room.endInfo && room.phase === 'results') send(p, { t: 'result', ...room.endInfo });
  bcast(room, { t: 'ev', k: resumed ? 'back' : 'joined', id: p.id, name: p.name }, p.id);
  sendRoster(room);
}
export function handleMessage(ws, raw) {
  let m;
  try { m = JSON.parse(raw); } catch { return; }
  if (!m || typeof m.t !== 'string') return;
  const ctx = ws.ctx;
  const errTo = (msg, code = 'err') => { try { ws.send(JSON.stringify({ t: 'err', code, msg })); } catch { /* ignore */ } };

  if (!ctx) {
    if (m.t === 'create') {
      let code;
      if (allowClientCode) {
        code = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
        if (!code || rooms.has(code)) return errTo('Код комнаты занят.', 'code_taken');
      }
      const room = createRoom(false, code);
      const p = addPlayer(room, m.name, m.look);
      attach(ws, room, p, false);
    } else if (m.t === 'quick') {
      let room = [...rooms.values()].find((r) => r.pub && LAB_PHASES.has(r.phase) && r.players.size < MAX_PLAYERS && connectedList(r).length > 0);
      if (!room) room = createRoom(true);
      const p = addPlayer(room, m.name, m.look);
      attach(ws, room, p, false);
    } else if (m.t === 'join') {
      const code = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const room = rooms.get(code);
      if (!room) return errTo('Комната с таким кодом не найдена.', 'no_room');
      if (room.players.size >= MAX_PLAYERS) return errTo('Комната заполнена.', 'full');
      if (!LAB_PHASES.has(room.phase)) return errTo('В этой комнате уже идёт матч. Попробуйте через минуту.', 'busy');
      const p = addPlayer(room, m.name, m.look);
      attach(ws, room, p, false);
    } else if (m.t === 'rejoin') {
      const code = String(m.code || '').toUpperCase();
      const room = rooms.get(code);
      const p = room && [...room.players.values()].find((q) => q.token === m.token);
      if (!room || !p) return errTo('Не удалось вернуться в комнату.', 'rejoin_fail');
      if (p.ws && p.ws !== ws) { p.ws.ctx = null; try { p.ws.close(4000, 'replaced'); } catch { /* ignore */ } }
      attach(ws, room, p, true);
    } else if (m.t === 'ping') {
      ws.send(JSON.stringify({ t: 'pong', c: m.c }));
    }
    return;
  }

  const { room, p } = ctx;
  switch (m.t) {
    case 'in': {
      if (!p.alive) return;
      let mx = Number(m.mx), mz = Number(m.mz);
      if (!Number.isFinite(mx) || !Number.isFinite(mz)) return;
      const l = Math.hypot(mx, mz);
      if (l > 1) { mx /= l; mz /= l; }
      p.in = { mx, mz, jump: !!m.jump };
      const fy = Number(m.fy);
      if (Number.isFinite(fy) && !p.transformEnd) p.yaw = fy;
      break;
    }
    case 'tap':
      if (p.alive && p.tapTokens >= 1) {
        p.tapTokens -= 1;
        p.boost += PHYS.TAP_GAIN;
        p.lastTap = now();
      }
      break;
    case 'slash': doSlash(room, p, Number(m.yaw)); break;
    case 'look':
      // внешний вид меняется только в лаборатории, чтобы оборотень не выдал себя посреди матча
      if (!LAB_PHASES.has(room.phase)) return;
      p.look = sanitizeLook(m.look);
      sendRoster(room);
      break;
    case 'transform': doTransform(room, p); break;
    case 'start':
      if (room.hostId !== p.id) return errTo('Начать игру может только хозяин комнаты.');
      if (room.phase !== 'lobby') return;
      if (connectedList(room).length < 2) return errTo('Нужно минимум 2 игрока.', 'few');
      startVoting(room);
      break;
    case 'ping':
      send(p, { t: 'pong', c: m.c });
      break;
    case 'leave':
      ws.ctx = null;
      p.ws = null;
      removePlayer(room, p, 'left');
      break;
    default:
  }
}

export function onClose(ws) {
  const ctx = ws.ctx;
  if (!ctx) return;
  const { room, p } = ctx;
  if (p.ws !== ws) return;
  p.ws = null;
  p.connected = false;
  p.dropAt = now() + T.grace;
  p.in = { mx: 0, mz: 0, jump: false };
  if (room.hostId === p.id) {
    const next = connectedList(room)[0];
    if (next) room.hostId = next.id;
  }
  bcast(room, { t: 'ev', k: 'dropped', id: p.id, name: p.name });
  sendRoster(room);
  if (room.phase === 'play' || room.phase === 'intro') checkWin(room);
}


// Подключает сокет к игре: защита от флуда + маршрутизация сообщений.
export function openSocket(ws) {
  ws.bucket = 80;
  ws.lastRefill = Date.now();
  return {
    message(data) {
      const n = Date.now();
      ws.bucket = Math.min(80, ws.bucket + ((n - ws.lastRefill) / 1000) * 90);
      ws.lastRefill = n;
      if (ws.bucket < 1) return; // защита от флуда
      ws.bucket -= 1;
      try { handleMessage(ws, typeof data === 'string' ? data : String(data)); } catch (e) { console.error('Ошибка обработки сообщения', e); }
    },
    close() { onClose(ws); },
  };
}

// Игровой цикл 60 Гц. schedule(fn, ms) -> stop(). По умолчанию setInterval.
export function startLoop(schedule) {
  let last = Date.now();
  let acc = 0;
  const tick = () => {
    const n = Date.now();
    acc += Math.min(0.25, (n - last) / 1000);
    last = n;
    while (acc >= SIM_DT) {
      acc -= SIM_DT;
      for (const room of [...rooms.values()]) {
        try { updateRoom(room, SIM_DT); } catch (e) { console.error('Ошибка комнаты', room.code, e); }
      }
    }
  };
  if (schedule) return schedule(tick, 8);
  const id = setInterval(tick, 8);
  return () => clearInterval(id);
}

// Полная остановка (для хоста, который закрыл комнату): сообщаем всем и очищаем.
export function shutdownAll() {
  for (const room of rooms.values()) for (const p of room.players.values()) { try { if (p.ws) p.ws.close(4001, 'closed'); } catch { /* ignore */ } }
  rooms.clear();
}
