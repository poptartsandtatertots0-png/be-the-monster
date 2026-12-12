// Общий код клиента и сервера: константы, физика, построитель карт.
// Файл используется и в Node.js (авторитетный сервер), и в браузере (предсказание движения).

export const MAP_IDS = ['school', 'street', 'gym'];
export const MAP_NAMES = { school: 'ШКОЛА', street: 'УЛИЦА', gym: 'СПОРТЗАЛ' };
export const MAP_DESC = {
  school: 'Коридоры, классы, склад и лестница на второй этаж',
  street: 'Ночная улица, магазины, переулки и парковка',
  gym: 'Баскетбольный зал, раздевалки и мезонин',
};
export const MODE_IDS = ['shifter', 'classic', 'two'];
export const MODE_NAMES = { shifter: 'ОБОРОТЕНЬ', classic: 'КЛАССИКА', two: 'ДВА МОНСТРА' };
export const MODE_DESC = {
  shifter: 'Один из вас — тайный оборотень',
  classic: 'Один монстр с самого начала',
  two: 'Два монстра охотятся на всех',
};

export const PHYS = {
  G: 20,
  JUMP: 6.8,
  STEP: 0.45,
  WALK: 7.2, // базовая скорость удвоена (было 3.6)
  MON_MULT: 1.12,
  FALL_SAFE: 9, // м/с — безопасная скорость приземления
  FALL_DMG: 7, // урон за каждый м/с сверх безопасной
  TAP_GAIN: 0.42, // каждое нажатие БЕГ даёт заметно больше скорости
  BOOST_K: 1.6,
  BOOST_MAX_BONUS: 1.6, // до ×2.6 от базовой скорости при частых нажатиях
  ACCEL_GROUND: 70,
  ACCEL_AIR: 22,
};
export const BODY = {
  human: { r: 0.35, h: 1.75 },
  monster: { r: 0.5, h: 2.6 },
};

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Скорость движения. Каждое нажатие RUN увеличивает boost без ограничения числа нажатий;
// отдача по скорости плавно насыщается, поэтому скорость растёт с каждым тапом, но остаётся управляемой.
export function speedOf(boost, monster, hp) {
  const sprint = sprintMul(boost);
  const hpMul = 0.65 + 0.35 * Math.max(0, Math.min(100, hp)) / 100;
  return PHYS.WALK * sprint * (monster ? PHYS.MON_MULT : 1) * hpMul;
}

export function sprintMul(boost) {
  return 1 + PHYS.BOOST_MAX_BONUS * (1 - Math.exp(-Math.max(0, boost) / PHYS.BOOST_K));
}

export function decayBoost(boost, dt, sinceTap) {
  const rate = sinceTap < 0.5 ? 0.3 : 0.95;
  return Math.max(0, boost - rate * dt);
}

// ---------- Внешний вид персонажа ----------
// Все значения — небольшие целые числа; -1 означает «по умолчанию» (цвет комнаты / случайная кожа).
export const LOOK_LIMITS = {
  shirt: [-1, 11], pants: [0, 7], skin: [-1, 7], hair: [0, 5], hairc: [0, 7], hat: [0, 6],
  face: [0, 3], back: [0, 3], trail: [0, 6], mskin: [0, 4], meye: [0, 4],
};
export const DEFAULT_LOOK = { shirt: -1, pants: 0, skin: -1, hair: 1, hairc: 0, hat: 0, face: 0, back: 0, trail: 0, mskin: 0, meye: 0 };
export function sanitizeLook(o) {
  const out = {};
  for (const k of Object.keys(LOOK_LIMITS)) {
    const [lo, hi] = LOOK_LIMITS[k];
    let v = o && typeof o === 'object' ? Math.round(Number(o[k])) : NaN;
    if (!Number.isFinite(v) || v < lo || v > hi) v = DEFAULT_LOOK[k];
    out[k] = v;
  }
  return out;
}

// ---------- Физика ----------
export function makeSolids(boxes) {
  const out = [];
  for (const b of boxes) {
    if (!b.s) continue;
    out.push({
      x0: b.x - b.w / 2, x1: b.x + b.w / 2,
      y0: b.y, y1: b.y + b.h,
      z0: b.z - b.d / 2, z1: b.z + b.d / 2,
    });
  }
  return out;
}

function hit(x, y, z, r, h, s) {
  return x + r > s.x0 && x - r < s.x1 && y + h > s.y0 && y < s.y1 && z + r > s.z0 && z - r < s.z1;
}
export function hitAny(x, y, z, r, h, solids) {
  for (let i = 0; i < solids.length; i++) if (hit(x, y, z, r, h, solids[i])) return true;
  return false;
}
function approach(v, t, d) {
  if (v < t) return Math.min(t, v + d);
  return Math.max(t, v - d);
}

function moveAxis(p, axis, d, r, h, solids) {
  if (d === 0) return;
  p[axis] += d;
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!hit(p.x, p.y, p.z, r, h, s)) continue;
    const rise = s.y1 - p.y;
    if (p.onGround && rise > 0 && rise <= PHYS.STEP) {
      const ny = s.y1 + 0.001;
      if (!hitAny(p.x, ny, p.z, r, h, solids)) {
        p.y = ny;
        continue;
      }
    }
    if (axis === 'x') p.x = d > 0 ? s.x0 - r - 0.001 : s.x1 + r + 0.001;
    else p.z = d > 0 ? s.z0 - r - 0.001 : s.z1 + r + 0.001;
    p.vx = axis === 'x' ? 0 : p.vx;
    p.vz = axis === 'z' ? 0 : p.vz;
  }
}

// p: {x,y,z,vx,vy,vz,onGround}; inp: {mx,mz,jump}. Возвращает скорость удара при приземлении (м/с) или 0.
export function stepBody(p, inp, dt, solids, dims, speed) {
  const { r, h } = dims;
  const gr = p.onGround;
  const accel = gr ? PHYS.ACCEL_GROUND : PHYS.ACCEL_AIR;
  p.vx = approach(p.vx, inp.mx * speed, accel * dt);
  p.vz = approach(p.vz, inp.mz * speed, accel * dt);
  if (inp.jump && gr) {
    p.vy = PHYS.JUMP;
    p.onGround = false;
  }
  p.vy -= PHYS.G * dt;
  if (p.vy < -40) p.vy = -40;
  moveAxis(p, 'x', p.vx * dt, r, h, solids);
  moveAxis(p, 'z', p.vz * dt, r, h, solids);
  const dy = p.vy * dt;
  p.y += dy;
  let landed = false;
  let impact = 0;
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!hit(p.x, p.y, p.z, r, h, s)) continue;
    if (dy <= 0) {
      p.y = s.y1;
      landed = true;
    } else {
      p.y = s.y0 - h - 0.001;
      p.vy = 0;
    }
  }
  if (landed) {
    if (p.vy < 0) impact = -p.vy;
    p.vy = 0;
    p.onGround = true;
  } else {
    p.onGround = false;
  }
  return impact;
}

// Выталкивает тело из препятствий (например, после превращения в большого монстра).
export function depenetrate(p, dims, solids) {
  const { r, h } = dims;
  if (!hitAny(p.x, p.y, p.z, r, h, solids)) return;
  for (let rad = 0.2; rad <= 2.4; rad += 0.2) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const nx = p.x + Math.cos(ang) * rad;
      const nz = p.z + Math.sin(ang) * rad;
      if (!hitAny(nx, p.y, nz, r, h, solids)) {
        p.x = nx;
        p.z = nz;
        return;
      }
    }
  }
  for (let dy = 0.2; dy <= 3; dy += 0.2) {
    if (!hitAny(p.x, p.y + dy, p.z, r, h, solids)) {
      p.y += dy;
      return;
    }
  }
}

export function newBody(x, y, z) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, onGround: false };
}

// Луч (для камеры): расстояние до ближайшего препятствия вдоль направления или maxT.
export function rayHit(ox, oy, oz, dx, dy, dz, maxT, solids) {
  let best = maxT;
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    let t0 = 0, t1 = best;
    const o = [ox, oy, oz], d = [dx, dy, dz];
    const mn = [s.x0, s.y0, s.z0], mx = [s.x1, s.y1, s.z1];
    let ok = true;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]) < 1e-9) {
        if (o[k] < mn[k] || o[k] > mx[k]) { ok = false; break; }
      } else {
        let a = (mn[k] - o[k]) / d[k], b = (mx[k] - o[k]) / d[k];
        if (a > b) { const tmp = a; a = b; b = tmp; }
        if (a > t0) t0 = a;
        if (b < t1) t1 = b;
        if (t0 > t1) { ok = false; break; }
      }
    }
    if (ok && t0 < best && t0 > 0) best = t0;
  }
  return best;
}

// ---------- Построитель карт ----------
export class MapBuilder {
  constructor() {
    this.boxes = []; // {x,y,z,w,h,d,m,s,c}  x,z — центр, y — низ
    this.cyls = []; // {x,y,z,r,rt,h,m,ax}
    this.rings = []; // {x,y,z,r,t,m,ax}
    this.lights = []; // {x,y,z,color,i,dist,flicker}
    this.signs = []; // {x,y,z,ry,w,h,text,bg,fg}
    this.pois = []; // {name,x,z,type}
    this.spawns = { humans: [], monsters: [] };
    this.stars = false;
  }
  box(x, y, z, w, h, d, m, o) {
    const solid = !(o && o.s === false);
    const cast = !(o && o.c === false);
    this.boxes.push({ x, y, z, w, h, d, m: m || null, s: solid, c: cast });
    return this;
  }
  deco(x, y, z, w, h, d, m) {
    return this.box(x, y, z, w, h, d, m, { s: false, c: false });
  }
  invisible(x, y, z, w, h, d) {
    this.boxes.push({ x, y, z, w, h, d, m: null, s: true, c: false });
    return this;
  }
  cyl(x, y, z, r, h, m, o = {}) {
    this.cyls.push({ x, y, z, r, rt: o.rt === undefined ? r : o.rt, h, m, ax: o.ax || 'y', c: o.c !== false });
    if (o.s) this.invisible(x, y, z, r * 2, h, r * 2);
    return this;
  }
  ring(x, y, z, r, t, m, ax = 'y') {
    this.rings.push({ x, y, z, r, t, m, ax });
    return this;
  }
  light(x, y, z, color, i, dist, flicker = 0) {
    this.lights.push({ x, y, z, color, i, dist, flicker });
    return this;
  }
  sign(x, y, z, ry, w, h, text, bg = '#1b1f24', fg = '#e8ecef') {
    this.signs.push({ x, y, z, ry, w, h, text, bg, fg });
    return this;
  }
  poi(name, x, z, type = 'place') {
    this.pois.push({ name, x, z, type });
    return this;
  }
  // Стена вдоль оси X. gaps: [центрX, ширина, высота проёма]
  wallX(x0, x1, z, t, y, h, m, gaps = []) {
    const g = [...gaps].sort((a, b) => a[0] - b[0]);
    let cur = x0;
    for (const [cx, w, gh] of g) {
      const a = cx - w / 2, e = cx + w / 2;
      if (a > cur) this.box((cur + a) / 2, y, z, a - cur, h, t, m);
      if (gh < h) this.box(cx, y + gh, z, w, h - gh, t, m);
      cur = e;
    }
    if (x1 > cur) this.box((cur + x1) / 2, y, z, x1 - cur, h, t, m);
    return this;
  }
  wallZ(z0, z1, x, t, y, h, m, gaps = []) {
    const g = [...gaps].sort((a, b) => a[0] - b[0]);
    let cur = z0;
    for (const [cz, w, gh] of g) {
      const a = cz - w / 2, e = cz + w / 2;
      if (a > cur) this.box(x, y, (cur + a) / 2, t, h, a - cur, m);
      if (gh < h) this.box(x, y + gh, cz, t, h - gh, w, m);
      cur = e;
    }
    if (z1 > cur) this.box(x, y, (cur + z1) / 2, t, h, z1 - cur, m);
    return this;
  }
  // Лестница вдоль оси X (dir=+1 — подъём к +X) или Z.
  stairs(axis, start, dir, steps, tread, baseY, rise, cross0, cross1, m) {
    const sh = rise / steps;
    for (let i = 0; i < steps; i++) {
      const top = baseY + sh * (i + 1);
      const a = start + dir * tread * i + (dir * tread) / 2;
      const hgt = top - (baseY - 0.04);
      if (axis === 'x') this.box(a, baseY - 0.04, (cross0 + cross1) / 2, tread, hgt, cross1 - cross0, m);
      else this.box((cross0 + cross1) / 2, baseY - 0.04, a, cross1 - cross0, hgt, tread, m);
    }
    return this;
  }
  // Ограждение по периметру карты
  perimeter(minX, maxX, minZ, maxZ, h = 3, m = 'fence') {
    this.box((minX + maxX) / 2, 0, minZ, maxX - minX, h, 0.3, m, { c: false });
    this.box((minX + maxX) / 2, 0, maxZ, maxX - minX, h, 0.3, m, { c: false });
    this.box(minX, 0, (minZ + maxZ) / 2, 0.3, h, maxZ - minZ, m, { c: false });
    this.box(maxX, 0, (minZ + maxZ) / 2, 0.3, h, maxZ - minZ, m, { c: false });
    // невидимая высокая стена, чтобы нельзя было перепрыгнуть
    this.invisible((minX + maxX) / 2, 0, minZ, maxX - minX, 40, 0.3);
    this.invisible((minX + maxX) / 2, 0, maxZ, maxX - minX, 40, 0.3);
    this.invisible(minX, 0, (minZ + maxZ) / 2, 0.3, 40, maxZ - minZ);
    this.invisible(maxX, 0, (minZ + maxZ) / 2, 0.3, 40, maxZ - minZ);
    return this;
  }
}

export const MATS = [
  'grass', 'asphalt', 'sidewalk', 'concrete', 'brick', 'brick_dark', 'plaster', 'plaster_dark',
  'tile_floor', 'tile_wall', 'wood_floor', 'court', 'wood', 'wood_dark', 'metal', 'metal_dark',
  'locker', 'locker_blue', 'board', 'glass', 'window_lit', 'window_dark', 'lamp', 'rubber',
  'mat_blue', 'mat_red', 'carpet', 'paint_red', 'paint_blue', 'paint_gray', 'paint_white',
  'paint_black', 'paint_yellow', 'paint_green', 'tire', 'fence', 'crate', 'cardboard',
  'lab_floor', 'lab_wall', 'lab_panel', 'screen', 'hazard', 'bleacher', 'ceiling', 'roof',
  'foliage', 'bark', 'shelf_goods', 'neon_red', 'neon_blue', 'liquid', 'road_mark', 'rope',
  'dumpster', 'platform',
];
