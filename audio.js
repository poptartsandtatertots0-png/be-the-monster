// Звук целиком синтезируется WebAudio (внешних файлов нет): кряканье, рык монстра, шаги, ambient, сердцебиение.
let ctx = null, master = null, ambGain = null, ambNodes = [], volume = 0.8, heart = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = volume;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp); comp.connect(ctx.destination);
  ambGain = ctx.createGain(); ambGain.gain.value = 0.0; ambGain.connect(master);
}
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }
export function resumeAudio() { if (ctx && ctx.state === 'suspended') ctx.resume(); }

// буферы шума кэшируются: раньше каждый шаг создавал новый буфер и нагружал сборщик мусора
const noiseCache = new Map();
function noiseBuf(sec = 1) {
  const key = Math.round(sec * 100);
  if (noiseCache.has(key)) return noiseCache.get(key);
  const b = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * sec)), ctx.sampleRate);
  noiseCache.set(key, b);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function env(g, t, a, peak, d, end = 0.0001) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(end, t + a + d);
}
function pan(vol, p) {
  const g = ctx.createGain(); g.gain.value = vol;
  if (ctx.createStereoPanner) { const s = ctx.createStereoPanner(); s.pan.value = Math.max(-1, Math.min(1, p || 0)); g.connect(s); s.connect(master); }
  else g.connect(master);
  return g;
}

// Смешная резиновая утка: «кря-кря».
export function quack(vol = 0.7, p = 0) {
  if (!ctx) return;
  const out = pan(vol, p);
  const t0 = ctx.currentTime;
  for (let n = 0; n < 2; n++) {
    const t = t0 + n * 0.19;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(330, t + 0.15);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 38;
    const lg = ctx.createGain(); lg.gain.value = 28; lfo.connect(lg); lg.connect(o.frequency);
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 1100; f1.Q.value = 4;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 2300; f2.Q.value = 6;
    const g = ctx.createGain(); env(g, t, 0.012, 0.8, 0.16);
    const mix = ctx.createGain();
    o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g); g.connect(mix); mix.connect(out);
    o.start(t); lfo.start(t); o.stop(t + 0.22); lfo.stop(t + 0.22);
  }
}

export function growl(vol = 0.8, p = 0, dur = 1.1, pitch = 1) {
  if (!ctx) return;
  const out = pan(vol, p), t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(70 * pitch, t); o.frequency.linearRampToValueAtTime(48 * pitch, t + dur);
  const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.setValueAtTime(35 * pitch, t); o2.frequency.linearRampToValueAtTime(26 * pitch, t + dur);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 26;
  const lg = ctx.createGain(); lg.gain.value = 0.5; const am = ctx.createGain(); am.gain.value = 0.6; lfo.connect(lg); lg.connect(am.gain);
  const nz = ctx.createBufferSource(); nz.buffer = noiseBuf(dur + 0.2);
  const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 600; nf.Q.value = 1.2;
  const ng = ctx.createGain(); ng.gain.value = 0.35;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(350, t + dur);
  const g = ctx.createGain(); env(g, t, 0.08, 0.9, dur);
  o.connect(am); o2.connect(am); am.connect(lp); nz.connect(nf); nf.connect(ng); ng.connect(lp); lp.connect(g); g.connect(out);
  o.start(t); o2.start(t); lfo.start(t); nz.start(t);
  [o, o2, lfo, nz].forEach((n) => n.stop(t + dur + 0.2));
}
export function roar(vol = 1, p = 0) { growl(vol, p, 1.7, 1.25); setTimeout(() => growl(vol * 0.7, p, 1.0, 0.9), 250); }

export function slash(vol = 0.8, p = 0) {
  if (!ctx) return;
  const out = pan(vol, p), t = ctx.currentTime;
  const n = ctx.createBufferSource(); n.buffer = noiseBuf(0.5);
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
  f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(4200, t + 0.22);
  const g = ctx.createGain(); env(g, t, 0.05, 0.9, 0.28);
  n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 0.5);
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.3);
  const g2 = ctx.createGain(); env(g2, t, 0.02, 0.5, 0.3); o.connect(g2); g2.connect(out); o.start(t); o.stop(t + 0.35);
}

export function step(vol = 0.25, p = 0, heavy = false) {
  if (!ctx) return;
  const out = pan(vol, p), t = ctx.currentTime;
  const n = ctx.createBufferSource(); n.buffer = noiseBuf(0.2);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = heavy ? 260 : 700;
  const g = ctx.createGain(); env(g, t, 0.005, heavy ? 1.2 : 0.7, heavy ? 0.22 : 0.09);
  n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 0.2);
  if (heavy) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.2);
    const g2 = ctx.createGain(); env(g2, t, 0.005, 0.9, 0.22); o.connect(g2); g2.connect(out); o.start(t); o.stop(t + 0.25);
  }
}
// Рывок при нажатии БЕГ: свист воздуха, тем выше, чем больше разгон (k = 0..1)
export function whoosh(vol = 0.3, k = 0) {
  if (!ctx) return;
  const out = pan(vol, 0), t = ctx.currentTime;
  const n = ctx.createBufferSource(); n.buffer = noiseBuf(0.4);
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
  const f0 = 500 + k * 900;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f0 * 3.2, t + 0.18);
  const g = ctx.createGain(); env(g, t, 0.02, 0.8, 0.22);
  n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 0.4);
}
// «Пуф» перьев при выбывании
export function poof(vol = 0.4, p = 0) {
  if (!ctx) return;
  const out = pan(vol, p), t = ctx.currentTime;
  const n = ctx.createBufferSource(); n.buffer = noiseBuf(0.5);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.35);
  const g = ctx.createGain(); env(g, t, 0.01, 0.9, 0.4);
  n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 0.5);
}
export function thud(vol = 0.6) { step(vol, 0, true); }
export function jump(vol = 0.2) { step(vol * 0.6, 0, false); }
export function click(vol = 0.25) {
  if (!ctx) return;
  const out = pan(vol, 0), t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(440, t + 0.05);
  const g = ctx.createGain(); env(g, t, 0.003, 0.5, 0.07); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.1);
}
export function vote(vol = 0.3) {
  if (!ctx) return;
  const out = pan(vol, 0), t = ctx.currentTime;
  [660, 990].forEach((fr, i) => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fr;
    const g = ctx.createGain(); env(g, t + i * 0.07, 0.005, 0.6, 0.15); o.connect(g); g.connect(out); o.start(t + i * 0.07); o.stop(t + 0.4);
  });
}
export function beep(freq = 440, vol = 0.2, dur = 0.12) {
  if (!ctx) return;
  const out = pan(vol, 0), t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
  const g = ctx.createGain(); env(g, t, 0.005, 0.7, dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
}
export function stinger(vol = 0.6) {
  if (!ctx) return;
  const out = pan(vol, 0), t = ctx.currentTime;
  [55, 58.3, 82.4].forEach((fr, i) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(fr, t); o.frequency.linearRampToValueAtTime(fr * 0.9, t + 2.2);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const g = ctx.createGain(); env(g, t + i * 0.04, 0.3, 0.45, 1.9); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 2.6);
  });
}
export function win(vol = 0.5) { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, vol * 0.5, 0.25), i * 120)); }
export function lose(vol = 0.5) { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, vol * 0.5, 0.3), i * 160)); }

export function heartbeat(rate) {
  // rate 0 — выключить; иначе ударов в секунду
  if (!ctx) return;
  if (!rate) { if (heart) { clearInterval(heart.id); heart = null; } return; }
  if (heart && Math.abs(heart.rate - rate) < 0.05) return;
  if (heart) clearInterval(heart.id);
  const beat = () => { thud(0.5); setTimeout(() => thud(0.35), 160); };
  heart = { rate, id: setInterval(beat, 1000 / rate) };
  beat();
}

export function setAmbient(kind) {
  if (!ctx) return;
  ambNodes.forEach((n) => { try { n.stop(); } catch { /* ignore */ } try { n.disconnect(); } catch { /* ignore */ } });
  ambNodes = [];
  if (!kind) { ambGain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5); return; }
  ambGain.gain.cancelScheduledValues(ctx.currentTime);
  ambGain.gain.linearRampToValueAtTime(kind === 'lab' ? 0.18 : 0.28, ctx.currentTime + 2);
  const add = (n) => ambNodes.push(n);
  const drone = (fr, type, v) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = fr; const g = ctx.createGain(); g.gain.value = v; o.connect(g); g.connect(ambGain); o.start(); add(o); const l = ctx.createOscillator(); l.frequency.value = 0.07 + Math.random() * 0.1; const lg = ctx.createGain(); lg.gain.value = v * 0.6; l.connect(lg); lg.connect(g.gain); l.start(); add(l); };
  const wind = (fr, v) => { const n = ctx.createBufferSource(); n.buffer = noiseBuf(4); n.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fr; f.Q.value = 0.7; const g = ctx.createGain(); g.gain.value = v; n.connect(f); f.connect(g); g.connect(ambGain); n.start(); add(n); const l = ctx.createOscillator(); l.frequency.value = 0.12; const lg = ctx.createGain(); lg.gain.value = v * 0.7; l.connect(lg); lg.connect(g.gain); l.start(); add(l); };
  if (kind === 'lab') { drone(55, 'sine', 0.25); drone(110.4, 'triangle', 0.05); wind(3200, 0.012); }
  else if (kind === 'school') { drone(41, 'sine', 0.35); drone(43.3, 'sine', 0.3); wind(400, 0.1); }
  else if (kind === 'street') { drone(48, 'sine', 0.25); wind(900, 0.22); wind(5000, 0.05); }
  else if (kind === 'gym') { drone(38, 'sine', 0.35); drone(76.5, 'triangle', 0.04); wind(250, 0.1); }
}
