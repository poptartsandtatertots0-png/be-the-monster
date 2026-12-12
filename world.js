// Строит 3D-сцену из описания карты (shared/maps.js): объединённая геометрия по материалам, свет, вывески, погода.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getMaterial, matSpec, textTexture } from './textures.js';

function boxGeo(b) {
  const g = new THREE.BoxGeometry(b.w, b.h, b.d);
  const spec = matSpec(b.m);
  const t = spec && spec.tile;
  if (t) {
    const uv = g.attributes.uv;
    // порядок граней BoxGeometry: +x, -x, +y, -y, +z, -z (по 4 вершины)
    const dims = [[b.d, b.h], [b.d, b.h], [b.w, b.d], [b.w, b.d], [b.w, b.h], [b.w, b.h]];
    for (let f = 0; f < 6; f++) {
      for (let i = 0; i < 4; i++) {
        const k = f * 4 + i;
        uv.setXY(k, (uv.getX(k) * dims[f][0]) / t[0], (uv.getY(k) * dims[f][1]) / t[1]);
      }
    }
  }
  g.translate(b.x, b.y + b.h / 2, b.z);
  return g;
}

export function buildWorld(def, quality) {
  const group = new THREE.Group();
  const buckets = new Map();
  const push = (key, mat, cast, geo) => {
    const k = `${key}|${cast ? 1 : 0}`;
    if (!buckets.has(k)) buckets.set(k, { mat, cast, geos: [] });
    buckets.get(k).geos.push(geo);
  };
  for (const b of def.boxes) {
    if (!b.m) continue; // невидимые коллайдеры
    push(b.m, b.m, b.c, boxGeo(b));
  }
  for (const c of def.cyls) {
    const g = new THREE.CylinderGeometry(c.rt, c.r, c.h, 14, 1);
    if (c.ax === 'x') g.rotateZ(Math.PI / 2);
    else if (c.ax === 'z') g.rotateX(Math.PI / 2);
    g.translate(c.x, c.y + (c.ax === 'y' ? c.h / 2 : 0), c.z);
    push(c.m, c.m, c.c, g);
  }
  for (const r of def.rings) {
    const g = new THREE.TorusGeometry(r.r, r.t, 8, 20);
    if (r.ax === 'y') g.rotateX(Math.PI / 2);
    g.translate(r.x, r.y, r.z);
    push(r.m, r.m, false, g);
  }
  let tris = 0;
  for (const { mat, cast, geos } of buckets.values()) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    tris += merged.index ? merged.index.count / 3 : 0;
    const m = new THREE.Mesh(merged, getMaterial(mat));
    m.castShadow = cast && quality > 0 && !getMaterial(mat).transparent;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    group.add(m);
  }
  // вывески
  for (const s of def.signs) {
    const tex = textTexture(s.text, { w: 512, h: Math.max(64, Math.round(512 * (s.h / s.w))), bg: s.bg, fg: s.fg, font: `bold ${Math.round(512 * (s.h / s.w) * 0.55)}px Arial, sans-serif` });
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: new THREE.Color(s.fg), emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.6, side: THREE.DoubleSide });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), mat);
    p.position.set(s.x, s.y, s.z);
    p.rotation.y = s.ry;
    group.add(p);
  }
  group.userData.tris = tris;
  return group;
}

// Небо: звёзды, луна
export function buildSky(def) {
  const g = new THREE.Group();
  if (def.env.stars) {
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * Math.PI * 2, v = Math.random() * 0.45 + 0.05, r = 220;
      pos[i * 3] = Math.cos(u) * Math.cos(v) * r; pos[i * 3 + 1] = Math.sin(v) * r; pos[i * 3 + 2] = Math.sin(u) * Math.cos(v) * r;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })));
    if (def.env.moon) {
      const d = def.env.moon.dir;
      const moon = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 14), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false }));
      moon.position.set(d[0] * 200, Math.abs(d[1]) * 160 + 30, d[2] * 200);
      g.add(moon);
    }
  }
  return g;
}

// Погода: дождь и пыль/споры вокруг камеры
export class Weather {
  constructor(def) {
    this.rain = null; this.dust = null;
    if (def.env.rain) {
      const n = 1400, pos = new Float32Array(n * 6);
      this.rainN = n;
      for (let i = 0; i < n; i++) {
        const x = (Math.random() - 0.5) * 50, y = Math.random() * 24, z = (Math.random() - 0.5) * 50;
        pos.set([x, y, z, x - 0.05, y - 0.6, z], i * 6);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.35, fog: true }));
      this.rain.frustumCulled = false;
    }
    if (def.env.dust) {
      const n = 260, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 30, Math.random() * 6, (Math.random() - 0.5) * 30], i * 3);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xbfc8d0, size: 0.04, transparent: true, opacity: 0.5, depthWrite: false }));
      this.dust.frustumCulled = false;
    }
  }
  attach(scene) { if (this.rain) scene.add(this.rain); if (this.dust) scene.add(this.dust); }
  update(dt, cam) {
    if (this.rain) {
      const a = this.rain.geometry.attributes.position.array;
      for (let i = 0; i < this.rainN; i++) {
        const o = i * 6, dy = dt * 22;
        a[o + 1] -= dy; a[o + 4] -= dy;
        if (a[o + 1] < -1) { const y = 22 + Math.random() * 4; a[o + 1] = y; a[o + 4] = y - 0.6; }
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      this.rain.position.set(cam.x, 0, cam.z);
    }
    if (this.dust) {
      const a = this.dust.geometry.attributes.position.array;
      for (let i = 0; i < a.length; i += 3) { a[i] += Math.sin(i + performance.now() * 0.0003) * dt * 0.1; a[i + 1] += dt * 0.03; if (a[i + 1] > 6) a[i + 1] = 0; }
      this.dust.geometry.attributes.position.needsUpdate = true;
      this.dust.position.set(cam.x, cam.y - 2, cam.z);
    }
  }
  dispose(scene) { [this.rain, this.dust].forEach((o) => { if (o) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } }); }
}

// Пул динамических огней: реальных PointLight мало, их двигают к ближайшим источникам карты (производительно на телефонах).
export class LightPool {
  constructor(scene, def, n) {
    this.def = def;
    this.lights = [];
    for (let i = 0; i < n; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 1.6); scene.add(l); this.lights.push(l); }
    this.scene = scene;
  }
  update(px, py, pz, t) {
    const L = this.def.lights;
    const scored = [];
    for (let i = 0; i < L.length; i++) {
      const l = L[i];
      const d = (l.x - px) ** 2 + (l.y - py) ** 2 * 2 + (l.z - pz) ** 2;
      scored.push([d, i]);
    }
    scored.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < this.lights.length; k++) {
      const pl = this.lights[k];
      if (k >= scored.length) { pl.intensity = 0; continue; }
      const l = L[scored[k][1]];
      pl.position.set(l.x, l.y, l.z);
      pl.color.setHex(l.color);
      pl.distance = l.dist;
      let f = 1;
      if (l.flicker > 0) {
        const s = Math.sin(t * 13 + l.x * 3.1) * Math.sin(t * 7.3 + l.z);
        if (s > 1 - l.flicker * 2.2) f = 0.12 + Math.random() * 0.3;
      }
      pl.intensity = l.i * 2.4 * f;
    }
  }
  dispose() { this.lights.forEach((l) => this.scene.remove(l)); }
}
