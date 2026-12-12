import * as THREE from 'three';
import { getMap, LAB_PLATFORMS } from './maps.js';
import { stepBody, newBody, BODY, speedOf, decayBoost, PHYS, MAP_NAMES, MODE_NAMES, MAP_DESC, MODE_DESC, MAP_IDS, MODE_IDS, rayHit, depenetrate } from './core.js';
import { setAnisotropy, textTexture, disposeMaterials } from './textures.js';
import { buildWorld, buildSky, Weather, LightPool } from './world.js';
import { Avatar, PLAYER_COLORS, nameSprite } from './models.js';
import * as A from './audio.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('btm_' + k); return v === null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('btm_' + k, v); } catch { /* ignore */ } },
};
const sess = {
  get(k) { try { return sessionStorage.getItem('btm_' + k); } catch { return null; } },
  set(k, v) { try { if (v === null) sessionStorage.removeItem('btm_' + k); else sessionStorage.setItem('btm_' + k, v); } catch { /* ignore */ } },
};

// ---------------- настройки ----------------
const settings = {
  vol: +store.get('vol', 80), sens: +store.get('sens', 100), q: +store.get('q', 1), invert: store.get('inv', '0') === '1',
};
function applySettingsUI() {
  $('setVol').value = settings.vol; $('setVolV').textContent = settings.vol;
  $('setSens').value = settings.sens; $('setSensV').textContent = settings.sens;
  $('setQ').value = settings.q; $('setInvert').checked = settings.invert;
}
applySettingsUI();
$('setVol').oninput = (e) => { settings.vol = +e.target.value; $('setVolV').textContent = settings.vol; store.set('vol', settings.vol); A.setVolume(settings.vol / 100); };
$('setSens').oninput = (e) => { settings.sens = +e.target.value; $('setSensV').textContent = settings.sens; store.set('sens', settings.sens); };
$('setQ').onchange = (e) => { settings.q = +e.target.value; store.set('q', settings.q); applyQuality(); if (G.mapId) loadScene(G.mapId, true); };
$('setInvert').onchange = (e) => { settings.invert = e.target.checked; store.set('inv', settings.invert ? '1' : '0'); };
$('nick').value = store.get('nick', '');

// ---------------- рендерер ----------------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 300);
const touchDevice = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
function applyQuality() {
  const dpr = Math.min(window.devicePixelRatio || 1, settings.q === 2 ? 2 : settings.q === 1 ? 1.5 : 1);
  renderer.setPixelRatio(dpr);
  renderer.shadowMap.enabled = settings.q > 0;
  setAnisotropy(settings.q === 2 ? 8 : 4);
  resize();
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 1 ? 80 : 68;
  camera.updateProjectionMatrix();
  $('rotate').classList.toggle('hidden', !(touchDevice && h > w && G.inGame));
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

// ---------------- состояние ----------------
const G = {
  ws: null, connected: false, inGame: false, you: 0, code: '', token: '', host: 0, phase: 'menu', phaseEnd: 0, phaseTotal: 0,
  roster: [], mapId: null, modeId: null, sceneKey: null, def: null, avatars: new Map(), role: 'survivor', mates: [],
  body: newBody(0, 0.5, 0), predicted: false, myForm: 'human', alive: true, hp: 100, boost: 0, slashCd: 0, transformBusy: false, frozen: false,
  votes: null, aliveSurv: 0, pingMs: 0, lastSnap: 0, snapRem: 0, monsterWait: 0, spectate: 0,
  yaw: 0, pitch: 0.28, face: 0, intent: { x: 0, y: 0 }, jumpHeld: false, lastTapSent: 0,
  reconnect: { tries: 0, timer: null, active: false }, lastImpactVy: 0, camDist: 4.6, shake: 0,
};
let world = null, sky = null, weather = null, lights = null, hemi = null, moon = null, platformGroup = null, lastMapKey = null;
const platformLabels = new Map();

// ---------------- сеть ----------------
function wsUrl() { return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`; }
let pendingFirst = null;
function connect(first) {
  return new Promise((resolve, reject) => {
    let ws;
    try { ws = new WebSocket(wsUrl()); } catch (e) { return reject(e); }
    let opened = false;
    ws.onopen = () => { opened = true; G.ws = ws; G.connected = true; ws.send(JSON.stringify(first)); resolve(); };
    ws.onmessage = (ev) => { try { onMessage(JSON.parse(ev.data)); } catch (e) { console.error(e); } };
    ws.onclose = () => { if (G.ws === ws) { G.connected = false; G.ws = null; onDisconnect(); } if (!opened) reject(new Error('closed')); };
    ws.onerror = () => {};
  });
}
function send(o) { if (G.ws && G.ws.readyState === 1) G.ws.send(JSON.stringify(o)); }
function onDisconnect() {
  if (!G.inGame) return;
  $('conn').classList.remove('hidden');
  scheduleReconnect();
}
function scheduleReconnect() {
  if (G.reconnect.timer) return;
  const delay = Math.min(4000, 500 + G.reconnect.tries * 700);
  G.reconnect.timer = setTimeout(async () => {
    G.reconnect.timer = null;
    G.reconnect.tries++;
    $('connTxt').textContent = `Соединение потеряно. Переподключение… (попытка ${G.reconnect.tries})`;
    try { await connect({ t: 'rejoin', code: G.code, token: G.token }); } catch { if (G.inGame) scheduleReconnect(); }
  }, delay);
}
setInterval(() => { if (G.connected) { send({ t: 'ping', c: performance.now() }); } }, 3000);

async function enter(first) {
  A.initAudio(); A.setVolume(settings.vol / 100);
  const nick = $('nick').value.trim();
  store.set('nick', nick);
  $('menuErr').textContent = '';
  setMenuBusy(true);
  try {
    if (G.ws) { G.ws.onclose = null; G.ws.close(); G.ws = null; }
    await connect({ ...first, name: nick });
  } catch {
    $('menuErr').textContent = 'Не удалось подключиться к серверу. Проверьте соединение.';
    setMenuBusy(false);
  }
}
function setMenuBusy(b) { ['btnPlay', 'btnCreate', 'btnJoin'].forEach((i) => ($(i).disabled = b)); }
$('btnPlay').onclick = () => { A.initAudio(); A.click(); enter({ t: 'quick' }); };
$('btnCreate').onclick = () => { A.initAudio(); A.click(); enter({ t: 'create' }); };
$('btnJoin').onclick = () => {
  A.initAudio(); A.click();
  const code = $('code').value.trim().toUpperCase();
  if (code.length < 4) { $('menuErr').textContent = 'Введите код комнаты (5 символов).'; return; }
  enter({ t: 'join', code });
};
$('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });
$('nick').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnPlay').click(); });
$('btnSettings').onclick = () => { A.click(); $('menu').classList.add('hidden'); $('settings').classList.remove('hidden'); };
$('btnSettingsBack').onclick = () => {
  A.click();
  $('settings').classList.add('hidden');
  if (G.inGame) { $('hud').classList.remove('hidden'); $('controls').classList.remove('hidden'); } else $('menu').classList.remove('hidden');
};
$('btnMenu').onclick = () => { A.click(); $('hud').classList.add('hidden'); $('controls').classList.add('hidden'); $('settings').classList.remove('hidden'); };
$('btnLeave').onclick = () => leaveRoom();
$('btnStart').onclick = () => { A.click(); send({ t: 'start' }); };
$('btnCopy').onclick = async () => {
  const link = `${location.origin}/?room=${G.code}`;
  try { await navigator.clipboard.writeText(link); toast('Ссылка на комнату скопирована', 'good'); } catch { toast('Код: ' + G.code); }
};
// вход по ссылке ?room=XXXXX
{
  const p = new URLSearchParams(location.search).get('room');
  if (p) $('code').value = p.toUpperCase().slice(0, 5);
}

function leaveRoom() {
  send({ t: 'leave' });
  sess.set('code', null); sess.set('token', null);
  if (G.ws) { G.ws.onclose = null; G.ws.close(); G.ws = null; }
  G.connected = false; G.inGame = false; G.reconnect.tries = 0;
  clearTimeout(G.reconnect.timer); G.reconnect.timer = null;
  $('conn').classList.add('hidden');
  teardownScene();
  ['hud', 'controls', 'overlay'].forEach((i) => $(i).classList.add('hidden'));
  $('menu').classList.remove('hidden');
  setMenuBusy(false);
  A.setAmbient(null); A.heartbeat(0);
  G.phase = 'menu';
  history.replaceState(null, '', location.pathname);
}

// ---------------- сообщения сервера ----------------
function onMessage(m) {
  switch (m.t) {
    case 'joined': {
      const resumed = G.inGame;
      G.you = m.you; G.code = m.code; G.token = m.token; G.host = m.host; G.roster = m.players;
      sess.set('code', m.code); sess.set('token', m.token);
      G.reconnect.tries = 0; $('conn').classList.add('hidden');
      if (!resumed) showGame();
      else toast('Соединение восстановлено', 'good');
      $('roomCode').textContent = m.code;
      applyPhase(m.phase);
      renderRoster();
      break;
    }
    case 'room':
      G.host = m.host; G.roster = m.players; renderRoster(); updateHostBar();
      break;
    case 'phase': applyPhase(m); break;
    case 's': onSnapshot(m); break;
    case 'role': onRole(m); break;
    case 'result': onResult(m); break;
    case 'ev': onEvent(m); break;
    case 'err':
      if (m.code === 'rejoin_fail') { toast('Не удалось вернуться в комнату', 'bad'); leaveRoom(); $('menuErr').textContent = 'Сессия завершена: комната недоступна.'; }
      else if (!G.inGame) { $('menuErr').textContent = m.msg; setMenuBusy(false); }
      else toast(m.msg, 'bad');
      break;
    case 'pong': G.pingMs = Math.round(performance.now() - m.c); break;
    default:
  }
}

function showGame() {
  G.inGame = true;
  ['menu', 'settings'].forEach((i) => $(i).classList.add('hidden'));
  $('hud').classList.remove('hidden'); $('controls').classList.remove('hidden');
  applyQuality();
  G.sceneKey = null;
}

const PHASE_TITLES = {
  lobby: 'ЛАБОРАТОРИЯ · ожидание игроков', voteMap: 'ГОЛОСОВАНИЕ: КАРТА', voteMode: 'ГОЛОСОВАНИЕ: РЕЖИМ', announce: 'ПОДГОТОВКА',
  intro: 'РОЛИ', play: 'МАТЧ', results: 'ИТОГИ',
};
function applyPhase(m) {
  const prev = G.phase;
  G.phase = m.phase; G.mapId = m.mapId; G.modeId = m.modeId;
  G.phaseTotal = m.total || 0; G.phaseEnd = performance.now() / 1000 + (m.rem || 0);
  $('phaseTitle').textContent = PHASE_TITLES[m.phase] || '';
  const inMatch = m.phase === 'intro' || m.phase === 'play' || m.phase === 'results';
  const key = inMatch && m.mapId ? m.mapId : 'lab';
  if (key !== G.sceneKey) loadScene(key);
  $('overlay').classList.add('hidden');
  if (m.phase === 'voteMap' && prev !== 'voteMap') { showCenter('ГОЛОСОВАНИЕ ЗА КАРТУ', 'Встаньте на платформу с картой. Можно менять выбор.'); A.beep(520, 0.25, 0.2); }
  if (m.phase === 'voteMode' && prev !== 'voteMode') {
    showCenter(`КАРТА: ${MAP_NAMES[m.mapId] || ''}`, (m.tie ? 'Ничья — карта выбрана случайно. ' : '') + 'Теперь выберите режим игры.'); A.vote();
  }
  if (m.phase === 'announce') {
    showCenter(`${MAP_NAMES[m.mapId] || ''} · ${MODE_NAMES[m.modeId] || ''}`, (m.tie ? 'Ничья — режим выбран случайно. ' : '') + (m.note || 'Загрузка матча…'), 4500); A.stinger(0.5);
  }
  if (m.phase === 'lobby') { G.alive = true; G.role = 'survivor'; G.myForm = 'human'; G.hp = 100; G.spectate = 0; if (prev && prev !== 'lobby' && prev !== 'menu') hideCenter(); if (m.note) toast(m.note); }
  if (m.phase === 'play') { hideCenter(); }
  if (m.phase === 'results') { A.heartbeat(0); }
  updateHostBar();
  updateControlsVisibility();
  const amb = key === 'lab' ? 'lab' : getMap(key).env.audio;
  A.setAmbient(amb);
}

function updateHostBar() {
  const bar = $('hostBar');
  const lobby = G.phase === 'lobby';
  bar.classList.toggle('hidden', !lobby);
  if (!lobby) return;
  const online = G.roster.filter((p) => p.on).length;
  const host = G.host === G.you;
  $('btnStart').classList.toggle('hidden', !host);
  $('btnStart').disabled = online < 2;
  $('hostHint').textContent = host
    ? (online < 2 ? 'Ждём игроков… Поделитесь кодом комнаты (нужно минимум 2).' : `Игроков: ${online}. Можно начинать!`)
    : 'Ожидаем, пока хозяин комнаты начнёт игру. Гуляйте по лаборатории!';
}

function renderRoster() {
  const ul = $('plist');
  ul.textContent = '';
  for (const p of G.roster) {
    const li = document.createElement('li');
    const dot = document.createElement('span'); dot.className = 'dot'; dot.style.color = '#' + PLAYER_COLORS[p.color % PLAYER_COLORS.length].toString(16).padStart(6, '0'); dot.style.background = 'currentColor';
    const nm = document.createElement('span'); nm.textContent = p.name + (p.id === G.you ? ' (вы)' : ''); if (!p.on) nm.className = 'off';
    li.append(dot, nm);
    if (p.id === G.host) { const c = document.createElement('span'); c.className = 'crown'; c.textContent = '★'; c.title = 'Хозяин комнаты'; li.append(c); }
    if (!p.on) { const o = document.createElement('span'); o.className = 'vote'; o.textContent = 'нет связи'; li.append(o); }
    li.dataset.id = p.id;
    ul.append(li);
  }
  for (const p of G.roster) { const a = G.avatars.get(p.id); if (a) a.setName(p.name); }
}

function toast(text, cls = '') {
  const d = document.createElement('div'); d.className = 'toast ' + cls; d.textContent = text;
  $('toasts').append(d);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  setTimeout(() => d.remove(), 4000);
}
let centerTimer = null;
function showCenter(title, sub, ms = 3500) {
  const c = $('centerMsg'); c.classList.remove('hidden');
  c.textContent = title;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; c.append(s); }
  c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
  clearTimeout(centerTimer); centerTimer = setTimeout(hideCenter, ms);
}
function hideCenter() { $('centerMsg').classList.add('hidden'); }

function nameOf(id) { const p = G.roster.find((q) => q.id === id); return p ? p.name : '???'; }

function onEvent(m) {
  switch (m.k) {
    case 'joined': toast(`${m.name} подключился`, 'good'); A.beep(660, 0.15); break;
    case 'left': toast(`${m.name} вышел из игры`, 'bad'); removeAvatar(m.id); break;
    case 'dropped': toast(`${m.name} потерял соединение`, 'bad'); break;
    case 'back': toast(`${m.name} вернулся`, 'good'); break;
    case 'elim': {
      const av = G.avatars.get(m.id);
      const pan = panFor(m.x, m.z);
      A.quack(0.9, pan);
      if (m.id === G.you) { G.alive = false; showCenter('КРЯ!', 'Вас поймали. Наблюдайте за остальными.'); A.heartbeat(0); }
      else { floatText('КРЯ!', m.x, m.y + 2.4, m.z); }
      if (av) av.alive = false;
      const k = document.createElement('div'); k.className = 'kill'; k.textContent = `🦆 ${m.name} выбыл (кря!)`; $('killfeed').append(k); setTimeout(() => k.remove(), 6000);
      updateControlsVisibility();
      break;
    }
    case 'slash': {
      const av = G.avatars.get(m.id);
      if (av) { av.startSlash(); av.tYaw = m.yaw; }
      A.slash(0.9, panFor(av ? av.root.position.x : 0, av ? av.root.position.z : 0));
      if (m.id === G.you) { G.shake = 0.15; G.slashCd = 1.0; }
      break;
    }
    case 'transform': {
      const av = G.avatars.get(m.id);
      if (av) av.startTransform(m.dur);
      const p = av ? av.root.position : { x: 0, z: 0 };
      A.roar(1, panFor(p.x, p.z));
      if (m.id === G.you) { G.transformBusy = true; G.shake = 0.6; setTimeout(() => { G.transformBusy = false; }, m.dur * 1000); }
      else toast('Кто-то превращается в монстра!', 'bad');
      break;
    }
    default:
  }
}

function onRole(m) {
  G.role = m.role; G.mates = m.mates || [];
  G.myForm = m.role === 'monster' ? 'monster' : 'human';
  G.alive = true;
  const titles = { monster: 'ТЫ — МОНСТР', shifter: 'ТЫ — ОБОРОТЕНЬ', survivor: 'ТЫ — ВЫЖИВШИЙ' };
  const texts = {
    monster: 'Поймай всех выживших кнопкой УДАР. Ты крупнее и быстрее.' + (G.mates.length ? ` Твой напарник: ${G.mates.map(nameOf).join(', ')}.` : ''),
    shifter: 'Ты выглядишь как обычный игрок. В нужный момент нажми ПРЕВРАТИТЬСЯ, затем охоться кнопкой УДАР.',
    survivor: 'Беги, прячься и выживай до конца таймера. Нажимай БЕГ несколько раз подряд, чтобы ускориться.',
  };
  const ov = $('overlay');
  ov.className = m.role;
  ov.innerHTML = '';
  const card = document.createElement('div'); card.className = 'card';
  const h = document.createElement('h2'); h.textContent = titles[m.role];
  const p1 = document.createElement('p'); p1.textContent = texts[m.role];
  const p2 = document.createElement('p'); p2.textContent = `Карта: ${MAP_NAMES[G.mapId] || ''} · Режим: ${MODE_NAMES[G.modeId] || ''}`;
  card.append(h, p1, p2); ov.append(card);
  setTimeout(() => { if (G.phase !== 'results') $('overlay').classList.add('hidden'); }, 4200);
  if (m.role === 'survivor') A.beep(300, 0.2, 0.3); else A.stinger(0.9);
  updateControlsVisibility();
}

function onResult(m) {
  A.heartbeat(0);
  const mine = G.role;
  const iWon = (m.winner === 'monsters') === (mine !== 'survivor');
  const ov = $('overlay');
  ov.className = iWon ? 'survivor' : 'monster';
  ov.innerHTML = '';
  const card = document.createElement('div'); card.className = 'card';
  const h = document.createElement('h2'); h.textContent = m.winner === 'monsters' ? 'ПОБЕДИЛИ МОНСТРЫ' : 'ПОБЕДИЛИ ВЫЖИВШИЕ';
  const p = document.createElement('p'); p.textContent = m.reason || '';
  const list = document.createElement('div'); list.className = 'list';
  for (const pl of m.players) {
    const d = document.createElement('div'); d.className = pl.role !== 'survivor' ? 'm' : pl.alive ? 'a' : 'd';
    const n = document.createElement('span'); n.textContent = pl.name;
    const r = document.createElement('span'); r.textContent = pl.role === 'monster' ? 'Монстр' : pl.role === 'shifter' ? 'Оборотень' : pl.alive ? 'Выжил' : 'Выбыл 🦆';
    d.append(n, r); list.append(d);
  }
  const back = document.createElement('p'); back.textContent = 'Возвращение в лабораторию…';
  card.append(h, p, list, back); ov.append(card);
  hideCenter();
  if (iWon) A.win(); else A.lose();
}

// ---------------- сцена ----------------
function teardownScene() {
  if (world) { scene.remove(world); world.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isMesh && o.material && o.material.map && !o.material.userData?.shared && o.material.emissiveMap === o.material.map && o.material.side === THREE.DoubleSide) o.material.map.dispose(); }); world = null; }
  if (sky) { scene.remove(sky); sky = null; }
  if (platformGroup) { scene.remove(platformGroup); platformGroup = null; }
  platformLabels.clear();
  if (weather) { weather.dispose(scene); weather = null; }
  if (lights) { lights.dispose(); lights = null; }
  if (hemi) { scene.remove(hemi); hemi = null; }
  if (moon) { scene.remove(moon); scene.remove(moon.target); moon = null; }
  for (const a of G.avatars.values()) scene.remove(a.root);
  G.avatars.clear();
  G.sceneKey = null; G.def = null;
}
function loadScene(key, force) {
  if (!force && key === G.sceneKey) return;
  // сохраняем позицию при смене качества
  for (const a of G.avatars.values()) scene.remove(a.root);
  const keep = new Map(G.avatars);
  if (world) { scene.remove(world); world.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); world = null; }
  if (sky) { scene.remove(sky); sky = null; }
  if (platformGroup) { scene.remove(platformGroup); platformGroup = null; }
  if (weather) { weather.dispose(scene); weather = null; }
  if (lights) { lights.dispose(); lights = null; }
  if (hemi) { scene.remove(hemi); hemi = null; }
  if (moon) { scene.remove(moon); scene.remove(moon.target); moon = null; }
  platformLabels.clear();
  const def = getMap(key);
  G.def = def; G.sceneKey = key;
  const env = def.env;
  scene.background = new THREE.Color(env.bg);
  scene.fog = new THREE.FogExp2(env.fog[0], env.fog[1]);
  world = buildWorld(def, settings.q);
  scene.add(world);
  sky = buildSky(def); scene.add(sky);
  hemi = new THREE.HemisphereLight(env.hemi[0], env.hemi[1], env.hemi[2] * 0.9); scene.add(hemi);
  if (env.moon) {
    moon = new THREE.DirectionalLight(env.moon.color, env.moon.i * 1.6);
    moon.position.set(env.moon.dir[0] * 60, env.moon.dir[1] * 60, env.moon.dir[2] * 60);
    scene.add(moon, moon.target);
  } else {
    moon = new THREE.DirectionalLight(0xffffff, 0.0001); scene.add(moon, moon.target);
  }
  if (settings.q > 0) {
    moon.castShadow = true;
    const s = moon.shadow; s.mapSize.set(settings.q === 2 ? 2048 : 1024, settings.q === 2 ? 2048 : 1024);
    const r = 34; Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 160 });
    s.bias = -0.0006; s.normalBias = 0.04;
    s.camera.updateProjectionMatrix();
  }
  lights = new LightPool(scene, def, settings.q === 0 ? 5 : settings.q === 1 ? 8 : 12);
  weather = new Weather(def); weather.attach(scene);
  if (key === 'lab') buildPlatforms();
  for (const a of keep.values()) scene.add(a.root);
  for (const a of keep.values()) { a.have = false; }
  G.predicted = false;
  A.setAmbient(key === 'lab' ? 'lab' : env.audio);
}

function buildPlatforms() {
  platformGroup = new THREE.Group();
  for (const p of LAB_PLATFORMS) {
    const title = p.kind === 'map' ? MAP_NAMES[p.value] : MODE_NAMES[p.value];
    const sub = p.kind === 'map' ? MAP_DESC[p.value] : MODE_DESC[p.value];
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(p.r, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: 0x4fc3ff, fog: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; g.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 0.95, p.r * 0.95, 4.4, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    beam.position.y = 2.3; g.add(beam);
    const nm = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(title, { w: 512, h: 128, fg: '#e8f6ff', alpha: true, font: 'bold 70px Arial, sans-serif' }), transparent: true, depthWrite: false }));
    nm.scale.set(3.6, 0.9, 1); nm.position.y = 4.9; g.add(nm);
    const ds = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(sub, { w: 640, h: 80, fg: '#9ec4d8', alpha: true, font: '30px Arial, sans-serif' }), transparent: true, depthWrite: false }));
    ds.scale.set(4.4, 0.55, 1); ds.position.y = 4.35; g.add(ds);
    const cnt = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    cnt.scale.set(1.6, 1.6, 1); cnt.position.y = 3.4; g.add(cnt);
    const light = new THREE.PointLight(0x4fc3ff, 0, 7, 2); light.position.y = 1.5; g.add(light);
    platformLabels.set(p.id, { sprite: cnt, ring, beam, light, last: -1, kind: p.kind, value: p.value, g });
    platformGroup.add(g);
  }
  scene.add(platformGroup);
  updatePlatformLabels(null, true);
}
function updatePlatformLabels(votes, force) {
  for (const [, o] of platformLabels) {
    const active = (o.kind === 'map' && G.phase === 'voteMap') || (o.kind === 'mode' && G.phase === 'voteMode');
    const n = votes && active ? votes[o.value] || 0 : -1;
    const key = active ? n : -2;
    if (o.last === key && !force) continue;
    o.last = key;
    o.sprite.visible = active;
    if (active) {
      if (o.sprite.material.map) o.sprite.material.map.dispose();
      o.sprite.material.map = textTexture(String(n), { w: 128, h: 128, fg: n > 0 ? '#4dffa0' : '#7a96a4', alpha: true, font: 'bold 110px Arial, sans-serif' });
      o.sprite.material.needsUpdate = true;
    }
    o.ring.material.color.setHex(active ? (n > 0 ? 0x4dffa0 : 0x4fc3ff) : 0x2a5a70);
    o.beam.material.opacity = active ? 0.07 + Math.min(n, 5) * 0.05 : 0.02;
    o.light.intensity = active ? 6 + n * 4 : 0;
    o.light.color.setHex(n > 0 ? 0x4dffa0 : 0x4fc3ff);
  }
}

function removeAvatar(id) {
  const a = G.avatars.get(id);
  if (a) { scene.remove(a.root); a.dispose(); G.avatars.delete(id); }
}
function getAvatar(id) {
  let a = G.avatars.get(id);
  if (!a) {
    const info = G.roster.find((p) => p.id === id) || { id, name: '???', color: id };
    a = new Avatar(info);
    a.stepCb = (mon) => {
      if (id === G.you) A.step(mon ? 0.5 : 0.18, 0, mon);
      else { const d = Math.hypot(a.root.position.x - G.body.x, a.root.position.z - G.body.z); if (d < 22) A.step((mon ? 0.55 : 0.2) * (1 - d / 22), panFor(a.root.position.x, a.root.position.z), mon); }
    };
    scene.add(a.root);
    G.avatars.set(id, a);
  }
  return a;
}

// ---------------- снимки ----------------
let lastLocalTime = performance.now();
function onSnapshot(m) {
  G.lastSnap = performance.now();
  G.snapRem = m.rem; G.votes = m.v; G.aliveSurv = m.alive; G.monsterWait = m.mt;
  if (m.me) { G.hp = m.me.hp; G.boost = m.me.boost; G.slashCd = m.me.sc; }
  const seen = new Set();
  for (const [id, x, y, z, yaw, spd, fl] of m.p) {
    seen.add(id);
    const a = getAvatar(id);
    const alive = !!(fl & 1), mon = !!(fl & 2);
    a.alive = alive; a.speed = spd; a.grounded = !!(fl & 64); a.tYaw = yaw; a.serverPos = [x, y, z];
    if (fl & 4 && a.slashT <= 0 && id !== G.you) a.startSlash();
    if (!(fl & 8) && a.transT < 0) a.setForm(mon ? 'monster' : 'human');
    else if (fl & 8 && a.transT < 0 && a.form !== 'monster') a.startTransform(1.6);
    a.online = !!(fl & 16);
    a.frozen = !!(fl & 32);
    if (!a.have) { a.root.position.set(x, y, z); a.have = true; a.yaw = yaw; }
    if (id === G.you) {
      const myMon = mon || !!(fl & 8);
      G.myForm = mon ? 'monster' : 'human';
      G.frozen = !!(fl & 32);
      G.alive = alive;
      reconcile(x, y, z, !!(fl & 64), mon);
    }
  }
  for (const id of [...G.avatars.keys()]) if (!seen.has(id)) removeAvatar(id);
  updatePlatformLabels(m.v);
  // голоса возле имён
  if (G.phase === 'voteMap' || G.phase === 'voteMode') for (const li of $('plist').children) {
    const id = +li.dataset.id; const a = G.avatars.get(id); let v = li.querySelector('.vote');
    const txt = a && a.voteTxt;
    if (txt) { if (!v) { v = document.createElement('span'); v.className = 'vote'; li.append(v); } v.textContent = txt; } else if (v && v.textContent !== 'нет связи') v.remove();
  }
}
function reconcile(x, y, z, ground, mon) {
  const b = G.body;
  if (!G.predicted) { b.x = x; b.y = y; b.z = z; b.vx = b.vy = b.vz = 0; G.predicted = true; return; }
  const dx = x - b.x, dy = y - b.y, dz = z - b.z, d = Math.hypot(dx, dy, dz);
  if (d > 2.2) { b.x = x; b.y = y; b.z = z; return; }
  const k = d > 0.8 ? 0.35 : 0.08;
  b.x += dx * k; b.z += dz * k; b.y += dy * (Math.abs(dy) > 0.5 ? 0.3 : 0.12);
}

// ---------------- ввод ----------------
const keys = new Set();
const jy = { id: null, x: 0, y: 0 };
function updateControlsVisibility() {
  const inPlay = G.phase === 'play' || G.phase === 'intro';
  $('btnSlash').classList.toggle('hidden', !(inPlay && G.alive && ((G.role === 'monster') || (G.role === 'shifter' && G.myForm === 'monster'))));
  $('btnTransform').classList.toggle('hidden', !(inPlay && G.alive && G.role === 'shifter' && G.myForm === 'human'));
  $('hpWrap').classList.toggle('hidden', !(inPlay && G.alive));
  $('alive').classList.toggle('hidden', !(G.phase === 'play'));
  $('specBar').classList.toggle('hidden', !(G.phase === 'play' && !G.alive));
}
function doAction(act, down) {
  if (!down) return;
  A.initAudio();
  if (act === 'run') { send({ t: 'tap' }); G.boostLocal = (G.boostLocal || 0) + PHYS.TAP_GAIN; G.lastTapLocal = performance.now() / 1000; }
  else if (act === 'jump') G.jumpHeld = true;
  else if (act === 'slash') {
    if (G.slashCd <= 0) send({ t: 'slash', yaw: G.face });
  } else if (act === 'transform') send({ t: 'transform' });
}
document.querySelectorAll('.act').forEach((b) => {
  const act = b.dataset.act;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); b.classList.add('pressed'); doAction(act, true); if (act === 'jump') G.jumpBtn = true; });
  const up = (e) => { b.classList.remove('pressed'); if (act === 'jump') G.jumpBtn = false; };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
});

// джойстик
{
  const zone = $('joyZone'), base = $('joyBase'), knob = $('joyKnob');
  let cx = 0, cy = 0, R = 60;
  const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px,${dy}px)`; };
  zone.addEventListener('pointerdown', (e) => {
    if (jy.id !== null) return;
    e.preventDefault(); zone.setPointerCapture(e.pointerId);
    jy.id = e.pointerId;
    const r = base.getBoundingClientRect();
    R = r.width / 2;
    // плавающий джойстик: центр там, где касание, но в пределах зоны
    cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    const dx = e.clientX - cx, dy = e.clientY - cy;
    if (Math.hypot(dx, dy) > R * 1.6) { // касание далеко от базы — переносим базу
      base.style.left = Math.max(8, e.clientX - R) + 'px'; base.style.bottom = Math.max(8, window.innerHeight - e.clientY - R) + 'px';
      const r2 = base.getBoundingClientRect(); cx = r2.left + R; cy = r2.top + R;
    }
    moveJoy(e);
  });
  const moveJoy = (e) => {
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
    setKnob(dx, dy);
    const n = Math.min(1, d / R), dead = 0.12;
    const m = n < dead ? 0 : (n - dead) / (1 - dead);
    jy.x = d > 0 ? (dx / Math.max(d, 1e-6)) * m : 0;
    jy.y = d > 0 ? (-dy / Math.max(d, 1e-6)) * m : 0;
  };
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === jy.id) moveJoy(e); });
  const end = (e) => {
    if (e.pointerId !== jy.id) return;
    jy.id = null; jy.x = jy.y = 0; setKnob(0, 0);
    base.style.left = ''; base.style.bottom = '';
  };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
}

// камера: перетаскивание по свободной области экрана / мышь с pointer lock
{
  let lookId = null, lx = 0, ly = 0;
  const lookArea = canvas;
  const applyLook = (dx, dy) => {
    const s = (settings.sens / 100) * 0.0055;
    G.yaw -= dx * s;
    G.pitch = Math.max(-0.35, Math.min(1.2, G.pitch + dy * s * (settings.invert ? -1 : 1)));
  };
  lookArea.addEventListener('pointerdown', (e) => {
    if (!G.inGame) return;
    A.initAudio();
    if (e.pointerType === 'mouse') {
      if (document.pointerLockElement !== canvas) { try { canvas.requestPointerLock?.(); } catch { /* ignore */ } }
      else if (e.button === 0) doAction(G.role !== 'survivor' && G.myForm === 'monster' ? 'slash' : 'run', true);
      return;
    }
    if (lookId !== null) return;
    lookId = e.pointerId; lx = e.clientX; ly = e.clientY; lookArea.setPointerCapture(e.pointerId);
    if (!G.alive && G.phase === 'play') cycleSpectate();
  });
  lookArea.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { if (document.pointerLockElement === canvas) applyLook(e.movementX, e.movementY); return; }
    if (e.pointerId !== lookId) return;
    applyLook(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY;
  });
  const end = (e) => { if (e.pointerId === lookId) lookId = null; };
  lookArea.addEventListener('pointerup', end); lookArea.addEventListener('pointercancel', end);
  $('specBar').addEventListener('pointerdown', (e) => { e.preventDefault(); cycleSpectate(); });
  document.addEventListener('pointerlockchange', () => {});
}
function cycleSpectate() {
  const ids = [...G.avatars.values()].filter((a) => a.alive && a.id !== G.you).map((a) => a.id);
  if (!ids.length) { G.spectate = 0; return; }
  const i = ids.indexOf(G.spectate);
  G.spectate = ids[(i + 1) % ids.length];
}

window.addEventListener('keydown', (e) => {
  if (!G.inGame || e.target.tagName === 'INPUT') return;
  if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
  keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); G.jumpHeld = true; }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyR') doAction('run', true);
  if (e.code === 'KeyF' || e.code === 'KeyQ') doAction('slash', true);
  if (e.code === 'KeyE' || e.code === 'KeyT') doAction('transform', true);
  if (e.code === 'Tab') { e.preventDefault(); if (!G.alive) cycleSpectate(); }
  if (e.code === 'Enter' && G.phase === 'lobby' && G.host === G.you) $('btnStart').click();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('contextmenu', (e) => e.preventDefault());
// запрет масштабирования двойным тапом / жестами
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

// ---------------- звук/эффекты ----------------
function panFor(x, z) {
  const dx = x - camera.position.x, dz = z - camera.position.z;
  const rx = Math.cos(G.yaw) * -1, rz = Math.sin(G.yaw);
  const d = Math.hypot(dx, dz) || 1;
  return Math.max(-1, Math.min(1, ((dx * rx + dz * rz) / d) * 0.8));
}
const floaters = [];
function floatText(text, x, y, z) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(text, { w: 256, h: 96, fg: '#ffd84a', alpha: true, font: 'bold 80px Arial, sans-serif' }), transparent: true, depthTest: false }));
  sp.scale.set(2.4, 0.9, 1); sp.position.set(x, y, z); sp.renderOrder = 20; scene.add(sp);
  floaters.push({ sp, t: 0 });
}

// ---------------- миникарта ----------------
const mm = $('minimap'), mmc = mm.getContext('2d');
let mmWalls = null, mmKey = null, mmT = 0;
function mmPrepare() {
  mmWalls = [];
  for (const b of G.def.boxes) {
    if (!b.s || b.h < 0.9 || b.h > 12 || !b.m) continue;
    if (b.w > 45 && b.d > 18) continue;
    mmWalls.push(b);
  }
  mmKey = G.sceneKey;
}
function drawMinimap(t) {
  if (!G.def) return;
  if (mmKey !== G.sceneKey) mmPrepare();
  const W = mm.width, c = W / 2, R = 26; // радиус обзора в метрах
  const sc = c / R;
  mmc.clearRect(0, 0, W, W);
  mmc.save();
  mmc.beginPath(); mmc.arc(c, c, c - 2, 0, 7); mmc.clip();
  mmc.fillStyle = 'rgba(6,14,18,0.85)'; mmc.fillRect(0, 0, W, W);
  const me = G.body, ry = G.yaw;
  // вращаем карту так, чтобы «вперёд» камеры было вверх
  mmc.translate(c, c); mmc.rotate(ry); mmc.scale(sc, sc);
  mmc.translate(-me.x, -me.z);
  const lvl = me.y;
  mmc.fillStyle = '#3d5a6a';
  for (const b of mmWalls) {
    if (b.x + b.w / 2 < me.x - R * 1.5 || b.x - b.w / 2 > me.x + R * 1.5 || b.z + b.d / 2 < me.z - R * 1.5 || b.z - b.d / 2 > me.z + R * 1.5) continue;
    if (b.y > lvl + 2.6 || b.y + b.h < lvl - 0.2) continue;
    mmc.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
  }
  // границы и важные места
  mmc.font = `${Math.round(7 / sc * 2.1)}px sans-serif`; mmc.textAlign = 'center';
  for (const p of G.def.pois) {
    mmc.fillStyle = '#ffd84a';
    mmc.beginPath(); mmc.arc(p.x, p.z, 0.9, 0, 7); mmc.fill();
  }
  // платформы лаборатории
  if (G.sceneKey === 'lab') for (const p of LAB_PLATFORMS) { mmc.strokeStyle = '#4fc3ff'; mmc.lineWidth = 0.35; mmc.beginPath(); mmc.arc(p.x, p.z, p.r, 0, 7); mmc.stroke(); }
  // игроки
  const iAmMon = G.role !== 'survivor' && G.myForm === 'monster';
  for (const a of G.avatars.values()) {
    if (a.id === G.you || !a.alive) continue;
    const pos = a.root.position;
    const d = Math.hypot(pos.x - me.x, pos.z - me.z);
    const isMon = a.form === 'monster' || a.transT >= 0;
    if (isMon) {
      // монстра видно, если он близко (ближе 18 м) или если сам игрок — монстр (союзник)
      if (!(iAmMon || d < 18)) continue;
      const pulse = 1 + Math.sin(t * 8) * 0.2;
      mmc.fillStyle = '#ff3b30'; mmc.beginPath(); mmc.arc(pos.x, pos.z, 1.5 * pulse, 0, 7); mmc.fill();
      mmc.strokeStyle = 'rgba(255,60,40,.5)'; mmc.lineWidth = 0.3; mmc.beginPath(); mmc.arc(pos.x, pos.z, 2.6 * pulse, 0, 7); mmc.stroke();
    } else if (G.phase === 'play' && iAmMon) {
      mmc.fillStyle = '#9ee7ff'; mmc.beginPath(); mmc.arc(pos.x, pos.z, 1.0, 0, 7); mmc.fill();
    } else {
      mmc.fillStyle = '#' + PLAYER_COLORS[a.color % PLAYER_COLORS.length].toString(16).padStart(6, '0');
      mmc.beginPath(); mmc.arc(pos.x, pos.z, 1.0, 0, 7); mmc.fill();
    }
  }
  mmc.restore();
  // игрок — стрелка в центре
  mmc.save(); mmc.translate(c, c);
  mmc.fillStyle = iAmMon ? '#ff5a4a' : '#4dffa0'; mmc.strokeStyle = '#000'; mmc.lineWidth = 2;
  mmc.beginPath(); mmc.moveTo(0, -11); mmc.lineTo(8, 9); mmc.lineTo(0, 4); mmc.lineTo(-8, 9); mmc.closePath(); mmc.fill(); mmc.stroke();
  mmc.restore();
  // «С» (север)
  const nx = c - Math.sin(-ry) * (c - 14), ny = c - Math.cos(-ry) * (c - 14);
  mmc.fillStyle = '#fff'; mmc.font = 'bold 20px sans-serif'; mmc.textAlign = 'center'; mmc.textBaseline = 'middle';
  mmc.fillText('С', nx, ny);
}

// ---------------- главный цикл ----------------
const clock = new THREE.Clock();
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camInit = false, footTimer = 0, lastGround = true, lastVy = 0, inputAcc = 0, hudAcc = 0;

function gatherMove() {
  let fx = 0, fy = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) fy += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fy -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) fx += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) fx -= 1;
  const l = Math.hypot(fx, fy);
  if (l > 1) { fx /= l; fy /= l; }
  if (Math.abs(jy.x) + Math.abs(jy.y) > 0) { fx = jy.x; fy = jy.y; }
  return [fx, fy];
}

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;
  if (!G.inGame || !G.def) { renderer.render(scene, camera); return; }
  const def = G.def;
  const me = G.body;
  const myAv = G.avatars.get(G.you);
  const mon = G.myForm === 'monster';
  const dims = mon ? BODY.monster : BODY.human;
  const canMove = G.alive && !G.frozen && !G.transformBusy && G.phase !== 'results' && G.phase !== 'intro' && G.phase !== 'announce' && G.predicted;
  const playing = G.phase === 'play';

  // направление движения относительно камеры
  const [mx, my] = gatherMove();
  const fwdX = Math.sin(G.yaw), fwdZ = Math.cos(G.yaw), rX = -Math.cos(G.yaw), rZ = Math.sin(G.yaw);
  const wx = fwdX * my + rX * mx, wz = fwdZ * my + rZ * mx;
  const wl = Math.hypot(wx, wz);
  if (wl > 0.05) G.face = Math.atan2(wx, wz);
  if (G.role !== 'survivor' && mon && (G.slashCd > 0.9)) { /* во время удара направление держим */ }
  const jump = G.jumpHeld || G.jumpBtn || keys.has('Space');

  // локальное предсказание движения
  if (G.predicted) {
    G.boostLocal = decayBoost(G.boostLocal || 0, dt, performance.now() / 1000 - (G.lastTapLocal || 0));
    // скорость берём по серверному значению boost, плавно подмешивая локальный для отзывчивости
    const bst = Math.max(G.boost, G.boostLocal || 0);
    const speed = speedOf(bst, mon, G.hp);
    const inp = canMove ? { mx: wx, mz: wz, jump } : { mx: 0, mz: 0, jump: false };
    const wasGround = me.onGround;
    const impact = stepBody(me, inp, dt, def.solids, dims, speed);
    if (impact > 4 && !wasGround) { A.thud(Math.min(0.8, impact / 14)); if (impact > PHYS.FALL_SAFE) { G.shake = 0.35; $('vignette').className = 'dmg'; setTimeout(() => ($('vignette').className = ''), 300); } }
    G.jumpHeld = false;
    if (G.lastGround && !me.onGround && me.vy > 3) A.jump();
    G.lastGround = me.onGround;
  }
  // отправка ввода
  inputAcc += dt;
  if (inputAcc >= 1 / 30 && G.connected) {
    inputAcc = 0;
    send({ t: 'in', mx: canMove ? +wx.toFixed(3) : 0, mz: canMove ? +wz.toFixed(3) : 0, jump: !!jump && canMove, fy: +G.face.toFixed(3) });
  }

  // аватары
  const k = 1 - Math.exp(-dt * 16);
  for (const a of G.avatars.values()) {
    a.root.visible = a.alive && a.online !== false || a.id === G.you && G.alive;
    if (!a.have) continue;
    if (a.id === G.you && G.predicted) {
      a.root.position.set(me.x, me.y, me.z);
      a.tYaw = G.face;
    } else if (a.serverPos) {
      const p = a.root.position;
      p.x += (a.serverPos[0] - p.x) * k; p.y += (a.serverPos[1] - p.y) * k; p.z += (a.serverPos[2] - p.z) * k;
    }
    a.update(dt, t);
    // имя: показываем рядом; монстру — скрываем, чтобы не мешало
    a.tag.visible = a.id !== G.you && (a.root.position.distanceTo(camera.position) < 14 || G.phase === 'lobby' || G.phase === 'voteMap' || G.phase === 'voteMode');
    if (G.phase === 'play' && a.form === 'monster') a.tag.visible = false;
  }
  // подписи голосов в списке
  if (G.phase === 'voteMap' || G.phase === 'voteMode') {
    const kind = G.phase === 'voteMap' ? 'map' : 'mode';
    for (const a of G.avatars.values()) {
      let txt = '';
      for (const p of LAB_PLATFORMS) if (p.kind === kind && Math.hypot(a.root.position.x - p.x, a.root.position.z - p.z) < p.r && a.root.position.y < 0.6) txt = (kind === 'map' ? MAP_NAMES : MODE_NAMES)[p.value];
      a.voteTxt = txt;
    }
  } else for (const a of G.avatars.values()) a.voteTxt = '';

  // камера
  let target = myAv && G.alive ? me : null;
  let tHeight = mon ? 2.1 : 1.55;
  let specAv = null;
  if (!target) {
    specAv = G.avatars.get(G.spectate);
    if (!specAv || !specAv.alive) { cycleSpectate(); specAv = G.avatars.get(G.spectate); }
    if (specAv) { target = specAv.root.position; tHeight = specAv.form === 'monster' ? 2.1 : 1.55; $('specName').textContent = specAv.name; }
    else target = me;
  }
  const dist = mon ? 6.4 : 4.4;
  const cp = Math.cos(G.pitch), sp = Math.sin(G.pitch);
  const ox = -Math.sin(G.yaw) * cp, oy = sp, oz = -Math.cos(G.yaw) * cp;
  const hx = target.x, hy = target.y + tHeight, hz = target.z;
  let d = rayHit(hx, hy, hz, ox, oy, oz, dist + 0.3, def.solids) - 0.35;
  d = Math.max(0.6, Math.min(dist, d));
  G.camDist += (d - G.camDist) * Math.min(1, dt * (d < G.camDist ? 25 : 4));
  camPos.set(hx + ox * G.camDist, Math.max(0.3, hy + oy * G.camDist), hz + oz * G.camDist);
  if (G.shake > 0) { G.shake = Math.max(0, G.shake - dt * 1.6); camPos.x += (Math.random() - 0.5) * G.shake * 0.4; camPos.y += (Math.random() - 0.5) * G.shake * 0.4; }
  camera.position.copy(camPos);
  camLook.set(hx, hy + 0.25, hz);
  camera.lookAt(camLook);

  // свет и погода
  if (lights) lights.update(hx, hy, hz, t);
  if (moon && G.def.env.moon) {
    moon.target.position.set(hx, 0, hz);
    moon.position.set(hx + G.def.env.moon.dir[0] * 60, G.def.env.moon.dir[1] * 60, hz + G.def.env.moon.dir[2] * 60);
  }
  if (weather) weather.update(dt, camera.position);
  if (sky) sky.position.set(camera.position.x, 0, camera.position.z);
  // анимация платформ
  for (const [, o] of platformLabels) { o.beam.rotation.y += dt * 0.4; o.sprite.position.y = 3.4 + Math.sin(t * 2) * 0.08; }
  // всплывающие надписи
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i]; f.t += dt; f.sp.position.y += dt * 0.8; f.sp.material.opacity = Math.max(0, 1 - f.t / 1.6);
    if (f.t > 1.6) { scene.remove(f.sp); f.sp.material.map.dispose(); f.sp.material.dispose(); floaters.splice(i, 1); }
  }

  // угроза: сердцебиение и виньетка при близости монстра
  if (playing && G.alive && G.role === 'survivor') {
    let best = 99;
    for (const a of G.avatars.values()) if (a.id !== G.you && a.alive && (a.form === 'monster' || a.transT >= 0)) best = Math.min(best, Math.hypot(a.root.position.x - me.x, a.root.position.z - me.z));
    const near = best < 16;
    A.heartbeat(near ? 1.1 + (1 - best / 16) * 2 : 0);
    if (!$('vignette').className.includes('dmg')) $('vignette').className = best < 9 ? 'danger' : '';
    if (best < 13 && Math.random() < dt * 0.25) A.growl(0.25 * (1 - best / 13), 0, 0.9, 0.9);
  } else if (!(G.phase === 'play')) { A.heartbeat(0); if (!$('vignette').className.includes('dmg')) $('vignette').className = ''; }

  // HUD (10 Гц)
  hudAcc += dt;
  if (hudAcc > 0.1) {
    hudAcc = 0;
    drawMinimap(t);
    const rem = Math.max(0, G.phaseEnd - performance.now() / 1000);
    const showTimer = G.phase !== 'lobby' && G.phase !== 'results' && G.phaseEnd > 0;
    $('timer').textContent = showTimer ? fmt(rem) : '';
    $('timer').classList.toggle('low', showTimer && rem < 10 && rem > 0);
    if (G.phase === 'play') {
      $('alive').textContent = `Выживших: ${G.aliveSurv}`;
      if (G.monsterWait > 0.3 && G.alive) { showCenter(G.role === 'survivor' ? 'МОНСТР ПРОСЫПАЕТСЯ…' : 'ГОТОВЬСЯ…', `${Math.ceil(G.monsterWait)}`, 600); }
    }
    $('hpBar').style.width = G.hp + '%';
    $('hpBar').style.background = G.hp < 35 ? 'linear-gradient(90deg,#e5322d,#ff8a4a)' : '';
    $('hpTxt').textContent = Math.round(G.hp);
    $('btnSlash').classList.toggle('cd', G.slashCd > 0.05);
    updateControlsVisibility();
    $('btnRun').querySelector('span').textContent = (G.boost > 0.15) ? 'БЕГ ×' + (1 + G.boost * 0.6).toFixed(1) : 'БЕГ';
  }
  renderer.render(scene, camera);
}
function fmt(s) { const m = Math.floor(s / 60), r = Math.floor(s % 60); return `${m}:${String(r).padStart(2, '0')}`; }

// автоматическое возвращение после перезагрузки страницы
window.addEventListener('load', async () => {
  applyQuality();
  const code = sess.get('code'), token = sess.get('token');
  if (code && token) {
    try { await connect({ t: 'rejoin', code, token }); } catch { /* останемся в меню */ }
  }
});
window.addEventListener('beforeunload', () => { /* сессию сохраняем, чтобы вернуться по токену */ });
document.addEventListener('visibilitychange', () => { if (!document.hidden && G.inGame && !G.connected) scheduleReconnect(); });
window.__btm = G; // для отладки
applyQuality();
frame();
