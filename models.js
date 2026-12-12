// Модели: человек и монстр (процедурные), анимации ходьбы/бега/удара/превращения. Без крови.
import * as THREE from 'three';
import { textTexture } from './textures.js';

export const PLAYER_COLORS = [0xe0483c, 0x3b82f6, 0x22c55e, 0xf5c518, 0xa855f7, 0xf97316, 0x14b8a6, 0xec4899, 0x9ca3af, 0x84cc16];
const SKIN = [0xf1c9a5, 0xd9a27a, 0xb87c55, 0x8a5a3a, 0xf3d3b8, 0x5e3b25, 0x8fd18a, 0x9ab8e8];
// Палитры кастомизации (индексы совпадают с LOOK_LIMITS в core.js)
export const LOOK = {
  shirt: [...PLAYER_COLORS, 0xf2f2f2, 0x1a1c20],
  pants: [0x2b3140, 0x1d3a6b, 0x111111, 0x5a4632, 0x7a1f1f, 0x2f5d3a, 0xd8d2c0, 0x5b2a86],
  skin: SKIN,
  hairc: [0x2a1c12, 0x0d0d0d, 0x7a4a22, 0xe8c46a, 0xc4441c, 0xe8e8e8, 0x3b82f6, 0xec4899],
  trail: [0x4fc3ff, 0xff3b30, 0x4dffa0, 0xffd84a, 0xc28bff, 0xff7ad9, 0xffffff],
  mskin: [0x1b1e22, 0x3a1416, 0x14301e, 0x1e1840, 0x44403a],
  meye: [0xff2a14, 0x39ff6a, 0x3ab8ff, 0xc24bff, 0xffd02a],
};
export const LOOK_NAMES = {
  hair: ['Лысый', 'Короткие', 'Длинные', 'Ирокез', 'Шипы', 'Афро'],
  hat: ['Нет', 'Кепка', 'Шапка', 'Цилиндр', 'Корона', 'Наушники', 'Рожки'],
  face: ['Нет', 'Очки', 'Тёмные очки', 'Бандана'],
  back: ['Нет', 'Рюкзак', 'Плащ', 'Крылья'],
};
export function shirtColor(look, color) {
  return look && look.shirt >= 0 ? LOOK.shirt[look.shirt] : PLAYER_COLORS[color % PLAYER_COLORS.length];
}
export function trailColor(look) { return LOOK.trail[(look && look.trail) || 0] || LOOK.trail[0]; }

const matCache = {};
function M(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!matCache[k]) matCache[k] = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.7, metalness: o.m ?? 0, emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1, flatShading: !!o.flat });
  return matCache[k];
}
function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}
// конечность: группа с шарниром наверху, меш свисает вниз
function limb(geo, mat, len, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const m = mesh(geo, mat, 0, -len / 2, 0);
  g.add(m);
  return g;
}

export function createHuman(color, seed = 0, look = {}) {
  const root = new THREE.Group();
  const shirtHex = shirtColor(look, color);
  const body = M(shirtHex);
  const pants = M(LOOK.pants[look.pants || 0]);
  const skin = M(look.skin >= 0 ? SKIN[look.skin] : SKIN[seed % 5], { r: 0.8 }), shoe = M(0x16181c);
  const hairM = M(LOOK.hairc[look.hairc || 0], { r: 0.9 });
  const hip = new THREE.Group(); hip.position.y = 0.92; root.add(hip);
  const torso = mesh(new THREE.BoxGeometry(0.5, 0.62, 0.28), body, 0, 0.35, 0); hip.add(torso);
  // ремень
  hip.add(mesh(new THREE.BoxGeometry(0.52, 0.07, 0.3), M(0x15171b), 0, 0.06, 0, false));
  const head = new THREE.Group(); head.position.set(0, 0.8, 0); hip.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.17, 16, 12), skin, 0, 0.1, 0));
  for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.025, 8, 6), M(0x101010), s * 0.065, 0.11, 0.15, false));
  // причёска
  const hair = look.hair ?? 1;
  const cap = () => mesh(new THREE.SphereGeometry(0.178, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), hairM, 0, 0.12, -0.01);
  if (hair === 1) head.add(cap());
  else if (hair === 2) { head.add(cap()); head.add(mesh(new THREE.BoxGeometry(0.34, 0.36, 0.1), hairM, 0, -0.02, -0.13)); }
  else if (hair === 3) { head.add(mesh(new THREE.BoxGeometry(0.07, 0.14, 0.36), hairM, 0, 0.29, -0.02)); }
  else if (hair === 4) {
    head.add(cap());
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2, c = mesh(new THREE.ConeGeometry(0.05, 0.16, 5), hairM, Math.cos(a) * 0.09, 0.3, Math.sin(a) * 0.09 - 0.02);
      c.rotation.z = -Math.cos(a) * 0.6; c.rotation.x = Math.sin(a) * 0.6; head.add(c);
    }
  } else if (hair === 5) { const af = mesh(new THREE.SphereGeometry(0.25, 14, 10), hairM, 0, 0.19, -0.04); af.scale.set(1, 0.9, 1); head.add(af); }
  // шапки
  const hatY = hair === 5 ? 0.1 : hair === 3 ? 0.04 : 0;
  const hat = look.hat || 0;
  if (hat === 1) {
    head.add(mesh(new THREE.SphereGeometry(0.185, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), body, 0, 0.14 + hatY, 0));
    head.add(mesh(new THREE.BoxGeometry(0.26, 0.025, 0.18), body, 0, 0.15 + hatY, 0.2));
  } else if (hat === 2) {
    const b = mesh(new THREE.SphereGeometry(0.19, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), body, 0, 0.1 + hatY, 0); b.scale.y = 1.25; head.add(b);
    head.add(mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.07, 16), M(0xeeeeee), 0, 0.12 + hatY, 0));
    head.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), M(0xeeeeee), 0, 0.37 + hatY, 0));
  } else if (hat === 3) {
    const blk = M(0x121214, { r: 0.4 });
    head.add(mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.025, 20), blk, 0, 0.23 + hatY, 0));
    head.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 20), blk, 0, 0.39 + hatY, 0));
    head.add(mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.05, 20), M(0xb0182a), 0, 0.27 + hatY, 0));
  } else if (hat === 4) {
    const gold = M(0xffc83a, { m: 0.8, r: 0.25, e: 0x664400, ei: 0.6 });
    head.add(mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.09, 16, 1, true), gold, 0, 0.3 + hatY, 0));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; head.add(mesh(new THREE.ConeGeometry(0.03, 0.09, 4), gold, Math.cos(a) * 0.145, 0.39 + hatY, Math.sin(a) * 0.145)); }
    head.add(mesh(new THREE.SphereGeometry(0.025, 8, 6), M(0xff2a4a, { e: 0xff0030, ei: 1.5 }), 0, 0.3 + hatY, 0.15, false));
  } else if (hat === 5) {
    const band = mesh(new THREE.TorusGeometry(0.2, 0.018, 6, 20, Math.PI), M(0x202226), 0, 0.1, 0); head.add(band);
    for (const s of [-1, 1]) {
      const cup = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 14), M(0x2a2d33), s * 0.19, 0.08, 0); cup.rotation.z = Math.PI / 2; head.add(cup);
      const led = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.065, 12), M(0x4fc3ff, { e: 0x2090ff, ei: 1.2 }), s * 0.2, 0.08, 0, false); led.rotation.z = Math.PI / 2; head.add(led);
    }
  } else if (hat === 6) {
    const red = M(0xd0201a, { r: 0.4, e: 0x400000 });
    for (const s of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(0.04, 0.16, 8), red, s * 0.1, 0.3 + hatY, 0.02); h.rotation.z = -s * 0.35; head.add(h); }
  }
  // лицо
  const face = look.face || 0;
  if (face === 1) {
    const fr = M(0x1a1a1a, { m: 0.5, r: 0.3 });
    for (const s of [-1, 1]) head.add(mesh(new THREE.TorusGeometry(0.042, 0.009, 6, 14), fr, s * 0.065, 0.11, 0.165, false));
    head.add(mesh(new THREE.BoxGeometry(0.04, 0.01, 0.01), fr, 0, 0.115, 0.168, false));
  } else if (face === 2) {
    head.add(mesh(new THREE.BoxGeometry(0.27, 0.065, 0.03), M(0x050505, { m: 0.9, r: 0.1 }), 0, 0.115, 0.16, false));
  } else if (face === 3) {
    head.add(mesh(new THREE.BoxGeometry(0.32, 0.12, 0.1), body, 0, 0.02, 0.12, false));
  }
  const armGeo = new THREE.CapsuleGeometry(0.065, 0.46, 4, 8), legGeo = new THREE.CapsuleGeometry(0.085, 0.62, 4, 8);
  const aL = limb(armGeo, body, 0.55, -0.34, 0.62, 0), aR = limb(armGeo, body, 0.55, 0.34, 0.62, 0);
  for (const a of [aL, aR]) { a.add(mesh(new THREE.SphereGeometry(0.075, 8, 6), skin, 0, -0.58, 0)); hip.add(a); }
  const lL = limb(legGeo, pants, 0.75, -0.14, 0.0, 0), lR = limb(legGeo, pants, 0.75, 0.14, 0.0, 0);
  for (const l of [lL, lR]) { l.add(mesh(new THREE.BoxGeometry(0.15, 0.1, 0.28), shoe, 0, -0.77, 0.05)); hip.add(l); }
  // спина
  const back = look.back || 0;
  let cape = null, wings = null;
  if (back === 1) {
    const bp = M(0x3a4a2a, { r: 0.85 });
    hip.add(mesh(new THREE.BoxGeometry(0.36, 0.42, 0.16), bp, 0, 0.36, -0.22));
    hip.add(mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), M(0x2e3b22), 0, 0.26, -0.32));
  } else if (back === 2) {
    cape = new THREE.Group(); cape.position.set(0, 0.64, -0.16); hip.add(cape);
    const cm = new THREE.MeshStandardMaterial({ color: new THREE.Color(shirtHex).multiplyScalar(0.55), roughness: 0.8, side: THREE.DoubleSide });
    cape.add(mesh(new THREE.BoxGeometry(0.5, 0.9, 0.02), cm, 0, -0.45, 0));
  } else if (back === 3) {
    wings = [];
    const wm = M(0xf4f6ff, { r: 0.6, e: 0x223344, ei: 0.5 });
    for (const s of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(s * 0.08, 0.5, -0.16); hip.add(w);
      for (let i = 0; i < 3; i++) { const f = mesh(new THREE.BoxGeometry(0.5 - i * 0.1, 0.09, 0.02), wm, s * (0.25 - i * 0.03), 0.12 - i * 0.1, 0); f.rotation.z = s * (0.35 - i * 0.18); w.add(f); }
      wings.push(w);
    }
  }
  root.userData = { hip, torso, head, aL, aR, lL, lR, kind: 'human', cape, wings };
  return root;
}

export function createMonster(look = {}) {
  const root = new THREE.Group();
  const base = new THREE.Color(LOOK.mskin[look.mskin || 0]);
  const skin = M(base.getHex(), { r: 0.85, flat: true }), skin2 = M(base.clone().offsetHSL(0, 0, 0.06).getHex(), { r: 0.8, flat: true });
  const bone = M(0xcfc8b4, { r: 0.5 });
  const eyeHex = LOOK.meye[look.meye || 0];
  // своя копия материала глаз: при превращении его яркость анимируется отдельно для каждого игрока
  const glow = new THREE.MeshStandardMaterial({ color: eyeHex, emissive: eyeHex, emissiveIntensity: 3, roughness: 0.3 });
  const hip = new THREE.Group(); hip.position.y = 1.25; root.add(hip);
  const chest = new THREE.Group(); chest.position.set(0, 0.35, 0); hip.add(chest);
  chest.add(mesh(new THREE.BoxGeometry(1.05, 0.85, 0.6), skin, 0, 0.3, 0));
  const shoulders = mesh(new THREE.BoxGeometry(1.55, 0.35, 0.65), skin2, 0, 0.62, -0.05); chest.add(shoulders);
  const hump = mesh(new THREE.SphereGeometry(0.42, 10, 8), skin2, 0, 0.82, -0.28); chest.add(hump);
  // позвоночные шипы
  for (let i = 0; i < 5; i++) { const sp = mesh(new THREE.ConeGeometry(0.07 - i * 0.006, 0.38 - i * 0.03, 5), bone, 0, 1.05 - i * 0.18, -0.5 - i * 0.02); sp.rotation.x = -0.6; chest.add(sp); }
  // голова
  const head = new THREE.Group(); head.position.set(0, 0.98, 0.24); chest.add(head);
  head.add(mesh(new THREE.BoxGeometry(0.46, 0.4, 0.52), skin2, 0, 0.14, 0.06));
  const jaw = new THREE.Group(); jaw.position.set(0, -0.02, 0.2); head.add(jaw);
  jaw.add(mesh(new THREE.BoxGeometry(0.4, 0.14, 0.46), skin, 0, -0.04, 0.02));
  for (let i = 0; i < 6; i++) { const t = mesh(new THREE.ConeGeometry(0.025, 0.12, 4), bone, -0.16 + i * 0.064, 0.05, 0.22); jaw.add(t); const t2 = mesh(new THREE.ConeGeometry(0.025, 0.12, 4), bone, -0.16 + i * 0.064, 0.0, 0.2); t2.rotation.x = Math.PI; t2.position.y = 0.14; head.add(t2); t2.position.set(-0.16 + i * 0.064, -0.02, 0.3); }
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), glow, s * 0.14, 0.2, 0.31, false));
    const horn = mesh(new THREE.ConeGeometry(0.07, 0.6, 6), bone, s * 0.22, 0.52, -0.05); horn.rotation.z = -s * 0.55; horn.rotation.x = -0.25; head.add(horn);
    const brow = mesh(new THREE.BoxGeometry(0.18, 0.05, 0.1), skin, s * 0.14, 0.29, 0.3); brow.rotation.z = s * 0.35; head.add(brow);
  }
  const eyeLight = new THREE.PointLight(eyeHex, 0.8, 6, 2); eyeLight.position.set(0, 0.2, 0.5); head.add(eyeLight);
  // длинные руки с когтями
  const armGeo = new THREE.CapsuleGeometry(0.11, 0.95, 4, 8);
  const mkArm = (s) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.82, 0.65, 0.0); chest.add(sh);
    sh.add(mesh(armGeo, skin, 0, -0.55, 0));
    const fore = new THREE.Group(); fore.position.set(0, -1.05, 0); sh.add(fore);
    fore.add(mesh(new THREE.CapsuleGeometry(0.13, 0.7, 4, 8), skin2, 0, -0.4, 0.04));
    for (let i = 0; i < 3; i++) { const c = mesh(new THREE.ConeGeometry(0.035, 0.42, 5), bone, (i - 1) * 0.075, -0.98, 0.1); c.rotation.x = 0.35; fore.add(c); }
    return { sh, fore };
  };
  const armL = mkArm(-1), armR = mkArm(1);
  // ноги
  const legGeo = new THREE.CapsuleGeometry(0.15, 0.75, 4, 8);
  const mkLeg = (s) => { const l = new THREE.Group(); l.position.set(s * 0.3, 0.0, 0); hip.add(l); l.add(mesh(legGeo, skin, 0, -0.55, 0)); l.add(mesh(new THREE.BoxGeometry(0.3, 0.14, 0.5), skin2, 0, -1.2, 0.1)); for (let i = 0; i < 3; i++) l.add(mesh(new THREE.ConeGeometry(0.035, 0.2, 5), bone, (i - 1) * 0.08, -1.2, 0.4)); return l; };
  const legL = mkLeg(-1), legR = mkLeg(1);
  hip.add(mesh(new THREE.BoxGeometry(0.8, 0.4, 0.5), skin2, 0, 0.0, 0));
  root.userData = { hip, chest, head, jaw, armL, armR, legL, legR, eyeLight, kind: 'monster', glow };
  root.scale.setScalar(1.05);
  return root;
}

// Освобождает геометрию (материалы общие и кэшируются, кроме уникальных — их тоже чистим)
function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material && !Object.values(matCache).includes(o.material)) o.material.dispose();
    if (o.isLight && o.dispose) o.dispose();
  });
}

export function nameSprite(name, color = '#ffffff') {
  const tex = textTexture(name, { w: 320, h: 64, fg: color, alpha: true, font: 'bold 38px Arial, sans-serif' });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  sp.scale.set(1.8, 0.36, 1);
  sp.renderOrder = 10;
  return sp;
}

// Игрок: оба тела + имя; пересчёт анимаций по скорости
export class Avatar {
  constructor(info) {
    this.id = info.id;
    this.name = info.name;
    this.color = info.color;
    this.look = info.look || {};
    this.lookKey = JSON.stringify(this.look);
    this.root = new THREE.Group();
    this.human = createHuman(info.color, info.id, this.look);
    this.monster = createMonster(this.look);
    this.root.add(this.human, this.monster);
    this.monster.visible = false;
    this.tag = nameSprite(info.name, '#ffffff');
    this.tag.position.y = 2.2;
    this.root.add(this.tag);
    this.pos = new THREE.Vector3(); this.have = false;
    this.yaw = 0; this.tYaw = 0;
    this.phase = 0; this.form = 'human'; this.slashT = 0; this.transT = -1; this.transDur = 1.6;
    this.speed = 0; this.grounded = true; this.alive = true; this.footAcc = 0; this.stepCb = null;
    this.glowT = 0;
  }
  // Перестраивает модели при смене внешнего вида (сохраняя текущую форму)
  setLook(look) {
    const key = JSON.stringify(look || {});
    if (key === this.lookKey) return;
    this.look = look || {}; this.lookKey = key;
    const hv = this.human.visible, mv = this.monster.visible, ms = this.monster.scale.x;
    this.root.remove(this.human, this.monster);
    disposeTree(this.human); disposeTree(this.monster);
    this.human = createHuman(this.color, this.id, this.look);
    this.monster = createMonster(this.look);
    this.human.visible = hv; this.monster.visible = mv; this.monster.scale.setScalar(ms);
    this.root.add(this.human, this.monster);
  }
  setName(n) { if (n !== this.name) { this.name = n; this.root.remove(this.tag); this.tag = nameSprite(n); this.tag.position.y = this.form === 'monster' ? 3.3 : 2.2; this.root.add(this.tag); } }
  startSlash() { this.slashT = 0.45; }
  startTransform(dur) { this.transT = 0; this.transDur = dur || 1.6; this.form = 'human'; }
  setForm(f) {
    if (this.form === f && this.transT < 0) return;
    this.form = f;
    if (this.transT < 0) {
      this.human.visible = f === 'human'; this.monster.visible = f === 'monster';
      this.tag.position.y = f === 'monster' ? 3.3 : 2.2;
    }
  }
  update(dt, t) {
    // поворот
    let dy = this.tYaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * Math.min(1, dt * 12);
    this.root.rotation.y = this.yaw;
    const mon = this.form === 'monster' || this.transT >= 0;
    // скорость удвоена: шаг длиннее, но частота ног растёт медленнее, чтобы бег не выглядел «мультяшно»
    const run = Math.min(2.6, this.speed / (mon ? 8 : 7.2));
    this.phase += dt * (mon ? 2.2 : 3.4) * Math.sqrt(this.speed * 2.2);
    const sw = Math.sin(this.phase), amp = this.grounded ? Math.min(1.15, this.speed / 4.5) : 0.2;
    let stepped = false;
    if (this.grounded && this.speed > 1.2) { this.footAcc += dt * this.speed; const stride = (mon ? 2.6 : 1.9) * (1 + Math.min(1.2, this.speed / 12)); if (this.footAcc > stride) { this.footAcc = 0; stepped = true; } }
    if (stepped && this.stepCb) this.stepCb(mon);
    // человек
    const h = this.human.userData;
    h.lL.rotation.x = sw * 0.9 * amp; h.lR.rotation.x = -sw * 0.9 * amp;
    h.aL.rotation.x = -sw * 0.8 * amp; h.aR.rotation.x = sw * 0.8 * amp;
    h.hip.position.y = 0.92 + Math.abs(Math.sin(this.phase)) * 0.04 * amp + (this.grounded ? 0 : 0.05);
    h.hip.rotation.x = Math.min(0.42, Math.max(0, run - 0.9) * 0.35);
    h.head.rotation.y = Math.sin(t * 0.7 + this.id) * 0.15 * Math.max(0, 1 - amp);
    if (h.cape) h.cape.rotation.x = 0.12 + Math.min(1.25, this.speed / 11) + Math.sin(t * 9 + this.id) * 0.05 * (0.3 + amp) + (this.grounded ? 0 : 0.35);
    if (h.wings) { const f = Math.sin(t * (this.grounded ? 3 : 18)) * (this.grounded ? 0.12 : 0.5); h.wings[0].rotation.y = -0.5 - f; h.wings[1].rotation.y = 0.5 + f; }
    // монстр: тяжёлая раскачка, ссутуленный, длинные руки волочатся
    const m = this.monster.userData;
    const mrun = Math.min(1.6, run);
    const bob = Math.abs(Math.sin(this.phase)) * 0.09 * amp;
    m.hip.position.y = 1.25 + bob + Math.sin(t * 1.6) * 0.02;
    m.hip.rotation.z = Math.sin(this.phase) * 0.08 * amp;
    m.hip.rotation.x = 0.25 + mrun * 0.18;
    m.chest.rotation.x = 0.12 + Math.sin(t * 1.3) * 0.02;
    m.chest.rotation.y = -Math.sin(this.phase) * 0.18 * amp;
    m.legL.rotation.x = sw * 0.85 * amp - 0.2; m.legR.rotation.x = -sw * 0.85 * amp - 0.2;
    m.legL.rotation.x -= m.hip.rotation.x * 0.8; m.legR.rotation.x -= m.hip.rotation.x * 0.8;
    const dragA = 0.35 + Math.sin(t * 1.1) * 0.05;
    m.armL.sh.rotation.x = -sw * 0.7 * amp - dragA + (mrun > 1.1 ? 0.5 : 0);
    m.armR.sh.rotation.x = sw * 0.7 * amp - dragA + (mrun > 1.1 ? 0.5 : 0);
    m.armL.fore.rotation.x = -0.4 - mrun * 0.3; m.armR.fore.rotation.x = -0.4 - mrun * 0.3;
    m.armL.sh.rotation.z = -0.15; m.armR.sh.rotation.z = 0.15;
    m.head.rotation.x = 0.2 + Math.sin(t * 2.2) * 0.04;
    m.head.rotation.y = Math.sin(t * 0.8 + this.id) * 0.25 * (1 - amp);
    m.jaw.rotation.x = 0.15 + (Math.sin(t * 3 + this.id) * 0.5 + 0.5) * 0.1 + (this.slashT > 0 ? 0.55 : 0);
    // удар
    if (this.slashT > 0) {
      this.slashT -= dt;
      const k = 1 - Math.max(0, this.slashT) / 0.45, sweep = Math.sin(Math.min(1, k) * Math.PI);
      m.armR.sh.rotation.x = -2.2 * sweep - 0.2; m.armR.sh.rotation.z = 0.6 - sweep * 1.1; m.armR.fore.rotation.x = -0.2;
      m.armL.sh.rotation.x = -1.8 * Math.sin(Math.min(1, Math.max(0, k - 0.25) / 0.75) * Math.PI) - 0.2;
      m.chest.rotation.y = (0.5 - k) * 0.9 * sweep;
      h.aR.rotation.x = -1.2 * sweep;
    }
    // превращение
    if (this.transT >= 0) {
      this.transT += dt;
      const k = Math.min(1, this.transT / this.transDur);
      const shake = Math.sin(t * 90) * 0.04 * (k < 0.85 ? 1 : (1 - k) * 6);
      this.root.position.x += shake; this.root.position.z += Math.cos(t * 77) * 0.04 * (k < 0.85 ? 1 : 0);
      if (k < 0.55) {
        this.human.visible = true; this.monster.visible = false;
        const s = 1 + k * 0.5; this.human.scale.set(s - 0.2 * k, s, s - 0.2 * k);
        h.hip.rotation.z = Math.sin(t * 40) * 0.1 * k; h.head.rotation.x = -k * 0.8;
      } else {
        this.human.visible = false; this.monster.visible = true;
        const kk = (k - 0.55) / 0.45, s = 0.55 + kk * 0.5 + Math.sin(kk * Math.PI) * 0.08;
        this.monster.scale.setScalar(s * 1.0);
        m.glow.emissiveIntensity = 3 + Math.sin(t * 50) * 2;
        m.head.rotation.x = -0.8 * (1 - kk) + 0.2; m.jaw.rotation.x = 0.8 * (1 - kk);
      }
      this.tag.position.y = 2.2 + k * 1.1;
      if (k >= 1) { this.transT = -1; this.human.scale.set(1, 1, 1); this.monster.scale.setScalar(1.05); this.setForm('monster'); this.human.visible = false; this.monster.visible = true; h.hip.rotation.z = 0; h.head.rotation.x = 0; }
    } else if (this.form === 'monster') {
      this.monster.scale.setScalar(1.05 + Math.sin(t * 1.5) * 0.008);
    }
  }
  dispose() {
    this.root.traverse((o) => { if (o.material && o.material.map && o.isSprite) o.material.map.dispose(); });
    disposeTree(this.human); disposeTree(this.monster);
  }
}
