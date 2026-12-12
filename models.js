// Модели: человек и монстр (процедурные), анимации ходьбы/бега/удара/превращения. Без крови.
import * as THREE from 'three';
import { textTexture } from './textures.js';

export const PLAYER_COLORS = [0xe0483c, 0x3b82f6, 0x22c55e, 0xf5c518, 0xa855f7, 0xf97316, 0x14b8a6, 0xec4899, 0x9ca3af, 0x84cc16];
const SKIN = [0xf1c9a5, 0xd9a27a, 0xb87c55, 0x8a5a3a, 0xf3d3b8];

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

export function createHuman(color, seed = 0) {
  const root = new THREE.Group();
  const body = M(PLAYER_COLORS[color % PLAYER_COLORS.length]);
  const pants = M(0x2b3140), skin = M(SKIN[seed % SKIN.length], { r: 0.8 }), shoe = M(0x16181c);
  const hip = new THREE.Group(); hip.position.y = 0.92; root.add(hip);
  const torso = mesh(new THREE.BoxGeometry(0.5, 0.62, 0.28), body, 0, 0.35, 0); hip.add(torso);
  const head = new THREE.Group(); head.position.set(0, 0.8, 0); hip.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.17, 16, 12), skin, 0, 0.1, 0));
  head.add(mesh(new THREE.SphereGeometry(0.175, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M(0x2a1c12, { r: 0.9 }), 0, 0.12, -0.01));
  for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.025, 8, 6), M(0x101010), s * 0.065, 0.11, 0.15, false));
  const armGeo = new THREE.CapsuleGeometry(0.065, 0.46, 4, 8), legGeo = new THREE.CapsuleGeometry(0.085, 0.62, 4, 8);
  const aL = limb(armGeo, body, 0.55, -0.34, 0.62, 0), aR = limb(armGeo, body, 0.55, 0.34, 0.62, 0);
  for (const a of [aL, aR]) { a.add(mesh(new THREE.SphereGeometry(0.075, 8, 6), skin, 0, -0.58, 0)); hip.add(a); }
  const lL = limb(legGeo, pants, 0.75, -0.14, 0.0, 0), lR = limb(legGeo, pants, 0.75, 0.14, 0.0, 0);
  for (const l of [lL, lR]) { l.add(mesh(new THREE.BoxGeometry(0.15, 0.1, 0.28), shoe, 0, -0.77, 0.05)); hip.add(l); }
  root.userData = { hip, torso, head, aL, aR, lL, lR, kind: 'human' };
  return root;
}

export function createMonster() {
  const root = new THREE.Group();
  const skin = M(0x1b1e22, { r: 0.85, flat: true }), skin2 = M(0x2a2f36, { r: 0.8, flat: true });
  const bone = M(0xcfc8b4, { r: 0.5 });
  const glow = M(0xff2a14, { e: 0xff2200, ei: 3, r: 0.3 });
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
  const eyeLight = new THREE.PointLight(0xff2a10, 0.8, 6, 2); eyeLight.position.set(0, 0.2, 0.5); head.add(eyeLight);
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
    this.root = new THREE.Group();
    this.human = createHuman(info.color, info.id);
    this.monster = createMonster();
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
    const run = Math.min(1.6, this.speed / (mon ? 4.5 : 3.6));
    this.phase += dt * (this.speed * (mon ? 1.9 : 2.8));
    const sw = Math.sin(this.phase), amp = this.grounded ? Math.min(1, this.speed / 2.5) : 0.2;
    let stepped = false;
    if (this.grounded && this.speed > 0.8) { this.footAcc += dt * this.speed; const stride = mon ? 2.6 : 1.9; if (this.footAcc > stride) { this.footAcc = 0; stepped = true; } }
    if (stepped && this.stepCb) this.stepCb(mon);
    // человек
    const h = this.human.userData;
    h.lL.rotation.x = sw * 0.9 * amp; h.lR.rotation.x = -sw * 0.9 * amp;
    h.aL.rotation.x = -sw * 0.8 * amp; h.aR.rotation.x = sw * 0.8 * amp;
    h.hip.position.y = 0.92 + Math.abs(Math.sin(this.phase)) * 0.04 * amp + (this.grounded ? 0 : 0.05);
    h.hip.rotation.x = run > 1.2 ? 0.2 : 0;
    h.head.rotation.y = Math.sin(t * 0.7 + this.id) * 0.15 * (1 - amp);
    // монстр: тяжёлая раскачка, ссутуленный, длинные руки волочатся
    const m = this.monster.userData;
    const bob = Math.abs(Math.sin(this.phase)) * 0.09 * amp;
    m.hip.position.y = 1.25 + bob + Math.sin(t * 1.6) * 0.02;
    m.hip.rotation.z = Math.sin(this.phase) * 0.08 * amp;
    m.hip.rotation.x = 0.25 + run * 0.18;
    m.chest.rotation.x = 0.12 + Math.sin(t * 1.3) * 0.02;
    m.chest.rotation.y = -Math.sin(this.phase) * 0.18 * amp;
    m.legL.rotation.x = sw * 0.85 * amp - 0.2; m.legR.rotation.x = -sw * 0.85 * amp - 0.2;
    m.legL.rotation.x -= m.hip.rotation.x * 0.8; m.legR.rotation.x -= m.hip.rotation.x * 0.8;
    const dragA = 0.35 + Math.sin(t * 1.1) * 0.05;
    m.armL.sh.rotation.x = -sw * 0.7 * amp - dragA + (run > 1.1 ? 0.5 : 0);
    m.armR.sh.rotation.x = sw * 0.7 * amp - dragA + (run > 1.1 ? 0.5 : 0);
    m.armL.fore.rotation.x = -0.4 - run * 0.3; m.armR.fore.rotation.x = -0.4 - run * 0.3;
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
  dispose() { this.root.traverse((o) => { if (o.material && o.material.map && o.isSprite) o.material.map.dispose(); }); }
}
