'use strict';
/* Âm thanh nền tạo ngay trong trình duyệt, không cần file hay mạng.
   Mỗi loại là một đoạn âm được tính sẵn, hai đầu hòa vào nhau nên lặp không nghe vấp. */
const TAU = Math.PI * 2;
const AMBIENT = {
  rain: ['Mưa', 12, (n, sr) => {
    const a = pink(n); let low = 0;
    for (let i = 0; i < n; i++) { low += (a[i] - low) * .12; a[i] = (a[i] - low) * 1.6; }
    for (let k = n / sr * 55; k > 0; k--) { // giọt rơi gần
      const at = Math.random() * n | 0, f = 1500 + Math.random() * 4500, len = sr * (.004 + Math.random() * .012), amp = Math.random() ** 4 * 1.3;
      for (let i = 0; i < len * 5 && at + i < n; i++) a[at + i] += Math.sin(TAU * f * i / sr) * Math.exp(-i / len) * amp;
    }
    return a;
  }],
  sea: ['Sóng biển', 20, (n, sr) => {
    const b = brown(n), w = pink(n);
    for (let i = 0; i < n; i++) {
      const p = i / sr / 10 % 1, swell = Math.sin(Math.PI * p) ** 3, wash = Math.sin(Math.PI * Math.min(1, p * 1.25)) ** 6;
      b[i] = b[i] * (.25 + .75 * swell) + w[i] * (.04 + .55 * wash);
    }
    return b;
  }],
  wind: ['Gió', 20, (n, sr) => {
    const a = pink(n); let lo = 0, band = 0;
    for (let i = 0; i < n; i++) {
      const s = i / sr / 20 * TAU, f = 2 * Math.sin(Math.PI * (420 + 210 * Math.sin(s * 2) + 110 * Math.sin(s * 5 + 1)) / sr);
      lo += f * band; band += f * (a[i] - lo - .35 * band);
      a[i] = band * (.55 + .3 * Math.sin(s * 2) + .15 * Math.sin(s * 3 + 2));
    }
    return a;
  }],
  fire: ['Lửa trại', 14, (n, sr) => {
    const a = brown(n); for (let i = 0; i < n; i++) a[i] *= .5;
    for (let k = n / sr * 11; k > 0; k--) { // tiếng củi nổ lách tách
      const at = Math.random() * n | 0, len = sr * (.0006 + Math.random() * .004), amp = .25 + Math.random() ** 5 * 3;
      for (let i = 0; i < len * 6 && at + i < n; i++) a[at + i] += (Math.random() * 2 - 1) * Math.exp(-i / len) * amp;
    }
    return a;
  }],
  white: ['Ồn trắng', 8, n => Float32Array.from({ length: n }, () => Math.random() * 2 - 1)],
  brown: ['Ồn nâu', 12, n => brown(n)],
};
function brown(n) {
  const a = new Float32Array(n); let x = 0;
  for (let i = 0; i < n; i++) { x = (x + .02 * (Math.random() * 2 - 1)) / 1.02; a[i] = x * 3.5; }
  return a;
}
function pink(n) {
  const a = new Float32Array(n); let p = 0, q = 0, r = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    p = .99765 * p + w * .099046; q = .963 * q + w * .2965164; r = .57 * r + w * 1.0526913;
    a[i] = (p + q + r + w * .1848) * .2;
  }
  return a;
}
function ambientBuffer(c, kind) {
  const [, sec, make] = AMBIENT[kind], sr = c.sampleRate, n = sec * sr, fade = sr / 2 | 0, buf = c.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const a = make(n + fade, sr), out = buf.getChannelData(ch); let sum = 0;
    for (let i = 0; i < n; i++) {
      out[i] = i < fade ? a[i] * Math.sqrt(i / fade) + a[n + i] * Math.sqrt(1 - i / fade) : a[i];
      sum += out[i] * out[i];
    }
    const k = .11 / Math.sqrt(sum / n); // cân cho các loại to ngang nhau
    for (let i = 0; i < n; i++) out[i] = Math.max(-.95, Math.min(.95, out[i] * k));
  }
  return buf;
}

let ambOn = false, ambOut = null, ambDucked = false;
const ambNodes = {}, ambBuffers = {};
function ambientApply() {
  if (ambOn) {
    const c = audio();
    if (!ambOut) { ambOut = c.createGain(); ambOut.connect(c.destination); }
    ambOut.gain.setTargetAtTime(ambDucked ? .12 : 1, c.currentTime, .15);
  }
  for (const k in AMBIENT) {
    const v = ambOn ? S.amb[k] || 0 : 0;
    if (v && !ambNodes[k]) {
      const src = ac.createBufferSource(), gain = ac.createGain();
      src.buffer = ambBuffers[k] ||= ambientBuffer(ac, k); src.loop = true; gain.gain.value = 0;
      src.connect(gain).connect(ambOut); src.start(); ambNodes[k] = { src, gain };
    }
    const node = ambNodes[k]; if (!node) continue;
    node.gain.gain.setTargetAtTime((v / 100) ** 2 * 2, ac.currentTime, .12);
    if (!v) { node.src.stop(ac.currentTime + .8); delete ambNodes[k]; }
  }
  const b = $('#ambToggle');
  b.setAttribute('aria-label', t(ambOn ? 'Dừng âm thanh nền' : 'Phát âm thanh nền'));
  b.querySelector('use').setAttribute('href', ambOn ? '#i-pause' : '#i-play');
}
function ambientDuck(on) { ambDucked = on; if (ambOn) ambientApply(); } // nhường tiếng cho chuông
function drawAmbient() {
  $('#ambRows').replaceChildren(...Object.entries(AMBIENT).map(([k, [name]]) => {
    const i = el('input', { type: 'range', min: 0, max: 100, value: S.amb[k] || 0 });
    paintRange(i);
    i.oninput = () => { S.amb[k] = +i.value; save(); if (+i.value) ambOn = true; ambientApply(); };
    return el('label', {}, el('span', {}, t(name)), i);
  }));
  ambientApply();
}
function initAmbient() {
  $('#ambToggle').onclick = () => {
    ambOn = !ambOn;
    if (ambOn && !Object.keys(AMBIENT).some(k => S.amb[k])) { S.amb.rain = 50; save(); drawAmbient(); } else ambientApply();
  };
}
