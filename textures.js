// Процедурные текстуры и материалы (рисуются на canvas, внешних файлов нет).
import * as THREE from 'three';
import { rng } from './core.js';

const cache = new Map();
let aniso = 4;
export function setAnisotropy(n) { aniso = n; }

function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function noise(ctx, w, h, amt, R, size = 1) {
  for (let i = 0; i < (w * h) / (size * size) / 2; i++) {
    const v = Math.floor(R() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${amt * R()})`;
    ctx.fillRect(R() * w, R() * h, size, size);
  }
}
function fill(ctx, w, h, c) { ctx.fillStyle = c; ctx.fillRect(0, 0, w, h); }

// spec: color, rough, metal, tile:[горизонт, вертикаль] в метрах (null — растянуть), draw(ctx,w,h,R), bump, em, emI, opacity, side
const S = {
  grass: { color: '#2d4a24', rough: 1, tile: [4, 4], size: 256, bump: 0.8, draw(c, w, h, R) { fill(c, w, h, '#2f4d26'); for (let i = 0; i < 3500; i++) { c.strokeStyle = `hsl(${85 + R() * 30},${35 + R() * 25}%,${14 + R() * 20}%)`; c.beginPath(); const x = R() * w, y = R() * h; c.moveTo(x, y); c.lineTo(x + R() * 4 - 2, y - 3 - R() * 6); c.stroke(); } } },
  asphalt: { color: '#2a2b2e', rough: 0.95, tile: [6, 6], size: 256, bump: 1, draw(c, w, h, R) { fill(c, w, h, '#2b2c30'); noise(c, w, h, 0.5, R, 1.5); c.strokeStyle = 'rgba(0,0,0,0.5)'; for (let i = 0; i < 4; i++) { c.beginPath(); let x = R() * w, y = R() * h; c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += R() * 40 - 20; y += R() * 40 - 20; c.lineTo(x, y); } c.stroke(); } } },
  sidewalk: { color: '#6e6e6a', rough: 0.9, tile: [2, 2], size: 256, bump: 1, draw(c, w, h, R) { fill(c, w, h, '#74746f'); noise(c, w, h, 0.25, R, 1.5); c.strokeStyle = '#3d3d3a'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); } },
  concrete: { color: '#6b6b69', rough: 0.95, tile: [4, 4], size: 256, bump: 0.7, draw(c, w, h, R) { fill(c, w, h, '#6a6a68'); noise(c, w, h, 0.35, R, 2); for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(30,30,30,${0.05 + R() * 0.08})`; c.beginPath(); c.arc(R() * w, R() * h, 20 + R() * 40, 0, 7); c.fill(); } } },
  brick: { color: '#7a3b2c', rough: 0.9, tile: [2, 2], size: 256, bump: 1.4, draw(c, w, h, R) { fill(c, w, h, '#4a2a22'); const bh = h / 8, bw = w / 4; for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) { const x = k * bw + (r % 2 ? bw / 2 : 0); c.fillStyle = `hsl(${8 + R() * 10},${40 + R() * 20}%,${26 + R() * 12}%)`; c.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4); } noise(c, w, h, 0.2, R, 1.5); } },
  brick_dark: { color: '#4a2f2c', rough: 0.9, tile: [2, 2], size: 256, bump: 1.4, draw(c, w, h, R) { fill(c, w, h, '#2a1c1a'); const bh = h / 8, bw = w / 4; for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) { const x = k * bw + (r % 2 ? bw / 2 : 0); c.fillStyle = `hsl(${5 + R() * 12},${25 + R() * 15}%,${15 + R() * 10}%)`; c.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4); } noise(c, w, h, 0.2, R, 1.5); } },
  plaster: { color: '#b9b4a4', rough: 0.95, tile: [3, 3], size: 256, bump: 0.3, draw(c, w, h, R) { fill(c, w, h, '#b7b2a2'); noise(c, w, h, 0.18, R, 2); for (let i = 0; i < 5; i++) { c.fillStyle = `rgba(70,60,40,${0.03 + R() * 0.05})`; c.beginPath(); c.arc(R() * w, R() * h, 30 + R() * 50, 0, 7); c.fill(); } } },
  plaster_dark: { color: '#6a6760', rough: 0.95, tile: [3, 3], size: 256, bump: 0.3, draw(c, w, h, R) { fill(c, w, h, '#69665f'); noise(c, w, h, 0.22, R, 2); } },
  tile_floor: { color: '#8d9296', rough: 0.4, tile: [3, 3], size: 256, bump: 0.2, draw(c, w, h, R) { for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const v = 130 + R() * 25 + ((i + k) % 2 ? 18 : 0); c.fillStyle = `rgb(${v},${v + 4},${v + 8})`; c.fillRect(i * w / 4 + 1.5, k * h / 4 + 1.5, w / 4 - 3, h / 4 - 3); } c.strokeStyle = '#3a3d40'; c.lineWidth = 3; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * w / 4, 0); c.lineTo(i * w / 4, h); c.moveTo(0, i * h / 4); c.lineTo(w, i * h / 4); c.stroke(); } noise(c, w, h, 0.12, R, 2); } },
  tile_wall: { color: '#b8c4c8', rough: 0.3, tile: [2, 2], size: 256, bump: 0.5, draw(c, w, h, R) { fill(c, w, h, '#9aa4a8'); for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { const v = 175 + R() * 20; c.fillStyle = `rgb(${v},${v + 8},${v + 10})`; c.fillRect(i * w / 8 + 1, k * h / 8 + 1, w / 8 - 2, h / 8 - 2); } } },
  wood_floor: { color: '#8a6238', rough: 0.55, tile: [2, 2], size: 256, bump: 0.5, draw(c, w, h, R) { for (let i = 0; i < 8; i++) { c.fillStyle = `hsl(${28 + R() * 6},${45 + R() * 15}%,${28 + R() * 12}%)`; c.fillRect(i * w / 8, 0, w / 8, h); for (let k = 0; k < 18; k++) { c.strokeStyle = `rgba(30,15,5,${0.1 + R() * 0.15})`; c.beginPath(); const x = i * w / 8 + R() * w / 8; c.moveTo(x, 0); c.lineTo(x + R() * 4 - 2, h); c.stroke(); } c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(i * w / 8, 0, 1.5, h); } } },
  court: { color: '#9a6a3a', rough: 0.35, tile: null, size: 1024, aspect: 26 / 40, bump: 0.2, draw(c, w, h, R) { for (let i = 0; i < 52; i++) { c.fillStyle = `hsl(${30 + R() * 5},${55 + R() * 10}%,${42 + R() * 8}%)`; c.fillRect(0, i * h / 52, w, h / 52 + 1); } noise(c, w, h, 0.1, R, 2); const sx = w / 40, sz = h / 26; c.fillStyle = 'rgba(160,30,25,0.55)'; c.fillRect(6 * sx, 5.5 * sz, 28 * sx, 15 * sz); c.strokeStyle = '#f2eee0'; c.lineWidth = 6; c.strokeRect(6 * sx, 5.5 * sz, 28 * sx, 15 * sz); c.beginPath(); c.moveTo(20 * sx, 5.5 * sz); c.lineTo(20 * sx, 20.5 * sz); c.stroke(); c.beginPath(); c.arc(20 * sx, 13 * sz, 1.8 * sx, 0, 7); c.stroke(); for (const side of [0, 1]) { const bx = side ? 34 * sx : 6 * sx, dir = side ? -1 : 1; c.fillStyle = 'rgba(30,50,140,0.55)'; c.fillRect(bx, 10 * sz, dir * 5.8 * sx, 6 * sz); c.strokeRect(bx, 10 * sz, dir * 5.8 * sx, 6 * sz); c.beginPath(); c.arc(bx + dir * 5.8 * sx, 13 * sz, 1.8 * sx, 0, 7); c.stroke(); c.beginPath(); c.arc(bx + dir * 1.575 * sx, 13 * sz, 6.75 * sx, -1.2 * dir + (side ? Math.PI : 0), 1.2 * dir + (side ? Math.PI : 0), side === 1); c.stroke(); } } },
  wood: { color: '#6b4a2c', rough: 0.7, tile: [1, 1], size: 256, bump: 0.6, draw(c, w, h, R) { fill(c, w, h, '#6b4a2c'); for (let k = 0; k < 40; k++) { c.strokeStyle = `rgba(${R() > 0.5 ? '20,10,0' : '150,100,60'},${0.1 + R() * 0.2})`; c.beginPath(); const y = R() * h; c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + R() * 8 - 4, w * 0.6, y + R() * 8 - 4, w, y + R() * 6 - 3); c.stroke(); } } },
  wood_dark: { color: '#3b2a1c', rough: 0.7, tile: [1, 1], size: 256, bump: 0.6, draw(c, w, h, R) { fill(c, w, h, '#3d2b1b'); for (let k = 0; k < 40; k++) { c.strokeStyle = `rgba(${R() > 0.5 ? '10,5,0' : '100,70,40'},${0.1 + R() * 0.2})`; c.beginPath(); const y = R() * h; c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + R() * 8 - 4, w * 0.6, y + R() * 8 - 4, w, y + R() * 6 - 3); c.stroke(); } } },
  metal: { color: '#8a9096', rough: 0.45, metal: 0.7, tile: [1, 1], size: 256, bump: 0.2, draw(c, w, h, R) { fill(c, w, h, '#888e94'); for (let k = 0; k < 120; k++) { c.strokeStyle = `rgba(${R() > 0.5 ? '255,255,255' : '0,0,0'},${0.04 + R() * 0.07})`; c.beginPath(); const y = R() * h; c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } } },
  metal_dark: { color: '#33373c', rough: 0.5, metal: 0.7, tile: [1, 1], size: 128, draw(c, w, h, R) { fill(c, w, h, '#33373c'); noise(c, w, h, 0.2, R, 1); } },
  locker: { color: '#5d6e7a', rough: 0.45, metal: 0.5, tile: [0.6, 2.0], size: 256, bump: 0.8, draw(c, w, h, R) { fill(c, w, h, '#53646f'); c.fillStyle = '#44535d'; c.fillRect(6, 6, w - 12, h - 12); for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(w * 0.25, 18 + i * 9, w * 0.5, 3); } c.fillStyle = '#b8c0c6'; c.fillRect(w * 0.78, h * 0.5, 8, 24); noise(c, w, h, 0.2, R, 1.5); c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); } },
  locker_blue: { color: '#365a85', rough: 0.45, metal: 0.5, tile: [0.6, 2.0], size: 256, bump: 0.8, draw(c, w, h, R) { fill(c, w, h, '#2f5078'); c.fillStyle = '#274468'; c.fillRect(6, 6, w - 12, h - 12); for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(w * 0.25, 18 + i * 9, w * 0.5, 3); } c.fillStyle = '#c0c8d0'; c.fillRect(w * 0.78, h * 0.5, 8, 24); noise(c, w, h, 0.2, R, 1.5); c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); } },
  board: { color: '#1f3a2d', rough: 0.8, tile: null, size: 256, draw(c, w, h, R) { fill(c, w, h, '#1d3528'); for (let i = 0; i < 30; i++) { c.strokeStyle = `rgba(230,230,220,${0.03 + R() * 0.08})`; c.lineWidth = 2 + R() * 6; c.beginPath(); c.moveTo(R() * w, R() * h); c.lineTo(R() * w, R() * h); c.stroke(); } c.strokeStyle = 'rgba(235,235,225,0.65)'; c.lineWidth = 2; c.font = '20px sans-serif'; c.fillStyle = 'rgba(235,235,225,0.7)'; c.fillText('x² + y² = r²', 20, 70); c.fillText('2 + 2 = ?', 130, 150); } },
  glass: { color: '#8fb4c8', rough: 0.05, metal: 0.1, tile: [1, 1], size: 64, opacity: 0.22, draw(c, w, h) { fill(c, w, h, '#a8cde0'); } },
  window_lit: { color: '#6f8aa8', rough: 0.2, tile: null, size: 64, em: '#7fa0c8', emI: 0.8, draw(c, w, h) { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9ab8da'); g.addColorStop(1, '#5a7494'); fill(c, w, h, '#000'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#1a1c20'; c.fillRect(w / 2 - 1, 0, 2, h); c.fillRect(0, h / 2 - 1, w, 2); c.lineWidth = 4; c.strokeStyle = '#2a2c30'; c.strokeRect(0, 0, w, h); } },
  window_dark: { color: '#0a0e14', rough: 0.1, metal: 0.4, tile: null, size: 64, draw(c, w, h) { fill(c, w, h, '#0b1018'); c.fillStyle = '#1a2230'; c.fillRect(w / 2 - 1, 0, 2, h); c.fillRect(0, h / 2 - 1, w, 2); c.lineWidth = 4; c.strokeStyle = '#2a2c30'; c.strokeRect(0, 0, w, h); } },
  lamp: { color: '#fff4d8', rough: 0.3, tile: [1, 1], size: 16, em: '#ffe9b8', emI: 2.2, draw(c, w, h) { fill(c, w, h, '#fff4d8'); } },
  rubber: { color: '#2a2a2c', rough: 0.9, tile: [1, 1], size: 128, bump: 0.5, draw(c, w, h, R) { fill(c, w, h, '#2b2b2e'); noise(c, w, h, 0.3, R, 2); } },
  mat_blue: { color: '#2f56a8', rough: 0.7, tile: [1, 1], size: 128, draw(c, w, h, R) { fill(c, w, h, '#2f56a8'); noise(c, w, h, 0.12, R, 2); c.strokeStyle = '#1b3570'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); } },
  mat_red: { color: '#a82f2f', rough: 0.7, tile: [1, 1], size: 128, draw(c, w, h, R) { fill(c, w, h, '#a02828'); noise(c, w, h, 0.12, R, 2); c.strokeStyle = '#601818'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); } },
  carpet: { color: '#4a2f3a', rough: 1, tile: [2, 2], size: 128, draw(c, w, h, R) { fill(c, w, h, '#4a2f3a'); noise(c, w, h, 0.35, R, 1); } },
  paint_red: { color: '#9b1c1c', rough: 0.3, metal: 0.6, tile: [4, 4], size: 16, draw(c, w, h) { fill(c, w, h, '#9b1c1c'); } },
  paint_blue: { color: '#1f3f8f', rough: 0.3, metal: 0.6, tile: [4, 4], size: 16, draw(c, w, h) { fill(c, w, h, '#1f3f8f'); } },
  paint_gray: { color: '#6c7076', rough: 0.3, metal: 0.6, tile: [4, 4], size: 16, draw(c, w, h) { fill(c, w, h, '#6c7076'); } },
  paint_white: { color: '#d6d8da', rough: 0.35, metal: 0.4, tile: [4, 4], size: 16, draw(c, w, h) { fill(c, w, h, '#d6d8da'); } },
  paint_black: { color: '#17181a', rough: 0.3, metal: 0.6, tile: [4, 4], size: 16, draw(c, w, h) { fill(c, w, h, '#17181a'); } },
  paint_yellow: { color: '#c9a21a', rough: 0.3, metal: 0.6, tile: [4, 4], size: 16, draw(c, w, h) { fill(c, w, h, '#c9a21a'); } },
  paint_green: { color: '#1f6a38', rough: 0.3, metal: 0.6, tile: [4, 4], size: 16, draw(c, w, h) { fill(c, w, h, '#1f6a38'); } },
  tire: { color: '#0d0d0e', rough: 0.95, tile: [1, 1], size: 16, draw(c, w, h) { fill(c, w, h, '#0e0e0f'); } },
  fence: { color: '#8a8f94', rough: 0.5, metal: 0.8, tile: [0.5, 0.5], size: 64, alpha: true, draw(c, w, h) { c.clearRect(0, 0, w, h); c.strokeStyle = '#a4a9ae'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke(); } },
  crate: { color: '#7a5a34', rough: 0.8, tile: [1, 1], size: 128, bump: 0.8, draw(c, w, h, R) { fill(c, w, h, '#7a5a34'); for (let i = 0; i < 4; i++) { c.fillStyle = `hsl(32,${40 + R() * 10}%,${30 + R() * 10}%)`; c.fillRect(4, 4 + i * 31, w - 8, 27); } c.strokeStyle = '#2b1c0e'; c.lineWidth = 6; c.strokeRect(2, 2, w - 4, h - 4); c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke(); } },
  cardboard: { color: '#a07a50', rough: 0.9, tile: [1, 1], size: 128, draw(c, w, h, R) { fill(c, w, h, '#a07a50'); noise(c, w, h, 0.2, R, 2); c.fillStyle = 'rgba(220,200,160,0.7)'; c.fillRect(0, h / 2 - 8, w, 16); } },
  lab_floor: { color: '#2b3a44', rough: 0.25, metal: 0.25, tile: [2, 2], size: 256, bump: 0.2, draw(c, w, h, R) { fill(c, w, h, '#2a3842'); noise(c, w, h, 0.12, R, 2); c.strokeStyle = '#4fc3ff'; c.globalAlpha = 0.5; c.lineWidth = 2; c.strokeRect(2, 2, w - 4, h - 4); c.globalAlpha = 1; c.strokeStyle = '#0d1418'; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke(); } },
  lab_wall: { color: '#b4bcc0', rough: 0.55, tile: [2, 2], size: 256, bump: 0.3, draw(c, w, h, R) { fill(c, w, h, '#aeb7bb'); noise(c, w, h, 0.1, R, 2); c.strokeStyle = '#6f787c'; c.lineWidth = 3; c.strokeRect(1, 1, w - 2, h - 2); c.beginPath(); c.moveTo(0, h * 0.7); c.lineTo(w, h * 0.7); c.stroke(); c.fillStyle = '#3fbf7a'; c.fillRect(0, h * 0.7 + 4, w, 4); } },
  lab_panel: { color: '#1e2c36', rough: 0.4, metal: 0.4, tile: [2, 2], size: 256, em: '#1a6a8a', emI: 0.25, draw(c, w, h, R) { fill(c, w, h, '#1b2832'); noise(c, w, h, 0.12, R, 2); c.strokeStyle = '#3a8ab0'; c.lineWidth = 2; c.strokeRect(10, 10, w - 20, h - 20); for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(120,230,255,${0.2 + R() * 0.5})`; c.fillRect(24, 28 + i * 30, 30 + R() * 120, 6); } } },
  screen: { color: '#0a1a22', rough: 0.2, tile: null, size: 64, em: '#0c3a4a', emI: 0.7, draw(c, w, h) { fill(c, w, h, '#0a2230'); } },
  hazard: { color: '#c9a600', rough: 0.6, tile: [1, 1], size: 128, draw(c, w, h) { fill(c, w, h, '#d0a800'); c.fillStyle = '#111'; for (let i = -4; i < 8; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + 16, 0); c.lineTo(i * 32 + 16 + 128, 128); c.lineTo(i * 32 + 128, 128); c.fill(); } } },
  bleacher: { color: '#3a5a90', rough: 0.6, tile: [1, 1], size: 128, bump: 0.4, draw(c, w, h, R) { fill(c, w, h, '#2e4c80'); for (let i = 0; i < 4; i++) { c.fillStyle = `hsl(218,${40 + R() * 8}%,${34 + R() * 6}%)`; c.fillRect(2, 2 + i * 31, w - 4, 27); } } },
  ceiling: { color: '#2a2d31', rough: 0.9, tile: [2, 2], size: 128, draw(c, w, h, R) { fill(c, w, h, '#2b2e33'); c.strokeStyle = '#17191c'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); noise(c, w, h, 0.15, R, 2); } },
  roof: { color: '#1c1d20', rough: 0.95, tile: [3, 3], size: 128, draw(c, w, h, R) { fill(c, w, h, '#1d1e21'); noise(c, w, h, 0.3, R, 2); } },
  foliage: { color: '#1f3d1d', rough: 1, tile: [2, 2], size: 128, draw(c, w, h, R) { fill(c, w, h, '#1d3a1b'); for (let i = 0; i < 400; i++) { c.fillStyle = `hsl(${95 + R() * 40},${40 + R() * 25}%,${10 + R() * 18}%)`; c.beginPath(); c.arc(R() * w, R() * h, 2 + R() * 5, 0, 7); c.fill(); } } },
  bark: { color: '#3a2c20', rough: 1, tile: [1, 2], size: 128, bump: 1, draw(c, w, h, R) { fill(c, w, h, '#3a2d21'); for (let i = 0; i < 40; i++) { c.strokeStyle = `rgba(0,0,0,${0.2 + R() * 0.3})`; c.lineWidth = 1 + R() * 3; c.beginPath(); const x = R() * w; c.moveTo(x, 0); c.lineTo(x + R() * 10 - 5, h); c.stroke(); } } },
  shelf_goods: { color: '#6a4a30', rough: 0.7, tile: [1.2, 2.2], size: 256, bump: 0.6, draw(c, w, h, R) { fill(c, w, h, '#3a2c20'); for (let row = 0; row < 5; row++) { const y = row * (h / 5); c.fillStyle = '#5a4630'; c.fillRect(0, y + h / 5 - 8, w, 8); for (let x = 4; x < w - 20; ) { const bw = 14 + R() * 24, bh = 18 + R() * 20; c.fillStyle = `hsl(${R() * 360},${30 + R() * 40}%,${25 + R() * 30}%)`; c.fillRect(x, y + h / 5 - 8 - bh, bw, bh); x += bw + 3; } } } },
  neon_red: { color: '#ff2a2a', rough: 0.3, tile: [1, 1], size: 16, em: '#ff2020', emI: 2.5, draw(c, w, h) { fill(c, w, h, '#ff3030'); } },
  neon_blue: { color: '#2ab8ff', rough: 0.3, tile: [1, 1], size: 16, em: '#20a8ff', emI: 2.2, draw(c, w, h) { fill(c, w, h, '#40c8ff'); } },
  liquid: { color: '#39ff8a', rough: 0.1, tile: [1, 1], size: 16, em: '#20e070', emI: 1.1, opacity: 0.55, draw(c, w, h) { fill(c, w, h, '#40ff90'); } },
  road_mark: { color: '#d8d8c8', rough: 0.8, tile: [1, 1], size: 16, draw(c, w, h) { fill(c, w, h, '#d8d8c8'); } },
  rope: { color: '#b89868', rough: 1, tile: [1, 1], size: 16, draw(c, w, h) { fill(c, w, h, '#b89868'); } },
  dumpster: { color: '#1f4a2c', rough: 0.6, metal: 0.4, tile: [1.5, 1.5], size: 128, bump: 0.6, draw(c, w, h, R) { fill(c, w, h, '#1e4a2b'); c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 4; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(i * w / 4, 0); c.lineTo(i * w / 4, h); c.stroke(); } noise(c, w, h, 0.3, R, 2); for (let i = 0; i < 10; i++) { c.fillStyle = `rgba(110,60,20,${0.1 + R() * 0.2})`; c.fillRect(R() * w, R() * h, 10 + R() * 20, 4 + R() * 12); } } },
  platform: { color: '#2d3640', rough: 0.4, metal: 0.5, tile: [3.4, 3.4], size: 128, draw(c, w, h, R) { fill(c, w, h, '#2b343e'); noise(c, w, h, 0.15, R, 2); c.strokeStyle = '#d0a800'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); } },
};

export function matSpec(key) { return S[key]; }

export function getMaterial(key) {
  if (cache.has(key)) return cache.get(key);
  const s = S[key] || { color: '#777', rough: 0.8, tile: [1, 1], size: 16, draw(c, w, h) { fill(c, w, h, '#777'); } };
  const w = s.size || 128;
  const h = s.aspect ? Math.round(w * s.aspect) : w;
  const [canvas, ctx] = cv(w, h);
  const R = rng(key.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7));
  s.draw(ctx, w, h, R);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = s.tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = aniso;
  const opts = {
    map: tex, roughness: s.rough ?? 0.8, metalness: s.metal ?? 0,
  };
  if (s.bump) { opts.bumpMap = tex; opts.bumpScale = s.bump * 1.5; }
  if (s.em) { opts.emissive = new THREE.Color(s.em); opts.emissiveMap = tex; opts.emissiveIntensity = s.emI ?? 1; }
  if (s.opacity !== undefined) { opts.transparent = true; opts.opacity = s.opacity; opts.depthWrite = false; }
  if (s.alpha) { opts.transparent = true; opts.alphaTest = 0.4; opts.side = THREE.DoubleSide; }
  const m = new THREE.MeshStandardMaterial(opts);
  cache.set(key, m);
  return m;
}

export function disposeMaterials() {
  for (const m of cache.values()) {
    for (const k of ['map', 'bumpMap', 'emissiveMap']) if (m[k]) m[k].dispose();
    m.dispose();
  }
  cache.clear();
}

// Табличка с текстом (вывески, ярлыки платформ, имена)
export function textTexture(text, { w = 512, h = 128, bg = '#111', fg = '#fff', font = 'bold 56px Arial, sans-serif', alpha = false } = {}) {
  const [c, ctx] = cv(w, h);
  if (!alpha) { fill(ctx, w, h, bg); ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4); }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = parseInt(font.match(/(\d+)px/)[1], 10);
  const fam = font.replace(/\d+px/, '%px');
  do { ctx.font = fam.replace('%', size); size -= 2; } while (ctx.measureText(text).width > w - 24 && size > 12);
  ctx.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
