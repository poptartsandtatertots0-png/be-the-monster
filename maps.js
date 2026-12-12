// Процедурные карты: школа, улица, спортзал, лаборатория. Детерминированные (без Math.random).
import { MapBuilder, rng, makeSolids, hitAny, BODY } from './core.js';

// ---------- общая мебель ----------
function desk(b, x, y, z, along = 'x') {
  const w = along === 'x' ? 1.2 : 0.55, d = along === 'x' ? 0.55 : 1.2;
  b.box(x, y, z, w, 0.74, d, 'wood');
}
function chair(b, x, y, z) {
  b.box(x, y, z, 0.42, 0.46, 0.42, 'wood_dark');
  b.deco(x, y + 0.46, z, 0.42, 0.45, 0.06, 'wood_dark');
}
function bench(b, x, y, z, len, alongX = true, m = 'wood') {
  b.box(x, y, z, alongX ? len : 0.45, 0.45, alongX ? 0.45 : len, m);
}
function shelfRows(b, y, x0, x1, z0, z1, m, h = 2.2) {
  // стеллажи рядами вдоль Z с проходами по 1.7 м
  for (let x = x0 + 1.4; x < x1 - 0.8; x += 2.8) {
    b.box(x, y, (z0 + z1) / 2, 0.6, h, z1 - z0 - 3.6, m);
    b.deco(x - 0.31, y + 0.4, (z0 + z1) / 2, 0.02, 0.1, z1 - z0 - 3.6, 'metal_dark');
  }
}
function crates(b, x, y, z, n, R) {
  for (let i = 0; i < n; i++) {
    const s = 0.7 + R() * 0.5;
    b.box(x + (R() - 0.5) * 1.6, y, z + (R() - 0.5) * 1.6, s, s * 0.9, s, R() > 0.5 ? 'crate' : 'cardboard');
  }
}
function tree(b, x, z, h = 5) {
  b.cyl(x, 0, z, 0.25, h * 0.6, 'bark', { s: true });
  b.cyl(x, h * 0.45, z, 1.9, h * 0.65, 'foliage', { rt: 0.2, c: true });
  b.cyl(x, h * 0.8, z, 1.3, h * 0.45, 'foliage', { rt: 0.1, c: true });
}
function car(b, x, z, alongZ, col) {
  const L = 4.3, W = 1.8;
  const [w, d] = alongZ ? [W, L] : [L, W];
  b.box(x, 0.3, z, w, 0.65, d, col);
  const cw = alongZ ? 1.6 : 2.2, cd = alongZ ? 2.2 : 1.6;
  const off = 0.1;
  const cx = alongZ ? x : x - off, cz = alongZ ? z - off : z;
  b.box(cx, 0.95, cz, cw, 0.5, cd, 'glass');
  b.deco(cx, 1.45, cz, cw + 0.04, 0.06, cd + 0.04, col);
  const wx = alongZ ? W / 2 : 1.35, wz = alongZ ? 1.35 : W / 2;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.cyl(x + sx * wx, 0.32, z + sz * wz, 0.32, 0.22, 'tire', { ax: alongZ ? 'x' : 'z', c: false });
    }
  }
  // фары и стоп-сигналы
  if (alongZ) {
    b.deco(x - 0.6, 0.55, z + L / 2 + 0.01, 0.3, 0.12, 0.03, 'lamp');
    b.deco(x + 0.6, 0.55, z + L / 2 + 0.01, 0.3, 0.12, 0.03, 'lamp');
    b.deco(x - 0.6, 0.55, z - L / 2 - 0.01, 0.3, 0.12, 0.03, 'neon_red');
    b.deco(x + 0.6, 0.55, z - L / 2 - 0.01, 0.3, 0.12, 0.03, 'neon_red');
  } else {
    b.deco(x + L / 2 + 0.01, 0.55, z - 0.6, 0.03, 0.12, 0.3, 'lamp');
    b.deco(x + L / 2 + 0.01, 0.55, z + 0.6, 0.03, 0.12, 0.3, 'lamp');
    b.deco(x - L / 2 - 0.01, 0.55, z - 0.6, 0.03, 0.12, 0.3, 'neon_red');
    b.deco(x - L / 2 - 0.01, 0.55, z + 0.6, 0.03, 0.12, 0.3, 'neon_red');
  }
}
function streetlight(b, x, z, side, withLight = true) {
  // side: -1 — фонарь на северной стороне (рука к +z), +1 — на южной
  b.cyl(x, 0.15, z, 0.09, 5.2, 'metal_dark', { s: true });
  b.deco(x, 5.2, z - side * 0.7, 0.12, 0.1, 1.5, 'metal_dark');
  b.deco(x, 5.12, z - side * 1.35, 0.5, 0.1, 0.25, 'lamp');
  if (withLight) b.light(x, 5.0, z - side * 1.3, 0xffd9a0, 22, 17, 0.04);
}

// ============================================================
//                          ШКОЛА
// ============================================================
const SCH = { H: 4.0, SL: 0.4, Y1: 4.4, FLOOR: 0.04 };

function schoolPlan(b, y, upper) {
  const H = SCH.H;
  // наружные стены
  b.wallX(-30, 18, -15, 0.5, y, H, 'brick');
  b.wallX(-30, 18, 15, 0.5, y, H, 'brick');
  b.wallZ(-15, 15, -30, 0.5, y, H, 'brick', upper ? [] : [[0, 2.4, 2.8]]);
  // стена к спортзалу
  b.wallZ(-15, 15, 18, 0.5, y, H, 'plaster', upper ? [] : [[0, 3.2, 3.0]]);
  // стены коридора
  b.wallX(-30, 18, -2.5, 0.3, y, H, 'plaster', [[-24, 2, 2.8], [-12, 2, 2.8], [0, 2, 2.8], [12, 2, 2.8]]);
  b.wallX(-30, 18, 2.5, 0.3, y, H, 'plaster', [[-26, 2, 2.8], [-12, 2, 2.8], [-4, 2, 2.8], [8, 2, 2.8], [16, 2, 2.8]]);
  // перегородки
  for (const x of [-18, -6, 6]) b.wallZ(-15, -2.5, x, 0.3, y, H, 'plaster');
  for (const x of [-22, -10, 2, 14]) b.wallZ(2.5, 15, x, 0.3, y, H, 'plaster');
  // плинтус-полоса в коридоре
  b.deco(-6, y + 0.1, -2.33, 48, 0.2, 0.04, 'plaster_dark');
  b.deco(-6, y + 0.1, 2.33, 48, 0.2, 0.04, 'plaster_dark');
}

function lockerRuns(b, y, side) {
  // длинные блоки шкафчиков вдоль стены коридора, оставляя проходы у дверей
  const doors = side < 0 ? [-24, -12, 0, 12] : [-26, -12, -4, 8, 16];
  const zc = side < 0 ? -2.075 : 2.075;
  let cur = -29.5;
  doors.forEach((d, i) => {
    const e = d - 1.6;
    if (e - cur > 1.2) b.box((cur + e) / 2, y, zc, e - cur, 2.0, 0.55, i % 2 ? 'locker_blue' : 'locker');
    cur = d + 1.6;
  });
  if (17.5 - cur > 1.2) b.box((cur + 17.5) / 2, y, zc, 17.5 - cur, 2.0, 0.55, 'locker');
}

function classroom(b, y, x0, x1, dir, label, R) {
  const cx = (x0 + x1) / 2;
  b.deco(cx, y + 1.1, dir * 14.68, 5, 1.2, 0.06, 'board');
  b.deco(cx, y + 0.95, dir * 14.64, 5.2, 0.06, 0.12, 'wood_dark');
  b.box(cx + 1.5, y, dir * 12.9, 1.6, 0.76, 0.7, 'wood_dark');
  chair(b, cx + 1.5, y, dir * 13.8);
  for (let r = 0; r < 4; r++) {
    for (const ox of [-4.2, -1.4, 1.4, 4.2]) {
      const dz = dir * (10.4 - r * 2);
      desk(b, cx + ox, y, dz);
      chair(b, cx + ox, y, dz - dir * 0.65);
    }
  }
  // шкафы (укрытия)
  b.box(x1 - 1.3, y, dir * 14.45, 1.6, 2.0, 0.5, 'wood_dark');
  b.box(x0 + 1.0, y, dir * 14.45, 1.4, 2.0, 0.5, 'wood_dark');
  b.box(x0 + 0.5, y, dir * 12.6, 0.5, 1.9, 1.8, 'wood_dark');
  // окна
  for (const ox of [-4.4, 4.4]) b.deco(cx + ox, y + 1.2, dir * 14.74, 1.6, 1.5, 0.05, R() > 0.7 ? 'window_dark' : 'window_lit');
  b.sign(cx, y + 3.15, dir * 14.72, dir < 0 ? 0 : Math.PI, 4, 0.5, label, '#26331f', '#d8e8cf');
  b.light(cx, y + 3.7, dir * 8, 0xdde8ff, 16, 13, R() > 0.6 ? 0.35 : 0.03);
  // задняя тумба
  b.box(x1 - 0.5, y, dir * 6, 0.5, 0.9, 2.2, 'wood');
}

export function buildSchool() {
  const b = new MapBuilder();
  const R = rng(1337);
  const { H, SL, Y1, FLOOR } = SCH;
  // земля и двор
  b.box(0, -1, 0, 120, 1, 70, 'grass');
  b.deco(-37.5, 0.01, 0, 15, 0.02, 4, 'concrete');
  b.deco(0, 0.01, 0, 6, 0.02, 31, 'asphalt');
  // перекрытия этажей
  b.box(-6, 0, 0, 48, FLOOR, 30, 'tile_floor');
  b.box(24, 0, 0, 12, FLOOR, 30, 'wood_floor');
  // второй этаж: перекрытие с проёмом над лестницей
  const slabY = Y1 - SL;
  b.box(-26, slabY, 0, 8, SL, 30, 'tile_floor');
  b.box(-17.875, slabY, -6.175, 8.25, SL, 17.65, 'tile_floor');
  b.box(-17.875, slabY, 10.75, 8.25, SL, 8.5, 'tile_floor');
  b.box(2.125, slabY, 0, 31.75, SL, 30, 'tile_floor');
  // потолок/крыша
  b.box(-6, Y1 + H, 0, 48.5, SL, 30.5, 'roof');
  b.box(24, 8, 0, 12.5, SL, 30.5, 'roof');
  // стены этажей
  schoolPlan(b, FLOOR, false);
  schoolPlan(b, Y1, true);
  // стены спортзала
  b.wallX(18, 30, -15, 0.5, 0, 8, 'brick');
  b.wallX(18, 30, 15, 0.5, 0, 8, 'brick');
  b.wallZ(-15, 15, 30, 0.5, 0, 8, 'brick');
  // лестница на второй этаж: от x=-21.75 к x=-13.75, 16 ступеней
  b.stairs('x', -21.75, 1, 16, 0.5, FLOOR, Y1 - FLOOR, 3.0, 6.5, 'concrete');
  b.box(-17.9, Y1, 6.5, 8.3, 1.0, 0.1, 'metal'); // перила второго этажа
  b.deco(-17.9, Y1 + 1.0, 6.5, 8.3, 0.06, 0.14, 'metal_dark');
  // шкафчики
  for (const yy of [FLOOR, Y1]) {
    lockerRuns(b, yy, -1);
    lockerRuns(b, yy, 1);
  }
  // ---- Первый этаж: комнаты ----
  const norths = [[-30, -18, 'КАБИНЕТ 101'], [-18, -6, 'КАБИНЕТ 102'], [-6, 6, 'КАБИНЕТ 103'], [6, 18, 'КАБИНЕТ 104']];
  norths.forEach(([a, e, l]) => classroom(b, FLOOR, a, e, -1, l, R));
  classroom(b, FLOOR, -10, 2, 1, 'КАБИНЕТ 105', R);
  classroom(b, FLOOR, 2, 14, 1, 'КАБИНЕТ 106', R);
  // склад (S1)
  shelfRows(b, FLOOR, -30, -22, 2.5, 15, 'shelf_goods');
  crates(b, -28.5, FLOOR, 13.2, 4, R);
  crates(b, -23.2, FLOOR, 4.2, 3, R);
  b.light(-26, 3.6, 9, 0xffe2b0, 14, 12, 0.5);
  b.sign(-26, 3.3, 2.3, Math.PI, 3, 0.5, 'СКЛАД', '#3a2a1a', '#f3d8a0');
  // подсобка/туалеты (S5)
  for (let i = 0; i < 3; i++) b.box(15.5, FLOOR, 5.5 + i * 3.2, 2.6, 2.1, 0.12, 'tile_wall');
  b.box(17.5, FLOOR, 10, 0.5, 2.0, 7, 'metal');
  b.light(16, 3.5, 8, 0xcfe6ff, 10, 9, 0.6);
  // лестничный холл
  b.light(-16, 3.6, 9, 0xdfeaff, 14, 14, 0.1);
  b.box(-12, FLOOR, 13.5, 1.0, 1.0, 1.0, 'crate');
  // ---- Второй этаж ----
  const upperRooms = [[-30, -18, 'ЛАБОРАТОРИЯ 1'], [-18, -6, 'ЛАБОРАТОРИЯ 2'], [-6, 6, 'КАБИНЕТ 203'], [6, 18, 'КАБИНЕТ 204']];
  upperRooms.forEach(([a, e, l]) => classroom(b, Y1, a, e, -1, l, R));
  classroom(b, Y1, -10, 2, 1, 'КАБИНЕТ 205', R);
  classroom(b, Y1, 2, 14, 1, 'КАБИНЕТ 206', R);
  // библиотека на втором этаже
  shelfRows(b, Y1, -30, -22, 2.5, 15, 'wood_dark', 2.4);
  b.sign(-26, Y1 + 3.3, 2.3, Math.PI, 3, 0.5, 'БИБЛИОТЕКА', '#2a1f14', '#f3d8a0');
  b.light(-26, Y1 + 3.6, 9, 0xffe2b0, 12, 12, 0.2);
  b.light(-16, Y1 + 3.6, 9, 0xdfeaff, 12, 12, 0.3);
  b.light(16, Y1 + 3.5, 8, 0xcfe6ff, 10, 9, 0.7);
  // коридорные лампы и таблички
  for (let x = -26; x <= 14; x += 8) {
    for (const yy of [FLOOR, Y1]) {
      b.deco(x, yy + 3.9, 0, 1.4, 0.06, 0.3, 'lamp');
      b.light(x, yy + 3.5, 0, 0xe6f0ff, 15, 12, x % 16 === 0 ? 0.45 : 0.06);
    }
  }
  b.sign(-14, FLOOR + 3.4, 2.3, Math.PI, 3, 0.45, '← ЛЕСТНИЦА', '#202c3a', '#e0efff');
  b.sign(17.6, FLOOR + 3.3, 0, -Math.PI / 2, 3, 0.5, 'СПОРТЗАЛ →', '#3a1f1f', '#ffe0d0');
  // ---- Спортзал ----
  for (const sz of [-1, 1]) {
    b.cyl(24, 0, sz * 14.5, 0.12, 3.0, 'metal', { s: true });
    b.deco(24, 2.9, sz * 14.2, 1.8, 1.05, 0.05, 'paint_white');
    b.ring(24, 2.95, sz * 13.8, 0.23, 0.02, 'paint_red', 'y');
  }
  for (let i = 0; i < 4; i++) b.box(29.4 - i * 0.8, 0, 0, 0.8, 0.4 * (4 - i), 24, 'bleacher');
  for (const [mx, mz] of [[19.5, -13], [19.5, 13], [28, -13.2], [20.3, -9]]) {
    b.box(mx, 0, mz, 2, 0.4, 1.2, 'mat_blue');
    b.box(mx, 0.4, mz, 2, 0.4, 1.2, 'mat_red');
  }
  b.box(22, 0, -5, 1.2, 1.0, 0.8, 'wood'); // козёл
  b.box(26, 0, 6, 1.4, 0.45, 0.45, 'wood');
  b.box(21, 0, 8, 1.4, 0.45, 0.45, 'wood');
  for (let i = 0; i < 4; i++) b.cyl(22 + i * 1.2, 3.0, 12, 0.04, 5, 'rope', { c: false });
  b.deco(24, 6.2, -14.7, 4, 1.2, 0.1, 'screen');
  b.sign(24, 6.3, -14.62, 0, 3.6, 0.9, 'ШКОЛА №7', '#101820', '#9fd0ff');
  for (const [lx, lz] of [[24, -9], [24, 0], [24, 9]]) {
    b.deco(lx, 7.5, lz, 2.4, 0.1, 0.5, 'lamp');
    b.light(lx, 7.0, lz, 0xfff0d8, 30, 20, lz === 0 ? 0.5 : 0.08);
  }
  // кладовая спортзала
  b.wallX(18.15, 22.5, 11, 0.3, 0, 3.4, 'plaster', [[20.3, 1.9, 2.8]]);
  b.wallZ(11, 15, 22.5, 0.3, 0, 3.4, 'plaster');
  b.box(19.6, 0, 13.8, 2, 2.0, 0.6, 'shelf_goods');
  b.box(21.3, 0, 12.2, 0.6, 2.0, 2.0, 'shelf_goods');
  b.box(24.5, 0, 13.6, 1.0, 1.0, 1.0, 'crate');
  // ---- Двор ----
  tree(b, -38, -10); tree(b, -38, 10); tree(b, 38, -8); tree(b, 38, 9); tree(b, 0, -20); tree(b, -12, 20);
  bench(b, -36, 0, 4.5, 2, true, 'wood_dark'); bench(b, -36, 0, -4.5, 2, true, 'wood_dark');
  for (const [lx, lz] of [[-36, 8], [36, 0], [0, 20]]) {
    b.cyl(lx, 0, lz, 0.08, 5, 'metal_dark', { s: true });
    b.deco(lx, 5, lz, 0.5, 0.12, 0.5, 'lamp');
    b.light(lx, 4.8, lz, 0xffe0a8, 26, 18, 0.07);
  }
  b.box(-41, 0, 14, 3, 1.1, 0.5, 'brick'); // велопарковка/клумба
  b.box(-41, 0, -14, 3, 1.1, 0.5, 'brick');
  b.sign(-29.6, 3.3, 0, Math.PI / 2, 2.4, 0.5, 'ВЫХОД', '#103018', '#9ef0b0');
  b.perimeter(-44, 44, -24, 24, 3, 'fence');
  // навигация
  b.poi('Спортзал', 24, 0).poi('Лестница', -18, 5).poi('Склад', -26, 9).poi('Коридор', -6, 0, 'corridor').poi('Выход', -37, 0, 'exit');
  // точки появления
  b.spawns.humans = [[-8, 0], [-14, 8], [0, -8], [8, 8], [-26, -8], [-26, 8], [24, 4], [24, -4], [-36, 4], [-36, -4], [14, -8], [-4, 8]];
  b.spawns.monsters = [[24, 0], [-37, 0], [0, 20]];
  b.bounds = { minX: -44, maxX: 44, minZ: -24, maxZ: 24 };
  b.env = { bg: 0x05070b, fog: [0x06080d, 0.038], hemi: [0x6f86a8, 0x1a1410, 0.55], moon: { color: 0x7f9bd0, i: 0.8, dir: [-0.4, 0.9, 0.3] }, audio: 'school', dust: true, rain: false, stars: true, flash: 40 };
  return b;
}

function shopFront(b, a, e, zf, face, name, bg, fg) {
  // zf — линия фасада; face=+1: улица на +z (северный ряд), -1: улица на -z (южный ряд)
  const cx = (a + e) / 2;
  b.wallX(a, e, zf, 0.4, 0, 0.9, 'brick', [[cx, 2.0, 0.9]]);
  b.box((a + 1 + cx - 1) / 2, 0.9, zf, cx - a - 2, 2.1, 0.3, 'glass');
  b.box((cx + 1 + e - 1) / 2, 0.9, zf, e - cx - 2, 2.1, 0.3, 'glass');
  b.box(a + 0.5, 0.9, zf, 1.0, 2.1, 0.4, 'plaster_dark');
  b.box(e - 0.5, 0.9, zf, 1.0, 2.1, 0.4, 'plaster_dark');
  b.box(cx, 3, zf, e - a, 1.0, 0.4, 'plaster_dark');
  b.sign(cx, 3.1, zf + face * 0.25, face > 0 ? 0 : Math.PI, 7, 0.8, name, bg, fg);
}

// ============================================================
//                          УЛИЦА
// ============================================================
export function buildStreet() {
  const b = new MapBuilder();
  const R = rng(4242);
  b.box(0, -1, 0, 140, 1, 90, 'concrete');
  b.box(0, 0, 0, 120, 0.02, 12, 'asphalt');
  b.box(0, 0, -7.5, 120, 0.15, 3, 'sidewalk');
  b.box(0, 0, 7.5, 120, 0.15, 3, 'sidewalk');
  for (let x = -57; x < 57; x += 6) b.deco(x, 0.025, 0, 3, 0.01, 0.2, 'road_mark');
  b.deco(-20, 0.025, -3, 1.2, 0.01, 5.5, 'road_mark');
  for (let i = 0; i < 6; i++) b.deco(-14, 0.025, -5 + i * 2, 1.4, 0.01, 0.6, 'road_mark'); // зебра

  const windowsRow = (x0, x1, z, face, y0, y1) => {
    for (let x = x0 + 2; x < x1 - 1; x += 3) {
      for (let y = y0; y < y1; y += 3.2) b.deco(x, y, z + face * 0.04, 1.4, 1.6, 0.06, R() > 0.72 ? 'window_lit' : 'window_dark');
    }
  };
  // ---- Северный ряд ----
  b.box(-46, 0, -16, 24, 16, 14, 'brick_dark'); // A: жилой дом
  windowsRow(-58, -34, -9, 1, 3, 15);
  b.box(34, 0, -16, 48, 14, 14, 'brick'); // C: большое здание
  windowsRow(10, 58, -9, 1, 3, 13);
  b.sign(34, 4.2, -8.9, 0, 8, 1.2, 'ОТЕЛЬ «ПОЛНОЧЬ»', '#2a0f10', '#ffb0a0');
  // B: ряд магазинов x[-30,6], z[-22,-9]
  const shops = [[-30, -18, 'АПТЕКА', '#0f3a24', '#a0ffc8'], [-18, -6, 'ПРОДУКТЫ', '#3a2c0c', '#ffe08a'], [-6, 6, 'КАФЕ', '#3a1020', '#ffb8d0']];
  b.box(-12, 4, -15.5, 36.4, 0.4, 13.5, 'roof');
  for (const [a, e, name, bg, fg] of shops) {
    const cx = (a + e) / 2;
    shopFront(b, a, e, -9, 1, name, bg, fg);
    b.wallX(a, e, -22, 0.4, 0, 4, 'brick', [[cx, 2.0, 2.8]]);
    b.light(cx, 3.5, -15, 0xffe8c0, 16, 13, R() > 0.5 ? 0.3 : 0.02);
    b.box(a + 0.15, 0, -15.5, 0.3, 4, 13, 'brick');
  }
  b.box(6, 0, -15.5, 0.4, 4, 13, 'brick');
  b.box(-12, 4.4, -9.1, 36.4, 0.9, 0.3, 'brick');
  b.box(-12, 4.4, -22, 36.4, 0.9, 0.3, 'brick');
  b.box(-30, 4.4, -15.5, 0.3, 0.9, 13, 'brick');
  // интерьеры магазинов
  b.box(-24, 0, -18, 4, 1.0, 0.8, 'wood'); b.box(-24, 0, -13, 5, 1.0, 0.8, 'wood'); // аптека: прилавки
  b.box(-29.2, 0, -15.5, 0.6, 2.2, 10, 'shelf_goods'); b.box(-19.2, 0, -19, 0.6, 2.2, 4, 'shelf_goods');
  for (const z of [-19, -15.5, -12]) b.box(-12, 0, z, 6.5, 1.6, 0.6, 'shelf_goods'); // продукты
  b.box(-7.3, 0, -14, 0.8, 1.0, 5, 'metal');
  for (const z of [-18, -13]) { b.box(0, 0, z, 1.4, 0.75, 1.4, 'wood'); b.box(-3, 0, z, 1.4, 0.75, 1.4, 'wood'); b.box(3, 0, z, 1.4, 0.75, 1.4, 'wood'); } // кафе
  b.box(0, 0, -20.7, 6, 1.1, 0.9, 'metal');
  // пожарная лестница в переулке 2 (x 6..10): подъём вдоль Z от z=-10 к z=-18
  b.stairs('z', -10, -1, 16, 0.5, 0.0, 4.4, 6.1, 7.7, 'metal');
  b.box(6.9, 4.4, -18.5, 1.6, 0.1, 1.0, 'metal');
  b.deco(8.8, 0.0, -14, 0.06, 1.1, 8, 'metal_dark');
  // крыша: вентиляция
  b.box(-22, 4.4, -18, 2.2, 1.3, 1.6, 'metal'); b.box(-10, 4.4, -15, 2.5, 1.5, 2.0, 'metal'); b.box(0, 4.4, -17, 1.2, 2.4, 1.2, 'brick');
  b.cyl(-26, 4.4, -12, 0.05, 4, 'metal_dark', { c: true });
  b.sign(-12, 5.6, -22.25, Math.PI, 6, 1.0, 'СДАЁТСЯ', '#101010', '#e0e0e0');
  // ---- Южный ряд ----
  b.box(-47, 0, 16, 22, 15, 14, 'brick_dark'); // D
  windowsRow(-58, -36, 9, -1, 3, 14);
  b.box(16, 0, 16, 16, 13, 14, 'brick'); // F
  windowsRow(8, 24, 9, -1, 3, 12);
  b.sign(16, 4.2, 8.9, Math.PI, 7, 1.2, 'ГОСТИНИЦА', '#1a1030', '#c8b0ff');
  const shopsS = [[-32, -20, 'КНИГИ', '#1f1a3a', '#c0b8ff'], [-20, -8, 'ОДЕЖДА', '#3a1030', '#ffb8ea'], [-8, 4, 'ЗАКУСОЧНАЯ', '#3a2a0c', '#ffd890']];
  b.box(-14, 4, 15.5, 36.4, 0.4, 13.5, 'roof');
  for (const [a, e, name, bg, fg] of shopsS) {
    const cx = (a + e) / 2;
    shopFront(b, a, e, 9, -1, name, bg, fg);
    b.wallX(a, e, 22, 0.4, 0, 4, 'brick', [[cx, 2.0, 2.8]]);
    b.light(cx, 3.5, 15, 0xffe8c0, 16, 13, R() > 0.5 ? 0.3 : 0.02);
    b.box(a + 0.15, 0, 15.5, 0.3, 4, 13, 'brick');
  }
  b.box(4, 0, 15.5, 0.4, 4, 13, 'brick');
  for (const z of [11.5, 15, 18.5]) b.box(-26, 0, z, 0.7, 2.0, 3, 'wood_dark');
  b.box(-14, 0, 13, 6, 0.9, 0.6, 'wood'); b.box(-14, 0, 18, 7, 1.0, 0.5, 'wood'); b.box(-11, 0, 15.5, 0.5, 2.0, 2.5, 'metal');
  b.box(-2, 0, 20.5, 6, 1.1, 0.9, 'metal'); for (const x of [-5, -2, 1]) { b.box(x, 0, 14, 1.4, 0.75, 1.4, 'wood'); b.box(x, 0, 17, 1.4, 0.75, 1.4, 'wood'); }
  b.box(-14, 4.4, 9.1, 36.4, 0.9, 0.3, 'brick'); b.box(-14, 4.4, 22, 36.4, 0.9, 0.3, 'brick');
  b.box(-6, 4.4, 15, 2.6, 1.4, 2.0, 'metal'); b.box(-24, 4.4, 17, 2, 1.0, 2, 'metal');
  // ---- Парковка ----
  b.box(41, 0.0, 22, 34, 0.02, 26, 'asphalt');
  for (let x = 28; x <= 56; x += 4) b.deco(x, 0.03, 15, 0.12, 0.01, 4.2, 'road_mark');
  for (let x = 28; x <= 56; x += 4) b.deco(x, 0.03, 27, 0.12, 0.01, 4.2, 'road_mark');
  const cols = ['paint_red', 'paint_blue', 'paint_gray', 'paint_white', 'paint_black', 'paint_yellow', 'paint_green'];
  for (let x = 30; x <= 54; x += 4) { if (R() > 0.25) car(b, x, 14.5, true, cols[Math.floor(R() * cols.length)]); }
  for (let x = 30; x <= 54; x += 4) { if (R() > 0.35) car(b, x, 27.6, true, cols[Math.floor(R() * cols.length)]); }
  b.box(30, 0, 21, 3, 3, 3, 'plaster'); b.box(30, 3, 21, 3.4, 0.3, 3.4, 'roof'); b.sign(30, 2.5, 19.4, 0, 2.2, 0.5, 'ОХРАНА', '#10202a', '#9ad8ff'); // будка
  b.box(26, 0, 12, 0.5, 1.2, 8, 'metal'); // шлагбаум-стойка
  // ---- Тыловая зона (север) ----
  for (const [x, z] of [[-40, -28], [-32, -30], [-2, -26], [14, -30], [26, -28], [44, -29]]) b.box(x, 0, z, 3.4, 1.4, 1.5, 'dumpster');
  for (const [x, z] of [[-48, -27], [-20, -29], [0, -31], [20, -26], [40, -26]]) { crates(b, x, 0, z, 5, R); b.box(x, 0.7, z, 1, 0.7, 1, 'crate'); }
  b.box(-12, 0, -27, 16, 2.4, 0.4, 'brick'); b.box(-12, 0, -33, 16, 2.4, 0.4, 'brick'); b.box(-20.2, 0, -30, 0.4, 2.4, 6, 'brick'); // кирпичный двор
  b.light(-12, 4, -30, 0xffe0a0, 14, 14, 0.2);
  // ---- Тыловая зона (юг) ----
  for (const [x, z] of [[-40, 30], [-26, 28], [-2, 30], [10, 28.5]]) b.box(x, 0, z, 3.4, 1.4, 1.5, 'dumpster');
  for (const [x, z] of [[-44, 27], [-16, 29], [8, 31], [16, 26]]) crates(b, x, 0, z, 6, R);
  b.box(-12, 0, 30, 14, 2.6, 0.4, 'brick'); b.box(-12, 0, 26, 14, 2.6, 0.4, 'brick'); b.box(-19, 0, 28, 0.4, 2.6, 4, 'brick');
  // ---- Уличная мебель ----
  for (let x = -54; x <= 54; x += 15) { streetlight(b, x, -8.2, -1, true); streetlight(b, x + 7.5, 8.2, 1, true); }
  for (const x of [-44, -4, 16]) { bench(b, x, 0.15, -7.5, 2, true, 'wood_dark'); }
  for (const x of [-40, 0]) { bench(b, x, 0.15, 7.5, 2, true, 'wood_dark'); b.box(x + 2.2, 0.15, 7.5, 0.6, 0.9, 0.6, 'metal_dark'); }
  for (const x of [-36, -9, 22]) b.box(x, 0.15, -6.5, 0.5, 0.9, 0.5, 'metal_dark');
  // остановка
  b.box(-44, 2.6, -7.5, 4.4, 0.12, 2, 'glass'); b.cyl(-46.2, 0.15, -7.5, 0.06, 2.5, 'metal', { s: true }); b.cyl(-41.8, 0.15, -7.5, 0.06, 2.5, 'metal', { s: true });
  b.box(-44, 0.15, -8.3, 4.2, 2.4, 0.08, 'glass'); b.sign(-44, 2.9, -6.45, 0, 2.2, 0.4, 'АВТОБУС 14', '#0e2a40', '#d8f0ff');
  // деревья в кадках
  for (const x of [-52, -28, 12, 40, 52]) { b.box(x, 0.15, 7.2, 1.0, 0.6, 1.0, 'concrete'); b.cyl(x, 0.7, 7.2, 0.12, 2.2, 'bark', { s: true }); b.cyl(x, 2.0, 7.2, 1.1, 1.6, 'foliage', { rt: 0.2 }); }
  // машины на проезжей части
  car(b, -34, -4.6, false, 'paint_gray'); car(b, -8, -4.6, false, 'paint_blue'); car(b, 24, -4.6, false, 'paint_red'); car(b, 44, -4.6, false, 'paint_white');
  car(b, -48, 4.6, false, 'paint_yellow'); car(b, -26, 4.6, false, 'paint_black'); car(b, 6, 4.6, false, 'paint_green'); car(b, 34, 4.6, false, 'paint_gray');
  car(b, 8, 0.2, true, 'paint_red'); car(b, -2, -1.4, false, 'paint_white'); // перекрыли дорогу
  b.box(-18, 0, 0.5, 1.2, 0.9, 0.3, 'hazard'); b.box(-16.6, 0, 0.5, 1.2, 0.9, 0.3, 'hazard');
  // светофор
  b.cyl(-14.6, 0.15, -6.9, 0.09, 4.2, 'metal_dark', { s: true });
  b.deco(-14.6, 3.4, -6.7, 0.35, 0.95, 0.3, 'metal_dark'); b.deco(-14.6, 3.9, -6.52, 0.18, 0.18, 0.05, 'neon_red');
  // знаки и граффити
  b.sign(-42, 2.0, -8.88, 0, 3.4, 1.2, 'НЕ ВЫХОДИ ПОСЛЕ ПОЛУНОЧИ', '#150a0a', '#ff6a5a');
  b.sign(20, 2.2, 8.9, Math.PI, 3.0, 1.0, 'ПАРКОВКА →', '#0f1a2a', '#9ad0ff');
  b.light(-30, 3.4, 0, 0x8cb0ff, 12, 16, 0.5);
  b.perimeter(-58, 58, -35, 35, 3, 'fence');
  b.poi('Магазины', -12, -15, 'shop').poi('Магазины', -14, 15, 'shop').poi('Парковка', 42, 22, 'parking').poi('Переулок', 8, -10, 'alley').poi('Переулок', -34, -15, 'alley').poi('Пожарная лестница', 7, -14, 'ladder').poi('Остановка', -44, -7.5, 'bus');
  b.spawns.humans = [[-50, 0], [-30, 1], [-10, 0], [12, 1], [30, 2], [50, 0], [-10, -26], [20, -26], [-30, 26], [8, 24], [44, 20], [-44, -26]];
  b.spawns.monsters = [[0, 3], [40, 22], [-44, 28]];
  b.bounds = { minX: -58, maxX: 58, minZ: -35, maxZ: 35 };
  b.env = { bg: 0x05070d, fog: [0x070a12, 0.022], hemi: [0x5870a0, 0x151515, 0.55], moon: { color: 0x8aa4ff, i: 1.1, dir: [0.3, 0.8, -0.4] }, audio: 'street', dust: false, rain: true, stars: true, flash: 40 };
  return b;
}

// ============================================================
//                        СПОРТЗАЛ
// ============================================================
function hoop(b, side) {
  // side: +1 — восточная сторона зала, -1 — западная
  b.box(side * 17.8, 0, 0, 0.8, 0.7, 0.8, 'mat_red');
  b.cyl(side * 17.8, 0.7, 0, 0.1, 2.4, 'metal', { s: true });
  b.deco(side * 16.5, 3.0, 0, 2.6, 0.1, 0.1, 'metal');
  b.deco(side * 15.2, 2.6, 0, 0.06, 1.05, 1.8, 'paint_white');
  b.ring(side * 14.75, 2.62, 0, 0.23, 0.02, 'paint_red', 'y');
}

export function buildGym() {
  const b = new MapBuilder();
  const R = rng(777);
  b.box(0, -1, 0, 100, 1, 60, 'concrete');
  // главный зал x[-20,20], z[-13,13]
  b.box(0, 0, 0, 40, 0.04, 26, 'court');
  b.box(-26, 0, 0, 12, 0.04, 26, 'tile_floor');
  b.box(26, 0, 0, 12, 0.04, 26, 'concrete');
  // внешние стены
  b.wallX(-32, 32, -13, 0.6, 0, 9, 'brick_dark');
  b.wallX(-32, 32, 13, 0.6, 0, 9, 'brick_dark');
  b.wallZ(-13, 13, -32, 0.6, 0, 9, 'brick_dark');
  b.wallZ(-13, 13, 32, 0.6, 0, 9, 'brick_dark');
  // стена между залом и раздевалками (двери в z=-6 и z=6)
  b.wallZ(-13, 13, -20, 0.5, 0, 9, 'plaster', [[-6, 2.4, 2.8], [6, 2.4, 2.8]]);
  // стена между залом и складами (двери)
  b.wallZ(-13, 13, 20, 0.5, 0, 9, 'plaster', [[-9, 2.4, 2.8], [-2, 2.4, 2.8], [9, 2.4, 2.8]]);
  // крыша
  b.box(0, 9, 0, 65, 0.4, 27, 'roof');
  b.box(-26, 4.4, 0, 12.4, 0.4, 26, 'ceiling');
  b.box(26, 4.4, 0, 12.4, 0.4, 26, 'ceiling');
  // фермы под потолком
  for (let x = -18; x <= 18; x += 6) b.deco(x, 8.4, 0, 0.3, 0.5, 26, 'metal_dark');
  for (let z = -10; z <= 10; z += 5) b.deco(0, 8.1, z, 40, 0.3, 0.3, 'metal_dark');
  for (let x = -15; x <= 15; x += 10) {
    for (const z of [-6, 6]) { b.deco(x, 7.6, z, 2.2, 0.12, 0.5, 'lamp'); b.light(x, 7.2, z, 0xfff1dc, 30, 20, (x + z) % 7 === 0 ? 0.5 : 0.05); }
  }
  // окна под потолком
  for (let x = -16; x <= 16; x += 8) { b.deco(x, 6.2, -12.66, 3.6, 1.2, 0.05, 'window_lit'); b.deco(x, 6.2, 12.66, 3.6, 1.2, 0.05, 'window_dark'); }
  hoop(b, 1);
  hoop(b, -1);
  // трибуны вдоль северной стены (z -13..-8.5)
  for (let i = 0; i < 5; i++) b.box(0, 0, -12.5 + i * 0.9, 32, 0.38 * (i + 1) + 0.04, 0.9, 'bleacher');
  for (const x of [-16.2, 16.2]) b.box(x, 0, -10.5, 0.2, 2.0, 5, 'metal');
  // мезонин (беговая дорожка) вдоль южной стены, z 8.5..13, y=4.4
  b.box(0, 4.0, 10.75, 39.5, 0.4, 4.5, 'tile_floor');
  b.box(-1.9, 4.4, 8.5, 35.2, 1.1, 0.1, 'metal'); // ограждение
  b.deco(-1.9, 5.5, 8.5, 35.2, 0.06, 0.14, 'metal_dark');
  b.stairs('z', 1.5, 1, 14, 0.5, 0.0, 4.4, 17, 19.4, 'metal');
  // раздевалки (запад)
  b.wallX(-32, -20, 0, 0.4, 0, 4.4, 'tile_wall');
  for (const s of [-1, 1]) {
    const zc = s * 6.5;
    b.box(-26, 0, s * 12.45, 11, 2.0, 0.55, 'locker');
    b.box(-31.45, 0, zc, 0.55, 2.0, 11, s < 0 ? 'locker_blue' : 'locker');
    bench(b, -25, 0, zc - 1.8, 6, true); bench(b, -25, 0, zc + 1.8, 6, true);
    for (let k = 0; k < 3; k++) { // душевые кабины
      b.box(-28.5 + k * 2.0, 0, s * 1.4, 0.1, 2.2, 1.8, 'tile_wall');
    }
    b.box(-21.2, 0, s * 1.4, 0.1, 2.2, 1.8, 'tile_wall');
    b.deco(-26, 2.3, s * 1.0, 8, 0.05, 1.7, 'tile_wall');
    b.light(-26, 3.6, zc, 0xdfeeff, 14, 13, s < 0 ? 0.4 : 0.05);
    b.sign(-19.7, 3.2, s * 6, Math.PI / 2, 2.4, 0.5, s < 0 ? 'РАЗДЕВАЛКА М' : 'РАЗДЕВАЛКА Ж', '#14263a', '#cfe6ff');
  }
  // склады (восток)
  b.wallX(20, 32, -4.5, 0.4, 0, 4.4, 'plaster');
  b.wallX(20, 32, 4.5, 0.4, 0, 4.4, 'plaster');
  for (const [zc, dz, name] of [[-8.75, -9, 'СКЛАД 1'], [0, -2, 'ИНВЕНТАРЬ'], [8.75, 9, 'СКЛАД 2']]) {
    b.sign(19.7, 3.3, dz, -Math.PI / 2, 2.4, 0.5, name, '#2a1f10', '#ffe0a0');
    for (let x = 23; x < 31; x += 3) b.box(x, 0, zc + (zc === 0 ? 0 : (zc < 0 ? -1.3 : 1.3)), 0.6, 2.2, 5, 'shelf_goods');
    crates(b, 30, 0, zc, 3, R);
    b.light(26, 3.6, zc, 0xffe5b8, 13, 11, R() > 0.5 ? 0.45 : 0.04);
  }
  for (let i = 0; i < 4; i++) b.box(29, 0, 2.6 + i * 0.5, 0.8, 0.5, 0.45, 'rubber'); // тележка с мячами
  // под мезонином: клетки инвентаря, скамьи
  b.box(-14, 0, 11.5, 6, 2.2, 0.15, 'fence'); b.box(-14, 0, 12.6, 6, 2.2, 0.15, 'fence');
  b.box(-17, 0, 12, 0.15, 2.2, 1.3, 'fence'); b.box(-11, 0, 12, 0.15, 2.2, 1.3, 'fence');
  crates(b, -14, 0, 12, 4, R);
  for (let i = 0; i < 4; i++) b.box(-4 + i * 4, 0, 11.4, 2, 0.8, 1.2, i % 2 ? 'mat_blue' : 'mat_red');
  b.box(6, 0, 12, 1.2, 2.0, 1.2, 'locker'); b.box(8, 0, 12.2, 1.2, 2.0, 1.2, 'locker_blue');
  // скамейки запасных и стойки
  bench(b, -8, 0, -7.6, 5, true, 'wood_dark'); bench(b, 8, 0, -7.6, 5, true, 'wood_dark');
  for (const x of [-6, 6]) b.box(x, 0, 6.5, 1.2, 0.8, 0.8, 'rubber');
  b.deco(0, 0.045, 0, 0.8, 0.01, 0.8, 'paint_white');
  // табло
  b.deco(0, 6.8, 12.6, 5, 1.8, 0.2, 'screen');
  b.sign(0, 6.8, 12.48, Math.PI, 4.6, 1.5, 'ДОМ 00 : 00 ГОСТИ', '#050505', '#ff3a2a');
  b.sign(-8.5, 4.2, -12.6, 0, 6, 1.2, 'СПОРТЗАЛ «ТИТАН»', '#101820', '#9fd0ff');
  // колонны
  for (const x of [-12, 12]) { b.box(x, 0, 12.2, 0.7, 9, 0.7, 'concrete'); }
  b.poi('Корт', 0, 0, 'court').poi('Раздевалки', -26, 0, 'locker').poi('Склады', 26, 0, 'storage').poi('Трибуны', 0, -11, 'bleachers').poi('Мезонин', 0, 11, 'upper').poi('Лестница', 18.2, 4, 'ladder');
  b.spawns.humans = [[-8, -3], [8, -3], [-8, 3], [8, 3], [0, 0], [-26, -6], [-26, 6], [26, -9], [26, 9], [-14, 0], [14, 0], [0, 7]];
  b.spawns.monsters = [[0, -1], [-8, 6], [8, -5]];
  b.bounds = { minX: -32, maxX: 32, minZ: -13, maxZ: 13 };
  b.env = { bg: 0x050608, fog: [0x07080b, 0.03], hemi: [0x8ea0c0, 0x201810, 0.7], moon: null, audio: 'gym', dust: true, rain: false, stars: false, flash: 40 };
  return b;
}

// ============================================================
//                       ЛАБОРАТОРИЯ
// ============================================================
export const LAB_PLATFORMS = [
  { id: 'm:school', kind: 'map', value: 'school', x: -9, z: -8, r: 1.7 },
  { id: 'm:street', kind: 'map', value: 'street', x: 0, z: -8, r: 1.7 },
  { id: 'm:gym', kind: 'map', value: 'gym', x: 9, z: -8, r: 1.7 },
  { id: 'd:shifter', kind: 'mode', value: 'shifter', x: -9, z: 8, r: 1.7 },
  { id: 'd:classic', kind: 'mode', value: 'classic', x: 0, z: 8, r: 1.7 },
  { id: 'd:two', kind: 'mode', value: 'two', x: 9, z: 8, r: 1.7 },
];

export function buildLab() {
  const b = new MapBuilder();
  const R = rng(99);
  b.box(0, -1, 0, 80, 1, 60, 'concrete');
  b.box(0, 0, 0, 40, 0.04, 28, 'lab_floor');
  b.wallX(-20, 20, -14, 0.6, 0, 5.6, 'lab_wall');
  b.wallX(-20, 20, 14, 0.6, 0, 5.6, 'lab_wall');
  b.wallZ(-14, 14, -20, 0.6, 0, 5.6, 'lab_wall');
  b.wallZ(-14, 14, 20, 0.6, 0, 5.6, 'lab_wall');
  b.box(0, 5.6, 0, 41, 0.4, 29, 'ceiling');
  // панели на стенах и зелёная подсветка
  for (let x = -18; x <= 18; x += 4) { b.deco(x, 1.2, -13.66, 3.4, 2.6, 0.05, 'lab_panel'); b.deco(x, 0.9, 13.66, 3.4, 2.2, 0.05, 'lab_panel'); }
  b.deco(0, 0.045, 0, 38, 0.01, 0.5, 'hazard');
  b.deco(0, 0.045, 0, 0.5, 0.01, 26, 'hazard');
  // платформы голосования
  for (const p of LAB_PLATFORMS) {
    b.box(p.x, 0.04, p.z, 3.4, 0.12, 3.4, 'platform');
    b.deco(p.x, 0.17, p.z, 3.0, 0.02, 3.0, 'neon_blue');
    for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) b.cyl(p.x + dx, 0.16, p.z + dz, 0.05, 0.6, 'lamp', { c: false });
  }
  // оборудование вдоль стен
  for (let x = -17; x <= 17; x += 3.4) {
    if (Math.abs(x) < 2) continue;
    b.box(x, 0, -13, 2.6, 0.95, 0.9, 'metal');
    b.deco(x, 0.95, -13.1, 0.5, 0.35, 0.3, 'metal_dark');
    b.deco(x + 0.8, 0.95, -13.1, 0.3, 0.55, 0.3, 'paint_white');
  }
  for (let x = -17; x <= 13; x += 2.2) b.box(x, 0, 13, 1.8, 2.0, 0.9, 'metal_dark'), b.deco(x, 1.4, 12.54, 1.2, 0.3, 0.04, 'neon_blue');
  // центральные столы с колбами
  b.box(-15, 0, 0, 1.6, 0.9, 5, 'metal'); b.box(15, 0, 0, 1.6, 0.9, 5, 'metal');
  for (let i = 0; i < 4; i++) { b.deco(-15, 0.9, -1.8 + i * 1.2, 0.3, 0.45, 0.3, 'glass'); b.deco(15, 0.9, -1.8 + i * 1.2, 0.3, 0.45, 0.3, 'liquid'); }
  // капсулы с чудовищем (декорация, предупреждает игроков)
  for (const x of [-18, 18]) {
    b.cyl(x, 0, -9, 1.2, 0.3, 'metal_dark', { s: true });
    b.cyl(x, 0.3, -9, 1.0, 3.6, 'liquid', { c: false });
    b.cyl(x, 0.3, -9, 1.06, 3.6, 'glass', { c: false });
    b.cyl(x, 3.9, -9, 1.2, 0.3, 'metal_dark', { c: false });
    // силуэт
    b.deco(x, 0.5, -9, 0.7, 1.3, 0.5, 'paint_black'); b.deco(x, 1.8, -9, 0.9, 1.1, 0.5, 'paint_black'); b.deco(x, 2.9, -9, 0.45, 0.5, 0.45, 'paint_black');
    b.deco(x - 0.2, 3.1, -8.8, 0.08, 0.08, 0.06, 'neon_red'); b.deco(x + 0.2, 3.1, -8.8, 0.08, 0.08, 0.06, 'neon_red');
    b.invisible(x, 0.3, -9, 2.0, 3.6, 2.0);
    b.light(x, 2, -9, 0x40ff90, 14, 9, 0.2);
  }
  // потолочные лампы и трубы
  for (let x = -15; x <= 15; x += 7.5) for (const z of [-7, 0, 7]) { b.deco(x, 5.4, z, 2.4, 0.08, 0.5, 'lamp'); }
  for (const [x, z] of [[-10, 0], [10, 0], [0, 0], [0, -9], [0, 9], [-16, 8], [16, 8]]) b.light(x, 4.8, z, 0xdff4ff, 28, 16, (x + z) % 3 === 0 ? 0.15 : 0.02);
  for (let z = -12; z <= 12; z += 6) b.deco(0, 5.1, z, 40, 0.18, 0.18, 'metal');
  // экран и вывески
  b.deco(0, 2.4, -13.6, 9, 2.6, 0.1, 'screen');
  b.sign(0, 2.4, -13.5, 0, 8.6, 2.4, 'ИССЛЕДОВАТЕЛЬСКАЯ ЛАБОРАТОРИЯ', '#04100c', '#7dffb0');
  b.sign(-9, 3.9, -13.5, 0, 4.2, 0.7, '↓ КАРТА ↓', '#041018', '#7fd0ff');
  b.sign(0, 4.7, 13.5, Math.PI, 5, 0.8, 'ОПАСНО: БИОЛОГИЧЕСКИЙ ОБЪЕКТ', '#2a1000', '#ffb000');
  b.sign(0, 3.5, 13.65, Math.PI, 2.4, 0.5, 'ВЫХОД', '#103018', '#9ef0b0');
  void R;
  b.spawns.humans = [[-3, 0], [3, 0], [-3, 2], [3, 2], [0, 3], [0, -3], [-5, -2], [5, -2], [-5, 3], [5, 3]];
  b.spawns.monsters = [];
  b.bounds = { minX: -20, maxX: 20, minZ: -14, maxZ: 14 };
  b.env = { bg: 0x03070a, fog: [0x041014, 0.018], hemi: [0x9fe8ff, 0x0a1410, 0.8], moon: null, audio: 'lab', dust: true, rain: false, stars: false, flash: 40 };
  return b;
}

// Сдвигает точки появления, если они попали внутрь мебели (проверка по самому крупному телу — монстру).
function fixSpawns(def) {
  const free = (x, z) => !hitAny(x, 0.06, z, BODY.monster.r + 0.1, BODY.monster.h, def.solids);
  for (const key of ['humans', 'monsters']) {
    def.spawns[key] = def.spawns[key].map(([x, z]) => {
      if (free(x, z)) return [x, z];
      for (let rad = 0.5; rad <= 8; rad += 0.5) {
        for (let a = 0; a < 16; a++) {
          const nx = x + Math.cos((a / 16) * Math.PI * 2) * rad, nz = z + Math.sin((a / 16) * Math.PI * 2) * rad;
          if (free(nx, nz)) return [Math.round(nx * 10) / 10, Math.round(nz * 10) / 10];
        }
      }
      return [x, z];
    });
  }
}

const CACHE = {};
export function getMap(id) {
  if (!CACHE[id]) {
    const def = id === 'school' ? buildSchool() : id === 'street' ? buildStreet() : id === 'gym' ? buildGym() : buildLab();
    def.id = id;
    def.solids = makeSolids(def.boxes);
    fixSpawns(def);
    CACHE[id] = def;
  }
  return CACHE[id];
}
