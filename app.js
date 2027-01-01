'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const MIN = 60000, LATE = MIN; // trễ hơn LATE: trang đã đóng hoặc máy ngủ, chỉ báo chứ không reo

/* ---------- Trạng thái ---------- */
const KEY = 'studyclock';
const defaults = {
  mode: 'clock', theme: matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark',
  panels: { music: false, todo: false },
  opt: { h24: true, seconds: true, auto: false, volume: 70, lang: 'vi', font: 'thick', height: 100, music: 100, mouse: true, breath: true, face: 'auto', video: false, queue: true, shuffle: false, repeat: 'all' },
  presets: [15, 25, 45, 60].map(m => m * MIN),
  pomoPresets: [[25, 5, 15, 4], [50, 10, 30, 2], [90, 20, 30, 2]],
  tones: { alarm: 'bell', timer: 'marimba', pomodoro: 'bowl' },
  sw: { acc: 0, start: null, laps: [] },
  timer: { dur: 25 * MIN, total: 25 * MIN, remain: null, end: null },
  pomoSet: { focus: 25, short: 5, long: 15, rounds: 4 },
  pomo: { phase: 'focus', round: 0, remain: null, end: null, day: '', count: 0 },
  log: {}, goal: 120, task: null, amb: {},
  alarms: [], events: [], eventId: null, todos: [], tracks: [],
};
const S = structuredClone(defaults);
try {
  const saved = JSON.parse(localStorage.getItem(KEY)) || {};
  for (const k in S) if (k in saved) {
    const plain = S[k] && typeof S[k] === 'object' && !Array.isArray(S[k]);
    S[k] = plain ? { ...S[k], ...saved[k] } : saved[k];
  }
} catch { /* dữ liệu hỏng: dùng mặc định */ }
if (S.presets.join() === [5, 10, 15, 25, 30, 45, 60, 90].map(m => m * MIN).join()) S.presets = [...defaults.presets]; // danh sách mặc định cũ
if (S.pomo.count && !S.log[S.pomo.day]) S.log[S.pomo.day] = { ms: 0, n: S.pomo.count, t: [] };
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast(t('Trình duyệt không cho lưu dữ liệu')); }
}

/* ---------- Ngôn ngữ ----------
   Chuỗi tiếng Việt là khóa, bản tiếng Anh nằm trong i18n.js */
function t(vi, ...args) {
  const s = S.opt.lang === 'en' && Object.hasOwn(EN, vi) ? EN[vi] : vi;
  return s.replace(/\{(\d)\}/g, (_, i) => args[i]);
}
const locale = () => S.opt.lang === 'en' ? 'en-US' : 'vi-VN';
const statics = [];
function collectStatics() {
  const known = v => v && Object.hasOwn(EN, v.trim());
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode, v = n.data; if (known(v)) statics.push(() => n.data = v.replace(v.trim(), t(v.trim()))); }
  for (const n of $$('[aria-label],[data-tip],[placeholder],[title]')) for (const a of ['aria-label', 'data-tip', 'placeholder', 'title']) {
    const v = n.getAttribute(a); if (known(v)) statics.push(() => n.setAttribute(a, t(v)));
  }
}

/* ---------- Tiện ích giao diện ---------- */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.includes('-') ? n.setAttribute(k, v) : n[k] = v;
  n.append(...kids);
  return n;
}
function iconBtn(id, label, onclick) {
  const b = el('button', { className: 'icon', type: 'button', 'aria-label': label, onclick });
  b.innerHTML = `<svg><use href="#i-${id}"/></svg>`;
  return b;
}
function placeBy(btn, pop) { // đặt dưới nút, thiếu chỗ thì đặt lên trên
  const b = btn.getBoundingClientRect(), h = pop.offsetHeight, w = pop.offsetWidth;
  const top = b.bottom + 6 + h <= innerHeight - 8 ? b.bottom + 6 : b.top - 6 - h;
  pop.style.top = Math.max(8, Math.min(top, innerHeight - h - 8)) + 'px';
  pop.style.left = Math.max(8, Math.min(b.left, document.documentElement.clientWidth - w - 8)) + 'px';
}
function invalid(input, msg) { // thay cho bong bóng báo lỗi của trình duyệt
  input.classList.add('bad'); input.focus(); toast(msg);
  input.addEventListener('input', () => input.classList.remove('bad'), { once: true });
}
$$('form').forEach(f => { f.noValidate = true; f.autocomplete = 'off'; });
function onWheelStep(n, step) { // mỗi nấc cuộn là một bước, chuột và touchpad đều vậy
  let acc = 0;
  n.addEventListener('wheel', e => {
    e.preventDefault(); acc += e.deltaY * (e.deltaMode ? 30 : 1);
    if (Math.abs(acc) >= 30) { step(acc < 0 ? 1 : -1); acc = 0; }
  }, { passive: false });
}
$$('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
$$('[data-open]').forEach(b => b.onclick = () => $('#' + b.dataset.open).showModal());
const paintRange = i => i.style.setProperty('--p', (i.value - i.min) / (i.max - i.min) * 100 + '%');
document.addEventListener('input', e => { if (e.target.type === 'range') paintRange(e.target); });
/* ---------- Giọt kính ----------
   Nằm sau mục đang chọn trong host và chạy sang mục mới. Mỗi mép là một lò xo: mép đi trước nhanh,
   mép đi sau chậm hơn, nên giọt bị kéo dài khi chạy rồi co lại khi tới nơi.
   goal() trả về mục cần nằm sau. hover: bộ chọn các mục mà giọt bám theo chuột.
   drag: nhấn giữ thì giọt phồng lên và đi theo tay, thả ra ở đâu thì chọn nút ở đó. */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function liquid(host, goal, { hover, drag } = {}) {
  const n = el('i', { className: 'lens', 'aria-hidden': 'true' });
  let e = null, v, raf = 0, t = 0, over = null, px = null, lift = 0; // e: [trái, phải, trên, dưới]
  const box = () => {
    const b = over?.isConnected ? over : goal(); if (!b?.offsetWidth) return null;
    let x = 0, y = 0;
    for (let p = b; p && p !== host; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; }
    if (px !== null) x = Math.max(5, Math.min(px - b.offsetWidth / 2, host.clientWidth - b.offsetWidth - 5)); // đang kéo: theo sát tay
    return [x, x + b.offsetWidth, y, y + b.offsetHeight];
  };
  const paint = (gx = 0, gy = 0) => {
    const w = Math.max(12, e[1] - e[0]), h = Math.max(12, e[3] - e[2]);
    n.style.width = w.toFixed(2) + 'px'; n.style.height = h.toFixed(2) + 'px';
    n.style.transform = `translate(${e[0].toFixed(2)}px,${e[2].toFixed(2)}px) scale(${(1 + gy * .03 + lift * .05).toFixed(3)},${(1 + Math.max(gx * .2, lift * .15)).toFixed(3)})`;
    n.style.setProperty('--go', Math.max(gx, gy, lift * .7).toFixed(3));
  };
  const held = () => !!drag && !!over;
  const attach = () => { if (n.parentNode !== host) host.prepend(n); };
  function snap() {
    cancelAnimationFrame(raf); raf = 0; attach();
    e = box(); n.style.opacity = e ? 1 : 0; v = [0, 0, 0, 0]; lift = held() ? 1 : 0; if (e) paint();
  }
  function slide() {
    attach();
    if (!e || calm.matches || !box()) return snap();
    if (!raf) { t = performance.now(); raf = requestAnimationFrame(move); }
  }
  function move(now) {
    const g = box(); if (!g) return snap();
    let dt = Math.min(.05, Math.max(0, now - t) / 1000); t = now;
    lift += ((held() ? 1 : 0) - lift) * (1 - Math.exp(-dt * 16));
    const fwd = [0, 2].map(a => g[a] + g[a + 1] > e[a] + e[a + 1]);
    for (; dt > 0; dt -= .004) for (let k = 0; k < 4; k++) {
      const h = Math.min(dt, .004), [stiff, damp] = fwd[k >> 1] === !!(k & 1) ? [430, 31] : [210, 24];
      v[k] += (stiff * (g[k] - e[k]) - damp * v[k]) * h; e[k] += v[k] * h;
    }
    const sx = Math.abs(v[0] + v[1]) / 2, sy = Math.abs(v[2] + v[3]) / 2;
    if (sx + sy < 4 && Math.abs(lift - (held() ? 1 : 0)) < .01 && g.every((x, k) => Math.abs(x - e[k]) < .4)) return snap();
    paint(Math.min(1, sx / 900), Math.min(1, sy / 900)); raf = requestAnimationFrame(move);
  }
  const aim = x => { if (over !== x) { over = x; slide(); } };
  if (hover) {
    host.addEventListener('pointerover', ev => { if (ev.pointerType === 'mouse') { const b = ev.target.closest(hover); if (b) aim(b); } });
    host.addEventListener('pointerleave', () => aim(null));
    host.addEventListener('focusin', () => { over = null; slide(); });
  }
  if (drag) {
    let id = null, x0 = 0, moved = false, skip = false;
    const mark = b => { over?.classList.remove('under'); over = b; b?.classList.add('under'); slide(); };
    const nearest = x => [...host.querySelectorAll(drag)].filter(b => b.offsetWidth).reduce((a, b) => {
      const far = n => { const r = n.getBoundingClientRect(); return Math.max(r.left - x, x - r.right); };
      return far(b) < far(a) ? b : a;
    });
    const end = pick => {
      const b = over; id = null; px = null; mark(null);
      if (!moved) return; // bấm thường: để sự kiện click của nút tự lo
      moved = false; skip = true; setTimeout(() => skip = false, 60);
      if (pick) b?.click();
    };
    host.addEventListener('pointerdown', ev => {
      const b = ev.target.closest(drag); if (!b || ev.button || id !== null) return;
      id = ev.pointerId; x0 = ev.clientX; moved = skip = false; mark(b);
    });
    addEventListener('pointermove', ev => {
      if (ev.pointerId !== id) return;
      if (!moved) { if (Math.abs(ev.clientX - x0) < 6) return; moved = true; host.setPointerCapture(id); }
      px = ev.clientX - host.getBoundingClientRect().left - host.clientLeft; mark(nearest(ev.clientX));
    });
    addEventListener('pointerup', ev => {
      if (ev.pointerId !== id) return;
      const r = host.getBoundingClientRect(); end(ev.clientY > r.top - 60 && ev.clientY < r.bottom + 60); // kéo ra xa rồi thả là hủy
    });
    addEventListener('pointercancel', ev => { if (ev.pointerId === id) end(false); });
    host.addEventListener('click', ev => { if (skip && ev.isTrusted) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  }
  new ResizeObserver(() => { if (!raf) snap(); }).observe(host);
  return { slide, snap, get busy() { return !!raf; }, reset() { over = null; e = null; } };
}
/* Menu thả xuống. o: {label, value(), text?, items(): [{v, name, del?}], pick(v), foot?: {name, run}} */
function dropdown(host, o) {
  const pop = el('div', { className: 'menu glass', popover: 'auto', role: 'menu', 'aria-label': o.label });
  const cap = el('span'), btn = el('button', { type: 'button', className: 'dd', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, cap);
  btn.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>');
  btn.popoverTargetElement = pop;
  const caption = () => {
    cap.textContent = o.items().find(i => i.v === o.value())?.name ?? o.text?.() ?? '';
    btn.setAttribute('aria-label', `${o.label}: ${cap.textContent}`);
  };
  const fill = () => {
    pop.replaceChildren(...o.items().map(i => {
      const row = el('div', { role: 'none' }, el('button', { type: 'button', className: 'item', role: 'menuitemradio', 'aria-checked': i.v === o.value(),
        onclick: () => { pop.hidePopover(); o.pick(i.v); caption(); } }, i.name));
      if (i.del) row.append(iconBtn('x', t('Xóa {0}', i.name), () => { i.del(); fill(); caption(); place(); pop.querySelector('.item')?.focus({ focusVisible: false }); }));
      return row;
    }));
    if (o.foot) pop.append(el('div', { role: 'none', className: 'foot' }, el('button', { type: 'button', className: 'item', role: 'menuitem',
      onclick: () => { pop.hidePopover(); o.foot.run(); } }, o.foot.name)));
  };
  const drop = liquid(pop, () => pop.contains(document.activeElement) && document.activeElement.closest('.item') || pop.querySelector('[aria-checked=true]'), { hover: '.item' });
  const place = () => { pop.style.minWidth = btn.offsetWidth + 'px'; placeBy(btn, pop); };
  pop.addEventListener('beforetoggle', e => { if (e.newState === 'open') fill(); });
  pop.addEventListener('toggle', e => {
    const open = e.newState === 'open'; btn.setAttribute('aria-expanded', open);
    drop.reset(); if (!open) o.closed?.();
    if (open) { place(); (pop.querySelector('[aria-checked=true]') || pop.querySelector('.item'))?.focus({ focusVisible: false }); drop.snap(); }
  });
  pop.onkeydown = e => {
    // Mũi tên chỉ đi qua các mục, Tab mới tới nút xóa
    const all = [...pop.querySelectorAll('.item')], i = all.indexOf(document.activeElement.parentElement.querySelector('.item'));
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); all.at(to % all.length).focus(); }
  };
  host.replaceChildren(btn, pop); caption();
}
addEventListener('resize', () => $$('.menu:popover-open').reverse().forEach(p => p.hidePopover()));
let toastId;
// Đặt thông báo chính giữa khoảng trống từ nút dưới cùng đến thanh dưới, nhưng không cách thanh quá 24px
function placeToast(n) {
  const dock = $('.dock').getBoundingClientRect(); n.style.bottom = '';
  if (!dock.height) return;
  const ends = $$('.stage .tool:not([hidden]) *, .stage .sub').filter(x => x.offsetHeight && x.textContent && getComputedStyle(x).visibility === 'visible').map(x => x.getBoundingClientRect().bottom);
  const room = dock.top - Math.max(0, ...ends.filter(y => y <= dock.top)) - n.offsetHeight;
  n.style.bottom = innerHeight - dock.top + Math.min(24, Math.max(8, room / 2)) + 'px';
}
function toast(msg) {
  const n = $('#toast'); n.textContent = msg;
  if (n.matches(':popover-open')) n.hidePopover();
  n.showPopover(); // lớp trên cùng, thấy được cả khi đang mở Cài đặt
  placeToast(n);
  clearTimeout(toastId); toastId = setTimeout(() => n.hidePopover(), 4500);
}
const hm = t => new Date(t).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hour12: !S.opt.h24 });
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function until(ms) {
  const m = Math.max(1, Math.ceil(ms / MIN)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
  return [d && t('{0} ngày', d), h && t('{0} giờ', h), m % 60 && t('{0} phút', m % 60)].filter(Boolean).join(' ');
}

/* ---------- Mặt số ----------
   groups: [{t:'25', sep:':', unit, small, text}] */
let shape = '', cells = [], cw = .64, sw = .28, tw = .85;
const FONTS = { thin: ['Mỏng', 200], medium: ['Vừa', 500], thick: ['Dày', 800] };
if (S.opt.font === 'squat') S.opt.height = 75;
if (S.opt.font === 'tall') S.opt.height = 130;
if (!FONTS[S.opt.font]) S.opt.font = 'thick';
/* Chiều cao số: chữ to lên hoặc nhỏ đi, rồi chỉnh độ rộng và độ dày của font để bề ngang
   và độ dày nét giữ nguyên. Không kéo giãn hình nên nét không bị méo. */
function digitFont() {
  const base = FONTS[S.opt.font][1], h = S.opt.height / 100;
  const probe = el('span', { className: 'numface' }); probe.style.cssText = 'position:absolute;visibility:hidden;font-size:200px;line-height:1';
  document.body.append(probe);
  const measure = (list, weight, width) => {
    probe.style.fontWeight = weight; probe.style.fontStretch = width + '%';
    probe.replaceChildren(...list.map(c => { const n = el('span', {}, c); n.style.display = 'table'; return n; }));
    return probe.getBoundingClientRect().width / 200;
  };
  const digits = [...'0123456789'], goal = measure(digits, base, 100) / h, weight = Math.round(Math.min(1000, base / h));
  let width = 100;
  if (h !== 1) for (let lo = 25, hi = 151, i = 0; i < 10; i++) {
    width = (lo + hi) / 2;
    if (measure(digits, weight, width) > goal) hi = width; else lo = width;
  }
  cw = measure(digits, weight, width) + .012 / h; sw = measure([':'], weight, width) + .04 / h; tw = measure(['AM', 'PM'], weight, width) / 2;
  probe.remove();
  // Mỗi trình duyệt đặt chữ cao thấp khác nhau trong dòng: đo nét thật để căn giữa cho đúng
  const g = document.createElement('canvas').getContext('2d'); g.font = `${base} 200px "Study Digits"`;
  const k = g.measureText('0'), up = k.actualBoundingBoxAscent, down = k.actualBoundingBoxDescent;
  const ink = ((up - down) - (k.fontBoundingBoxAscent - k.fontBoundingBoxDescent)) / 400, cap = (up + down) / 200;
  for (const [k, v] of Object.entries({ '--digit-weight': weight, '--digit-width': width + '%', '--dh': h, '--cw': cw + 'em', '--sw': sw + 'em', '--ink': (ink || 0) + 'em', '--cap': cap || .72 }))
    document.body.style.setProperty(k, v);
  shape = ''; refresh();
}
document.fonts.load('800 100px "Study Digits"', '0123456789:').then(digitFont, () => {});
const phone = matchMedia('(max-width: 700px)');
function face() {
  document.body.classList.toggle('ringface', S.opt.face === 'ring' || (S.opt.face === 'auto' && (phone.matches || S.mode === 'pomodoro')));
}
phone.onchange = face;
function draw(groups) {
  const key = groups.map(g => [g.t.length, g.sep, g.unit, g.small, g.text, g.edit].join()).join('|');
  if (key !== shape) {
    shape = key; cells = [];
    const box = el('div', { className: 'digits' });
    let n = 0;
    for (const g of groups) {
      if (g.sep) { box.append(el('span', { className: 'sep' + (g.sep === ' ' ? ' gap' : '') }, g.sep)); n += g.sep === ' ' ? .04 : sw; }
      const chars = el('div', { className: 'chars' + (g.text ? ' text' : '') });
      for (const _ of g.t) { const c = el('span'); chars.append(c); cells.push(c); }
      const grp = el('div', { className: 'group' + (g.small ? ' small' : '') }, chars);
      if (g.edit) { grp.classList.add('edit'); grp.append(digitInput(g.edit)); }
      if (g.unit) grp.append(el('span', { className: 'unit' }, g.unit));
      box.append(grp);
      n += g.t.length * (g.text ? tw : cw) * (g.small ? .42 : 1);
    }
    $('#display').style.setProperty('--n', n.toFixed(3));
    $('#digits').replaceChildren(box);
  }
  [...groups.map(g => g.t).join('')].forEach((c, i) => { if (cells[i].textContent !== c) cells[i].textContent = c; });
}
function split(ms) {
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60];
}
function drawCountdown(ms) {
  const [h, m, s] = split(Math.ceil(ms / 1000) * 1000);
  draw([...(h ? [{ t: pad(h) }] : []), { t: pad(m), sep: h ? ':' : '' }, { t: pad(s), sep: ':' }]);
}
const text = (sel, v) => { const n = typeof sel === 'string' ? $(sel) : sel; if (n.textContent !== v) n.textContent = v; };
function orb(p, arc = 1 - p) { // arc: phần vòng tròn được tô, 0 đến 1
  p = Math.min(1, Math.max(0, p));
  $('#dial').style.setProperty('--arc', (Math.min(1, Math.max(0, arc)) * 100).toFixed(3));
  document.body.style.setProperty('--x', (8 + p * 84).toFixed(1));
  document.body.style.setProperty('--y', (88 - Math.sin(p * Math.PI) * 58).toFixed(1));
}

/* ---------- Các chế độ ---------- */
const left = o => o.end ? Math.max(0, o.end - Date.now()) : o.remain;
const swTime = () => S.sw.acc + (S.sw.start ? Date.now() - S.sw.start : 0);
const pomoLen = (p = S.pomo.phase) => S.pomoSet[p] * MIN;
const PHASE = { focus: 'Tập trung', short: 'Nghỉ ngắn', long: 'Nghỉ dài' };
const fmtSw = ms => { const [h, m, s] = split(ms); return `${h ? h + ':' : ''}${pad(m)}:${pad(s)}.${pad(Math.floor(ms / 10) % 100)}`; };
const currentEvent = () => S.events.find(e => e.id === S.eventId)
  || S.events.find(e => e.at > Date.now()) || S.events.at(-1);

function drawClock() {
  const d = new Date(), h = d.getHours();
  const g = [{ t: S.opt.h24 ? pad(h) : String(h % 12 || 12) }, { t: pad(d.getMinutes()), sep: ':' }];
  if (S.opt.seconds) g.push({ t: pad(d.getSeconds()), sep: ':' });
  if (!S.opt.h24) g.push({ t: h < 12 ? 'AM' : 'PM', sep: ' ', small: true, text: true });
  draw(g);
  orb((h * 60 + d.getMinutes()) / 1440, S.opt.seconds ? (d.getSeconds() + d.getMilliseconds() / 1000) / 60 : d.getMinutes() / 60);
  return d;
}
const render = {
  clock() {
    const s = drawClock().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    text('#sub', s[0].toUpperCase() + s.slice(1));
  },
  stopwatch() {
    const ms = swTime(), [h, m, s] = split(ms);
    draw([...(h ? [{ t: pad(h) }] : []), { t: pad(m), sep: h ? ':' : '' }, { t: pad(s), sep: ':' },
      { t: pad(Math.floor(ms / 10) % 100), sep: ' ', small: true }]);
    orb(ms % MIN / MIN, ms % MIN / MIN);
    text('#sub', S.sw.laps.length ? t('Vòng {0}: {1}', S.sw.laps.length + 1, fmtSw(ms - S.sw.laps.at(-1))) : '');
    text('#swToggle', t(S.sw.start ? 'Tạm dừng' : ms ? 'Tiếp tục' : 'Bắt đầu'));
    $('#swLap').classList.toggle('ghost', !S.sw.start); $('#swReset').classList.toggle('ghost', !ms);
  },
  timer() {
    const T = S.timer, l = left(T) ?? T.dur, fresh = left(T) == null;
    if (fresh && !isZen()) {
      const [h, m, s] = split(l);
      draw([{ t: pad(h), edit: 'h' }, { t: pad(m), sep: ':', edit: 'm' }, { t: pad(s), sep: ':', edit: 's' }]);
    } else drawCountdown(l);
    orb(fresh ? 0 : 1 - l / T.total);
    text('#sub', T.end ? t('Kết thúc lúc {0}', hm(T.end)) : fresh ? editHint() : t('Đang tạm dừng'));
    text('#tmToggle', t(T.end ? 'Tạm dừng' : fresh ? 'Bắt đầu' : 'Tiếp tục'));
    $('#tmToggle').disabled = !l;
    for (const id of ['#tmReset', '#tmPlus']) $(id).classList.toggle('ghost', fresh);
    $('#presets').classList.toggle('ghost', !fresh);
  },
  alarm() {
    drawClock();
    const next = S.alarms.filter(a => a.on).sort((a, b) => a.at - b.at)[0];
    text('#sub', next ? t('{0} reo sau {1}', next.label || t('Báo thức'), until(next.at - Date.now())) : t('Chưa bật báo thức nào'));
  },
  pomodoro() {
    const P = S.pomo, l = left(P) ?? pomoLen(), fresh = left(P) == null, start = fresh && P.phase === 'focus';
    drawCountdown(l); orb(1 - l / Math.max(l, pomoLen()));
    const n = S.log[dayKey()]?.n || 0, rest = P.end && P.phase !== 'focus', done = pomoLen() - l;
    const breathe = !!rest && S.opt.breath && !calm.matches, inhale = done % 10000 < 4000;
    $('#dial').classList.toggle('breathing', breathe); $('#dial').classList.toggle('in', breathe && inhale);
    text('#breathWord', breathe ? t(inhale ? 'Hít vào' : 'Thở ra') : '');
    $('#pmTask').hidden = P.phase !== 'focus';
    text('#sub', rest && S.opt.breath ? t(TIPS[Math.floor(done / MIN) % TIPS.length]) : n ? t('Hôm nay đã xong {0} phiên', n) : '');
    text('#phase', t(PHASE[P.phase]));
    text('#pmToggle', t(P.end ? 'Tạm dừng' : fresh ? 'Bắt đầu' : 'Tiếp tục'));
    $('#pmSkip').classList.toggle('ghost', start); $('#pmReset').classList.toggle('ghost', start && !P.round);
    $('#pmPresets').classList.toggle('ghost', !start);
    const dots = $('#dots'), r = S.pomoSet.rounds;
    if (dots.children.length !== r) dots.replaceChildren(...Array.from({ length: r }, () => el('i')));
    [...dots.children].forEach((d, i) => d.className = i < P.round ? 'on' : '');
  },
  event() {
    const e = currentEvent(), ms = e ? Math.max(0, e.at - Date.now()) : 0;
    const [H, m, s] = split(Math.ceil(ms / 1000) * 1000), d = Math.floor(H / 24);
    draw([{ t: pad(d), unit: t('ngày') }, { t: pad(H % 24), sep: ':', unit: t('giờ') }, { t: pad(m), sep: ':', unit: t('phút') }, { t: pad(s), sep: ':', unit: t('giây') }]);
    orb(e ? (Date.now() - e.from) / (e.at - e.from) : 0);
    for (const [ev, n] of evLeft) text(n, eventLeft(ev));
    text('#sub', e ? t(ms ? 'Còn lại đến {0}' : '{0} đã diễn ra', e.name) : t('Thêm một sự kiện để bắt đầu đếm ngược'));
  },
};
const tabLens = liquid($('.tabs'), () => $('.tabs [aria-pressed=true]'), { drag: 'button' });
/* Đủ chỗ thì tab hiện cả icon lẫn tên, không thì chỉ icon */
function fitTabs() {
  const nav = $('.tabs'); if (!nav.offsetWidth) return;
  const css = getComputedStyle(document.body), side = innerWidth >= 960 ? parseFloat(css.getPropertyValue('--mr')) || 0 : 0;
  const room = innerWidth - side - 32, was = nav.classList.contains('slim');
  nav.classList.remove('slim');
  nav.classList.toggle('slim', phone.matches || nav.offsetWidth > room);
  if (was !== nav.classList.contains('slim') || !tabLens.busy) tabLens.snap();
}
function setMode(m) {
  S.mode = m; document.body.dataset.mode = m; face(); save();
  $$('.tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
  tabLens.slide();
  $$('[data-for]').forEach(n => n.hidden = n.dataset.for !== m);
  refresh();
}
function refresh() {
  if (S.mode !== 'pomodoro') $('#dial').classList.remove('breathing', 'in');
  $('#dial').classList.toggle('live', !!{ clock: 1, alarm: 1, event: 1, stopwatch: S.sw.start, timer: S.timer.end, pomodoro: S.pomo.end }[S.mode]);
  render[S.mode]();
  const run = { stopwatch: S.sw.start, timer: S.timer.end, pomodoro: S.pomo.end };
  $$('.tabs button').forEach(b => b.classList.toggle('running', !!run[b.dataset.mode]));
  const o = S.mode === 'timer' && run.timer ? S.timer : run.pomodoro ? S.pomo : run.timer ? S.timer : null;
  let title = 'Study Clock';
  if (o) {
    const [h, m, s] = split(Math.ceil(left(o) / 1000) * 1000);
    title = `${h ? h + ':' : ''}${pad(m)}:${pad(s)} · ${o === S.pomo ? t(PHASE[S.pomo.phase]) : t('Hẹn giờ')}`;
  }
  if (document.title !== title) document.title = title;
}

/* Bấm giờ */
function swToggle() {
  const w = S.sw;
  if (w.start) { w.acc = swTime(); w.start = null; } else { w.start = Date.now(); frame(); }
  save(); refresh();
}
function swReset() { S.sw = { acc: 0, start: null, laps: [] }; save(); drawLaps(); refresh(); }
function drawLaps() {
  $('#laps').replaceChildren(...S.sw.laps.map((at, i, a) =>
    el('li', {}, el('span', {}, t('Vòng {0}', i + 1)), el('span', {}, fmtSw(at - (a[i - 1] || 0))), el('span', {}, fmtSw(at)))).reverse());
}
$('#swToggle').onclick = swToggle; $('#swReset').onclick = swReset;
$('#swLap').onclick = () => { S.sw.laps.push(swTime()); save(); drawLaps(); refresh(); };
let framing = false;
function frame() { // hiển thị phần trăm giây mượt
  if (framing) return;
  framing = true;
  (function loop() {
    if (S.mode !== 'stopwatch' || !S.sw.start) { framing = false; return; }
    render.stopwatch(); requestAnimationFrame(loop);
  })();
}

/* Hẹn giờ */
function tmToggle() {
  const T = S.timer;
  if (T.end) { T.remain = left(T); T.end = null; }
  else {
    if (T.remain == null) { if (!T.dur) return; T.remain = T.total = T.dur; }
    T.end = Date.now() + T.remain;
  }
  save(); refresh();
}
function tmReset() { Object.assign(S.timer, { remain: null, end: null }); save(); refresh(); }
function tmSet(ms) { S.timer.dur = ms; tmReset(); drawPresets(); }
$('#tmToggle').onclick = tmToggle; $('#tmReset').onclick = tmReset;
$('#tmPlus').onclick = () => {
  const T = S.timer; if (left(T) == null) return;
  T.total += MIN; if (T.end) T.end += MIN; else T.remain += MIN;
  save(); refresh();
};
const editHint = () => t(matchMedia('(pointer: coarse)').matches ? 'Chạm vào số để nhập' : 'Bấm vào số để nhập, hoặc cuộn để chỉnh');
/* Ô nhập trong suốt nằm trên từng cặp số: gõ, cuộn hoặc dùng phím mũi tên */
const UNIT = { h: [3600, 99, 'Giờ'], m: [60, 59, 'Phút'], s: [1, 59, 'Giây'] };
const typedFull = (v, max) => v.length > 1 || +v * 10 > max;
function nextDigit(i) { const all = $$('#digits .dig'), n = all[all.indexOf(i) + 1]; if (n) n.focus(); }
function digitInput(k) {
  const [sec, max, label] = UNIT[k], i = el('input', { className: 'dig', inputMode: 'numeric', autocomplete: 'off', 'aria-label': t(label) });
  const change = d => { if (left(S.timer) == null) tmSet(Math.min(359999, Math.max(0, S.timer.dur / 1000 + d * sec)) * 1000); };
  i.onfocus = i.onblur = () => i.value = '';
  i.oninput = () => {
    i.value = i.value.replace(/\D/g, '').slice(-2);
    const old = split(S.timer.dur)['hms'.indexOf(k)]; change(Math.min(max, +i.value) - old);
    if (typedFull(i.value, max)) nextDigit(i); // gõ đủ thì nhảy sang cặp số kế tiếp
  };
  i.onkeydown = e => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); i.value = ''; change(e.key === 'ArrowUp' ? 1 : -1); }
    else if (e.key === 'Enter') { i.blur(); tmToggle(); }
    else if (e.key === 'Escape') { i.blur(); e.stopPropagation(); }
  };
  onWheelStep(i, change);
  return i;
}
function durName(ms) {
  const [h, m, s] = split(ms);
  return [h && (m || s || h > 1) && t('{0} giờ', h), (m || (h === 1 && !s)) && t('{0} phút', h === 1 && !m ? 60 : m), s && t('{0} giây', s)].filter(Boolean).join(' ');
}
/* Hàng mốc: bốn mốc đầu hiện sẵn, phần còn lại trong menu, nút bút chì mở hộp sửa */
const rowLens = new Map();
function presetRow(host, { items, on, pick, edit }) {
  const rest = items.slice(4);
  host.replaceChildren(...items.slice(0, 4).map(i =>
    el('button', { className: 'btn', type: 'button', 'aria-pressed': i.v === on, onclick: () => pick(i.v) }, i.name)));
  if (rest.length) {
    const more = el('div'); host.append(more);
    if (rest.some(i => i.v === on)) more.setAttribute('aria-current', 'true');
    dropdown(more, { label: t('Mốc khác'), value: () => on, text: () => `+${rest.length}`, items: () => rest, pick });
  }
  host.append(iconBtn('edit', t('Sửa các mốc'), edit));
  if (!rowLens.has(host)) rowLens.set(host, liquid(host, () => host.querySelector('[aria-pressed=true],[aria-current=true]')));
  rowLens.get(host).slide();
}
function drawPresets() {
  presetRow($('#presets'), { items: S.presets.map(ms => ({ v: ms, name: durName(ms) })), on: S.timer.dur, pick: tmSet, edit: () => openEditor({
    title: t('Mốc hẹn giờ'), cols: [['giờ', 0, 99], ['phút', 0, 59], ['giây', 0, 59]], rows: S.presets.map(split), blank: [0, 30, 0],
    done(rows) {
      S.presets = [...new Set(rows.map(r => (r.v[0] * 3600 + r.v[1] * 60 + r.v[2]) * 1000))].filter(Boolean);
      save(); drawPresets();
    },
  }) });
}

/* Hộp sửa mốc dùng chung cho Hẹn giờ và Pomodoro; chỉ ghi lại khi bấm Lưu */
let ed = null;
function openEditor(o) {
  ed = { ...o, rows: o.rows.map((v, was) => ({ v: [...v], was })) };
  $('#edTitle').textContent = o.title; drawEditor(); $('#editor').showModal();
}
function drawEditor() {
  const many = ed.rows.length > 4;
  $('#edHint').textContent = editHint() + (many ? '. ' + t('Bốn mốc đầu hiện sẵn bên ngoài') : '') + '.';
  $('#edRows').replaceChildren(...ed.rows.map((row, n) => {
    const li = el('li', {}, ...ed.cols.map(([label, min, max], c) => {
      const i = el('input', { className: 'field', inputMode: 'numeric', autocomplete: 'off', value: row.v[c] });
      const set = v => { row.v[c] = Math.min(max, Math.max(min, v)); };
      i.onfocus = () => i.select();
      i.oninput = () => set(parseInt(i.value.replace(/\D/g, ''), 10) || 0);
      i.onblur = () => i.value = row.v[c];
      const step = d => { set(row.v[c] + d); i.value = row.v[c]; };
      i.onkeydown = e => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); step(e.key === 'ArrowUp' ? 1 : -1); }
        else if (e.key === 'Enter') { e.preventDefault(); $('#edSave').click(); }
      };
      onWheelStep(i, step);
      return el('label', {}, t(label), i);
    }));
    if (many) {
      const up = iconBtn('up', t('Đưa lên trên'), () => { ed.rows.splice(n - 1, 0, ed.rows.splice(n, 1)[0]); drawEditor(); });
      up.classList.toggle('ghost', !n); li.append(up);
    }
    li.append(iconBtn('x', t('Xóa mốc này'), () => { ed.rows.splice(n, 1); drawEditor(); }));
    return li;
  }));
}
$('#edAdd').onclick = () => {
  ed.rows.push({ v: [...ed.blank], was: -1 }); drawEditor();
  const li = $('#edRows').lastElementChild; li.scrollIntoView({ block: 'nearest' }); li.querySelectorAll('input')[ed.blank.length > 3 ? 0 : 1].focus();
};
$('#edSave').onclick = () => {
  if (ed.need && !ed.rows.length) return toast(t('Cần giữ lại ít nhất một mốc'));
  ed.done(ed.rows); $('#editor').close();
};

const TIPS = ['Nhìn ra xa khoảng 6 mét cho mắt nghỉ', 'Đứng dậy vươn vai một chút', 'Uống một ngụm nước', 'Thả lỏng vai và cổ', 'Chớp mắt chậm vài lần'];

/* Pomodoro */
function pmToggle() {
  const P = S.pomo;
  if (P.end) { bankFocus(); P.remain = left(P); P.end = null; }
  else { P.since = Date.now(); P.end = P.since + (P.remain ?? pomoLen()); }
  save(); refresh();
}
function pmPhase(phase, run) {
  const P = S.pomo; bankFocus();
  if (P.phase === 'long' && phase === 'focus') P.round = 0;
  Object.assign(P, { phase, remain: null, since: Date.now(), end: run ? Date.now() + pomoLen(phase) : null });
  save(); if (!$('#todos').contains(document.activeElement)) drawTodos(); refresh();
}
const pmNext = () => S.pomo.phase !== 'focus' ? 'focus' : S.pomo.round >= S.pomoSet.rounds ? 'long' : 'short';
function pmFinish() {
  const P = S.pomo, was = P.phase, late = Date.now() - P.end > LATE, at = P.end;
  if (was === 'focus') {
    const day = dayKey(new Date(at));
    P.count = P.day === day ? P.count + 1 : 1; P.day = day; P.round++;
    logAdd(day, taskNow()?.text, 0, 1);
  }
  const next = pmNext(), auto = S.opt.auto && !late;
  pmPhase(next, auto);
  const kind = t(was === 'focus' ? 'Xong một phiên tập trung' : 'Hết giờ nghỉ'), name = t(PHASE[next]);
  if (late) return toast(t('{0} lúc {1}', kind, hm(at)));
  if (auto) { playTone(S.tones.pomodoro, 5); duckAll(true); setTimeout(() => { if (!ringing) duckAll(false); }, 5500); toast(t('{0}. {1} bắt đầu', kind, name)); notify(kind, name); }
  else ring({ kind, title: t('Tiếp theo: {0} {1} phút', name.toLowerCase(), S.pomoSet[next]), tone: S.tones.pomodoro,
    alt: t('Bắt đầu luôn'), onAlt: () => { if (!S.pomo.end) pmToggle(); } });
}
$('#pmToggle').onclick = pmToggle;
$('#pmReset').onclick = () => { S.pomo.round = 0; pmPhase('focus'); };
$('#pmSkip').onclick = () => { if (S.pomo.phase === 'focus') S.pomo.round++; pmPhase(pmNext(), !!S.pomo.end); };

/* Preset Pomodoro: [tập trung, nghỉ ngắn, nghỉ dài, số phiên] */
const PM = ['focus', 'short', 'long', 'rounds'];
const pmKey = () => PM.map(k => S.pomoSet[k]).join();
function pmUse(v) { v.split(',').forEach((n, i) => S.pomoSet[PM[i]] = +n); save(); drawPomoPresets(); refresh(); }
function drawPomoPresets() {
  const short = p => `${p[0]} / ${p[1]}`, all = S.pomoPresets.map(short);
  presetRow($('#pmPresets'), { on: pmKey(), pick: pmUse,
    items: S.pomoPresets.map(p => ({ v: p.join(), name: all.filter(x => x === short(p)).length > 1 ? `${short(p)} / ${p[2]} × ${p[3]}` : short(p) })),
    edit: () => openEditor({
      title: t('Mốc Pomodoro'), need: true, rows: S.pomoPresets, blank: [40, 8, 20, 3],
      cols: [['Tập trung', 1, 180], ['Nghỉ', 1, 60], ['Nghỉ dài', 1, 120], ['Số phiên', 1, 12]],
      done(rows) {
        const cur = S.pomoPresets.findIndex(p => p.join() === pmKey()), kept = rows.find(x => x.was >= 0 && x.was === cur);
        S.pomoPresets = [...new Map(rows.map(x => [x.v.join(), x.v])).values()];
        pmUse((kept?.v || S.pomoPresets[0]).join()); // mốc đang dùng bị sửa thì áp dụng luôn
      },
    }) });
}

/* Báo thức */
const DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
$('#alDays').append(...[1, 2, 3, 4, 5, 6, 0].map(d =>
  el('label', {}, el('input', { type: 'checkbox', value: d }), el('span', {}, DAYS[d]))));
const clockText = (h, m) => S.opt.h24 ? `${pad(h)}:${pad(m)}` : `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
/* Chọn giờ báo thức; giá trị nằm trong #alTime dạng HH:mm */
const alBtn = el('button', { type: 'button', className: 'dd', 'aria-haspopup': 'dialog' }, el('span'));
alBtn.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>');
const alPop = el('div', { className: 'menu clockpick glass', popover: 'auto', role: 'dialog' });
alBtn.popoverTargetElement = alPop; $('#alPick').append(alBtn, alPop);
const alValue = () => $('#alTime').value.split(':').map(Number);
function alSync() {
  const txt = clockText(...alValue());
  alBtn.firstChild.textContent = txt; alBtn.setAttribute('aria-label', `${t('Giờ báo thức')}: ${txt}`);
}
alPop.addEventListener('toggle', e => {
  const open = e.newState === 'open'; alBtn.setAttribute('aria-expanded', open); if (!open) return;
  alPop.setAttribute('aria-label', t('Giờ báo thức'));
  // Hai ô gõ thẳng giờ và phút, cho máy không có con lăn hoặc ai thích gõ
  const h12 = !S.opt.h24, typing = () => boxes.includes(document.activeElement);
  const shown = c => { const v = alValue()[c]; return c ? pad(v) : h12 ? String(v % 12 || 12) : pad(v); };
  const showTyped = () => { boxes.forEach((b, c) => { if (b !== document.activeElement) b.value = shown(c); }); half.textContent = alValue()[0] < 12 ? 'AM' : 'PM'; };
  const boxes = [['Giờ', 23], ['Phút', 59]].map(([label, max], c) => {
    const i = el('input', { className: 'field', inputMode: 'numeric', autocomplete: 'off', 'aria-label': t(label) });
    const set = v => cols[c][1](v, true);
    i.onfocus = () => i.select();
    i.onblur = () => i.value = shown(c);
    i.oninput = () => {
      i.value = i.value.replace(/\D/g, '').slice(0, 2); if (!i.value) return;
      let v = Math.min(max, +i.value);
      if (!c && h12 && v <= 12) v = v % 12 + (alValue()[0] < 12 ? 0 : 12); // giữ nguyên AM hoặc PM
      set(v); if (!c && typedFull(i.value, h12 ? 12 : 23)) boxes[1].focus();
    };
    i.onkeydown = ev => {
      const step = { ArrowDown: -1, ArrowUp: 1 }[ev.key];
      if (step) { ev.preventDefault(); set((alValue()[c] + step + max + 1) % (max + 1)); i.value = shown(c); i.select(); }
      else if (ev.key === 'Enter') { ev.preventDefault(); alPop.hidePopover(); }
    };
    return i;
  });
  const half = el('button', { type: 'button', className: 'btn', hidden: !h12, 'aria-label': 'AM / PM', onclick: () => cols[0][1]((alValue()[0] + 12) % 24, true) });
  alPop.classList.toggle('h12', h12);
  const cols = [['Giờ', 24], ['Phút', 60]].map(([label, n], c) => {
    const col = el('div', { className: 'col', role: 'listbox', 'aria-label': t(label) });
    const choose = (v, smooth) => {
      const val = alValue(); val[c] = v; $('#alTime').value = val.map(pad).join(':'); alSync(); showTyped();
      [...col.children].forEach((b, i) => { b.setAttribute('aria-selected', i === v); b.tabIndex = i === v ? 0 : -1; });
      const b = col.children[v]; col.scrollTo({ top: b.offsetTop - 84, behavior: smooth ? 'smooth' : 'instant' });
      if (smooth && !typing()) b.focus({ preventScroll: true, focusVisible: false });
    };
    for (let i = 0; i < n; i++) col.append(el('button', { type: 'button', role: 'option', onclick: () => choose(i, true) },
      c || S.opt.h24 ? pad(i) : `${i % 12 || 12} ${i < 12 ? 'AM' : 'PM'}`));
    col.onkeydown = ev => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
      if (step) { ev.preventDefault(); choose((alValue()[c] + step + n) % n, true); }
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); cols[1 - c][0].querySelector('[tabindex="0"]').focus({ preventScroll: true }); }
      else if (ev.key === 'Enter') { ev.preventDefault(); alPop.hidePopover(); }
    };
    return [col, choose];
  });
  alPop.replaceChildren(el('div', { className: 'typed' }, boxes[0], ':', boxes[1], half), el('div', { className: 'cols' }, ...cols.map(c => c[0])),
    el('button', { type: 'button', className: 'btn primary', onclick: () => alPop.hidePopover() }, t('Xong')));
  cols.forEach(([, choose], c) => choose(alValue()[c], false));
  placeBy(alBtn, alPop);
  // Màn hình cảm ứng: không tự bật bàn phím
  if (matchMedia('(pointer: coarse)').matches) cols[0][0].querySelector('[tabindex="0"]').focus({ preventScroll: true, focusVisible: false });
  else boxes[0].focus();
});
function nextAt(a) {
  const [h, m] = a.time.split(':').map(Number);
  for (let i = 0; i < 9; i++) {
    const d = new Date(); d.setDate(d.getDate() + i); d.setHours(h, m, 0, 0);
    if (d > Date.now() && (!a.days.length || a.days.includes(d.getDay()))) return +d;
  }
}
function drawAlarms() {
  const by = [...S.alarms].sort((a, b) => a.time.localeCompare(b.time));
  $('#alarms').replaceChildren(...by.map(a => {
    const rep = a.days.length === 7 ? t('Hằng ngày') : a.days.length ? [1, 2, 3, 4, 5, 6, 0].filter(d => a.days.includes(d)).map(d => t(DAYS[d])).join(', ') : t('Một lần');
    return el('li', { className: a.on ? '' : 'off' },
      el('span', { className: 'big' }, clockText(...a.time.split(':').map(Number))),
      el('span', { className: 'main' }, a.label || t('Báo thức'), el('small', {}, rep)),
      el('input', { type: 'checkbox', className: 'switch', checked: a.on, 'aria-label': t('Bật báo thức {0}', a.time),
        onchange: e => { a.on = e.target.checked; if (a.on) a.at = nextAt(a); save(); drawAlarms(); refresh(); } }),
      iconBtn('x', t('Xóa báo thức {0}', a.time), () => { S.alarms = S.alarms.filter(x => x !== a); save(); drawAlarms(); refresh(); }));
  }));
}
$('#alForm').onsubmit = e => {
  e.preventDefault();
  const a = { id: uid(), time: $('#alTime').value, label: $('#alLabel').value.trim(), on: true,
    days: $$('#alDays :checked').map(i => +i.value) };
  a.at = nextAt(a); S.alarms.push(a);
  $('#alLabel').value = ''; $$('#alDays :checked').forEach(i => i.checked = false); $('#alDlg').close();
  save(); drawAlarms(); refresh();
};
function fireAlarm(a) {
  const at = a.at;
  if (a.days.length) a.at = nextAt(a); else a.on = false;
  save(); drawAlarms();
  if (Date.now() - at > 5 * MIN) return toast(t('Đã lỡ báo thức {0} lúc {1}', a.label, hm(at)));
  ring({ kind: t('Báo thức {0}', hm(at)), title: a.label || t('Đến giờ rồi'), tone: S.tones.alarm, alt: t('Báo lại sau 5 phút'),
    onAlt: () => { if (!S.alarms.includes(a)) return; a.on = true; a.at = Date.now() + 5 * MIN; save(); drawAlarms(); refresh(); } });
}

/* Sự kiện */
const evLeft = new Map(); // sự kiện -> ô đếm ngược của nó
function eventLeft(e) {
  const ms = e.at - Date.now(); if (ms <= 0) return t('Đã diễn ra');
  const [H, m, s] = split(Math.ceil(ms / 1000) * 1000), d = Math.floor(H / 24);
  return `${d ? t('{0} ngày', d) + ' ' : ''}${pad(H % 24)}:${pad(m)}:${pad(s)}`;
}
function drawEvents() {
  const cur = currentEvent();
  evLeft.clear(); S.events.forEach(e => evLeft.set(e, el('span', { className: 'eta' }, eventLeft(e))));
  $('#events').replaceChildren(...S.events.map(ev => el('li', { className: 'glass' + (ev === cur ? ' now' : '') },
    el('button', { type: 'button', className: 'main', 'aria-pressed': ev === cur, onclick: () => { S.eventId = ev.id; save(); drawEvents(); refresh(); } },
      el('span', { className: 'name' }, ev.name), evLeft.get(ev),
      el('small', {}, new Date(ev.at).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short', hour12: !S.opt.h24 }))),
    iconBtn('x', t('Xóa {0}', ev.name), () => { S.events = S.events.filter(x => x !== ev); save(); drawEvents(); refresh(); }))));
}
/* Lịch chọn ngày giờ; giá trị nằm trong #evTime dạng YYYY-MM-DDTHH:mm */
const evBtn = el('button', { type: 'button', className: 'dd', 'aria-haspopup': 'dialog' }, el('span'));
evBtn.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>');
const cal = el('div', { className: 'menu cal glass', popover: 'auto', role: 'dialog' });
evBtn.popoverTargetElement = cal; $('#evPick').append(evBtn, cal);
const calLens = liquid(cal, () => cal.querySelector('.grid [aria-pressed=true]'));
let calMonth, calDay = null, calH = 8, calM = 0;
function calSync() {
  $('#evTime').value = calDay ? `${calDay}T${pad(calH)}:${pad(calM)}` : '';
  evBtn.firstChild.textContent = calDay
    ? new Date($('#evTime').value).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short', hour12: !S.opt.h24 }) : t('Chọn ngày giờ');
}
function drawCal(focusKey) {
  const y = calMonth.getFullYear(), m = calMonth.getMonth(), now = new Date(), today = dayKey(now);
  const first = +new Date(now.getFullYear(), now.getMonth(), 1);
  const go = n => { calMonth = new Date(y, m + n, 1); drawCal(); };
  const arrow = (cls, label, n) => { const b = iconBtn('x', t(label), () => go(n)); b.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>`; return b; };
  const prev = arrow('prev', 'Tháng trước', -1); prev.disabled = +calMonth <= first;
  const title = el('div'), cap = s => s[0].toUpperCase() + s.slice(1);
  const months = Array.from({ length: Math.max(36, (y - now.getFullYear()) * 12 + m - now.getMonth() + 1) }, (_, i) => new Date(now.getFullYear(), now.getMonth() + i, 1));
  dropdown(title, { label: t('Tháng'), value: () => +calMonth, pick: v => { calMonth = new Date(v); drawCal(); },
    items: () => months.map(d => ({ v: +d, name: cap(d.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })) })) });
  const grid = el('div', { className: 'grid' }, ...[1, 2, 3, 4, 5, 6, 0].map(d => el('span', {}, t(DAYS[d]))));
  for (let i = (calMonth.getDay() + 6) % 7; i; i--) grid.append(el('span'));
  for (let d = 1, n = new Date(y, m + 1, 0).getDate(); d <= n; d++) {
    const date = new Date(y, m, d), k = dayKey(date);
    const b = el('button', { type: 'button', className: k === today ? 'today' : '', disabled: k < today, 'aria-pressed': k === calDay,
      'aria-label': date.toLocaleDateString(locale(), { dateStyle: 'full' }), onclick: () => { calDay = k; calSync(); drawCal(k); } }, String(d));
    b.dataset.day = k; grid.append(b);
  }
  const num = (v, max, label, set) => {
    const i = el('input', { className: 'field', type: 'number', min: 0, max, value: pad(v), inputMode: 'numeric', 'aria-label': t(label) });
    i.oninput = () => { set(Math.min(max, Math.max(0, Math.floor(+i.value || 0)))); calSync(); };
    i.onfocus = () => i.select();
    i.onblur = () => { i.value = pad(label === 'Giờ' ? calH : calM); };
    i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); cal.hidePopover(); } };
    return i;
  };
  cal.replaceChildren(el('div', { className: 'top' }, prev, title, arrow('next', 'Tháng sau', 1)), grid,
    el('div', { className: 'time' }, el('span', {}, t('Giờ')), num(calH, 23, 'Giờ', v => calH = v), ':', num(calM, 59, 'Phút', v => calM = v),
      el('button', { type: 'button', className: 'btn primary', onclick: () => cal.hidePopover() }, t('Xong'))));
  calLens.slide();
  if (focusKey) cal.querySelector(`[data-day="${focusKey}"]`)?.focus({ focusVisible: false });
}
cal.addEventListener('beforetoggle', e => {
  if (e.target !== cal || e.newState !== 'open') return;
  const d = calDay ? new Date(calDay + 'T00:00') : new Date();
  calMonth = new Date(d.getFullYear(), d.getMonth(), 1); cal.setAttribute('aria-label', t('Chọn ngày giờ')); drawCal();
});
cal.addEventListener('toggle', e => {
  if (e.target !== cal) return;
  evBtn.setAttribute('aria-expanded', e.newState === 'open'); calLens.reset(); if (e.newState === 'open') { placeBy(evBtn, cal); calLens.snap(); }
});
cal.addEventListener('keydown', e => { // mũi tên di chuyển theo ngày
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], k = e.target.dataset?.day;
  if (!step || !k) return;
  e.preventDefault();
  const d = new Date(k + 'T00:00'); d.setDate(d.getDate() + step);
  if (dayKey(d) < dayKey()) return;
  calMonth = new Date(d.getFullYear(), d.getMonth(), 1); drawCal(dayKey(d));
});
$('#evForm').onsubmit = e => {
  e.preventDefault();
  if (!$('#evName').value.trim()) return invalid($('#evName'), t('Nhập tên sự kiện'));
  if (!$('#evTime').value) return cal.showPopover();
  const at = +new Date($('#evTime').value);
  if (!(at > Date.now())) return toast(t('Hãy chọn thời điểm trong tương lai'));
  const ev = { id: uid(), name: $('#evName').value.trim() || t('Sự kiện'), at, from: Date.now(), done: false };
  S.events.push(ev); S.events.sort((a, b) => a.at - b.at); S.eventId = ev.id;
  e.target.reset(); calDay = null; calSync(); $('#evDlg').close(); save(); drawEvents(); refresh();
};

/* ---------- Việc cần làm ---------- */
function editable(o, before) { // chữ bấm vào sửa được ngay
  const txt = el('span', { className: 'txt', role: 'textbox', 'aria-label': t('Sửa nội dung'), spellcheck: false }, o.text);
  txt.setAttribute('contenteditable', 'plaintext-only');
  txt.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); txt.blur(); } };
  txt.onblur = () => { const v = txt.textContent.trim(); if (v && v !== o.text) { before?.(v); o.text = v; save(); drawTask(); } txt.textContent = o.text; };
  return txt;
}
/* Việc con: td.subs = [{ id, text, done }], td.open là đang mở danh sách */
function subList(td) {
  const add = el('input', { className: 'subadd', maxLength: 300, placeholder: t('Thêm việc con'), 'aria-label': t('Thêm việc con') });
  add.onkeydown = e => {
    if (e.key === 'Escape') { e.stopPropagation(); return add.blur(); }
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault(); const v = add.value.trim(); if (!v) return;
    add.value = ''; // vẽ lại danh sách sẽ gọi onblur, để trống thì không bị thêm lần nữa
    (td.subs ||= []).push({ id: uid(), text: v, done: false }); save(); drawTodos(); focusSub(td);
  };
  add.onblur = () => { // gõ dở rồi bấm ra ngoài thì vẫn giữ lại
    const v = add.value.trim(); if (!v || !add.isConnected) return;
    add.value = ''; (td.subs ||= []).push({ id: uid(), text: v, done: false }); save(); setTimeout(drawTodos, 150);
  };
  return el('ul', { className: 'subs' }, ...(td.subs || []).map(s => el('li', { className: s.done ? 'done' : '' },
    el('input', { type: 'checkbox', className: 'check', checked: s.done, 'aria-label': t('Xong: {0}', s.text), onchange: e => { s.done = e.target.checked; save(); drawTodos(); } }),
    el('div', { className: 'main' }, editable(s)),
    iconBtn('x', t('Xóa: {0}', s.text), () => { td.subs = td.subs.filter(x => x !== s); save(); drawTodos(); }))), el('li', {}, add));
}
const focusSub = td => $(`#todos [data-id="${td.id}"] .subadd`)?.focus();
function drawTodos() {
  const list = $('#todos');
  list.replaceChildren(...S.todos.map(td => {
    const txt = editable(td, v => { bankFocus(); renameTask(td.text, v); });
    const used = taskTotal(td.text), box = el('div', { className: 'main' }, txt);
    if (used.ms >= MIN || used.n) box.append(el('small', {}, `${t('{0} phiên', used.n)} · ${spent(used.ms)}`));
    const subs = td.subs || [], open = !td.done && td.open;
    if (!td.done) box.append(el('button', { type: 'button', className: 'subtog' + (subs.length ? '' : ' none'), 'aria-expanded': !!open,
      onclick: () => { td.open = !open; save(); drawTodos(); if (td.open && !subs.length) focusSub(td); } },
      subs.length ? t('Việc con {0}/{1}', subs.filter(s => s.done).length, subs.length) : t('+ Việc con')));
    const aim = iconBtn('target', t('Đang làm: {0}', td.text), () => setTask(S.task === td.id ? null : td.id));
    aim.setAttribute('aria-pressed', S.task === td.id); aim.hidden = td.done;
    const row = el('li', { className: 'todo' + (td.done ? ' done' : '') },
      el('input', { type: 'checkbox', className: 'check', checked: td.done, 'aria-label': t('Xong: {0}', td.text),
        onchange: e => { td.done = e.target.checked; if (td.done && S.task === td.id) setTask(null); save(); drawTodos(); drawTask(); } }),
      box, aim, iconBtn('x', t('Xóa: {0}', td.text), () => { if (S.task === td.id) setTask(null); S.todos = S.todos.filter(x => x !== td); save(); drawTodos(); drawTask(); }));
    row.dataset.id = td.id; if (open) row.append(subList(td));
    return row;
  }));
  if (!S.todos.length) list.append(el('li', { className: 'empty' }, t('Chưa có việc nào. Thêm việc đầu tiên ở trên.')));
  const n = S.todos.filter(t => t.done).length;
  $('#tdCount').textContent = S.todos.length ? t('Xong {0} trên {1}', n, S.todos.length) : '';
  $('#tdClear').hidden = !n;
}
$('#tdForm').onsubmit = e => {
  e.preventDefault(); const v = $('#tdText').value.trim(); if (!v) return invalid($('#tdText'), t('Nhập nội dung việc'));
  S.todos.push({ id: uid(), text: v, done: false }); e.target.reset(); save(); drawTodos(); drawTask();
};
$('#tdClear').onclick = () => { S.todos = S.todos.filter(t => !t.done); save(); drawTodos(); };

/* ---------- Chuông ---------- */
let ac, master, live = null, playSeq = 0;
function audio() {
  if (!ac) { ac = new AudioContext(); master = ac.createGain(); master.connect(ac.destination); }
  if (ac.state !== 'running') ac.resume().catch(() => {});
  master.gain.value = (S.opt.volume / 100) ** 2;
  return ac;
}
// Trình duyệt chỉ cho phát tiếng sau khi người dùng chạm vào trang
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, audio, { passive: true }));
const TONES = { // [tên, chu kỳ giây, các nốt [lúc, tần số, độ dài, to, dạng sóng, thời gian vào]]
  bell: ['Chuông', 2, [[0, 880, 1.8, .4], [0, 2429, .9, .14], [0, 4752, .5, .06]]],
  bowl: ['Chuông xoay', 5, [[0, 264, 4.8, .5, 'sine', .02], [0, 268, 4.8, .3, 'sine', .02], [0, 715, 3, .16]]],
  marimba: ['Marimba', 2.4, [523, 659, 784, 1047, 784, 659].flatMap((f, i) => [[i * .2, f, .5, .45], [i * .2, f * 4, .12, .1]])],
  digital: ['Điện tử', 1.2, [0, .15, .3, .45].map(t => [t, 2000, .09, .12, 'square'])],
  dawn: ['Bình minh', 4, [[0, 392, 2.4, .3, 'triangle', .4], [.8, 494, 2.4, .3, 'triangle', .4], [1.6, 587, 2.3, .3, 'triangle', .4]]],
};
async function playTone(id, seconds = 60) {
  stopTone();
  const seq = playSeq, c = audio(), out = c.createGain();
  out.connect(master); live = out;
  if (id.startsWith('c:')) {
    try {
      const rec = await tones('get', id); if (!rec) throw 0;
      const buf = await c.decodeAudioData(await rec.blob.arrayBuffer());
      if (seq !== playSeq) return;
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(out); s.start(); s.stop(c.currentTime + seconds);
      return;
    } catch { if (seq !== playSeq) return; id = 'bell'; }
  }
  const [, period, notes] = TONES[id] || TONES.bell, t0 = c.currentTime + .05;
  // Lên lịch trước toàn bộ để tab chạy nền không làm ngắt chuông
  for (let t = 0; t === 0 || t + period <= seconds; t += period)
    for (const [at, f, len, vol, type = 'sine', attack = .005] of notes) {
      const o = c.createOscillator(), g = c.createGain(), s = t0 + t + at;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vol, s + attack); g.gain.exponentialRampToValueAtTime(.0005, s + len);
      o.connect(g).connect(out); o.start(s); o.stop(s + len + .02);
    }
}
function stopTone() { playSeq++; live?.disconnect(); live = null; }

function tones(op, arg) { // IndexedDB: file chuông người dùng tải lên
  return new Promise((ok, no) => {
    const r = indexedDB.open('studyclock', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('tones', { keyPath: 'id' });
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const db = r.result, tx = db.transaction('tones', op === 'put' || op === 'delete' ? 'readwrite' : 'readonly');
      const q = tx.objectStore('tones')[op](...(arg === undefined ? [] : [arg]));
      tx.oncomplete = () => { db.close(); ok(q.result); };
      tx.onerror = tx.onabort = () => { db.close(); no(tx.error); };
    };
  });
}
async function drawTones() {
  let mine = []; try { mine = await tones('getAll'); } catch { /* không có IndexedDB */ }
  const rows = { alarm: 'Báo thức, sự kiện', timer: 'Hẹn giờ', pomodoro: 'Pomodoro' };
  $('#toneRows').replaceChildren(...Object.entries(rows).map(([k, label]) => {
    if (!TONES[S.tones[k]] && !mine.some(m => m.id === S.tones[k])) S.tones[k] = 'bell';
    const host = el('div');
    dropdown(host, { label: t('Chuông {0}', t(label)), value: () => S.tones[k],
      items: () => [...Object.entries(TONES).map(([v, x]) => ({ v, name: t(x[0]) })), ...mine.map(m => ({ v: m.id, name: m.name }))],
      pick: v => { S.tones[k] = v; save(); playTone(v, 5); } });
    return el('div', { className: 'opt' }, el('span', {}, t(label)), el('div', {}, host, iconBtn('play', t('Nghe thử chuông {0}', t(label)), () => playTone(S.tones[k], 5))));
  }));
  $('#customTones').replaceChildren(...mine.map(m => el('li', {}, el('span', { className: 'main' }, m.name),
    iconBtn('x', t('Xóa {0}', m.name), async () => {
      try { await tones('delete', m.id); } catch { return toast(t('Không xóa được file này')); }
      for (const k in S.tones) if (S.tones[k] === m.id) S.tones[k] = 'bell';
      stopTone(); save(); drawTones();
    }))));
}
$('#toneFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (f.size > 15e6) return toast(t('File quá lớn, tối đa 15 MB'));
  try { await audio().decodeAudioData(await f.arrayBuffer()); } catch { return toast(t('Trình duyệt không đọc được file âm thanh này')); }
  try { await tones('put', { id: 'c:' + uid(), name: f.name.replace(/\.[^.]+$/, ''), blob: f }); } catch { return toast(t('Không lưu được file này')); }
  await drawTones(); toast(t('Đã thêm. Chọn chuông này trong danh sách phía trên'));
};

/* Hộp thoại reo */
const queue = []; let ringing = null;
function duckAll(on) { ambientDuck(on); musicDuck(on); } // nhạc và âm thanh nền nhỏ lại khi có chuông
function ring(r) {
  if (ringing) { queue.push(r); return; }
  ringing = r;
  $('#ringKind').textContent = r.kind; $('#ringTitle').textContent = r.title;
  $('#ringAlt').hidden = !r.alt; $('#ringAlt').textContent = r.alt || '';
  $('#ring').showModal(); duckAll(true); playTone(r.tone); notify(r.kind, r.title);
}
$('#ring').onclose = () => { stopTone(); ringing = null; duckAll(false); if (queue.length) ring(queue.shift()); };
$('#ringStop').onclick = () => $('#ring').close();
$('#ringAlt').onclick = () => { ringing?.onAlt?.(); $('#ring').close(); };
function notify(title, body) {
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
  try { const n = new Notification(title, { body }); n.onclick = () => { focus(); n.close(); }; } catch { /* Android không hỗ trợ */ }
}

/* ---------- Nhịp chính ---------- */
function tick() {
  const now = Date.now();
  if (S.timer.end && now >= S.timer.end) {
    const at = S.timer.end; tmReset();
    now - at > LATE ? toast(t('Hẹn giờ đã kết thúc lúc {0}', hm(at)))
      : ring({ kind: t('Hẹn giờ'), title: t('Hết giờ'), tone: S.tones.timer, alt: t('Thêm 5 phút'),
        onAlt: () => { Object.assign(S.timer, { total: 5 * MIN, remain: null, end: Date.now() + 5 * MIN }); save(); refresh(); } });
  }
  if (S.pomo.end && now >= S.pomo.end) pmFinish();
  for (const a of [...S.alarms]) if (a.on && now >= a.at) fireAlarm(a);
  for (const e of S.events) if (!e.done && now >= e.at) {
    e.done = true; save(); drawEvents();
    if (now - e.at < 5 * MIN) ring({ kind: t('Sự kiện'), title: e.name, tone: S.tones.alarm });
  }
  refresh(); if (S.sw.start) frame();
}
// Worker không bị trình duyệt làm chậm khi tab chạy nền, nên chuông reo đúng giờ
try {
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),200)'])));
  w.onmessage = tick; w.onerror = () => setInterval(tick, 200);
} catch { setInterval(tick, 200); }

/* ---------- Panel, giao diện, chế độ tập trung ---------- */
// Thanh dưới: giọt kính nằm ở hộp thoại hoặc bảng đang mở, không có thì ở nút Tập trung
const dockLens = liquid($('.dock'), () => $('#settings').open ? $('#setBtn') : $('#stats').open ? $('#statBtn') : $('.dock [aria-expanded=true]') || $('#zenBtn'), { drag: 'button' });
for (const d of [$('#settings'), $('#stats')]) new MutationObserver(dockLens.slide).observe(d, { attributeFilter: ['open'] });
function drawPanels() {
  setTimeout(fitTabs);
  for (const k in S.panels) {
    $('#' + k).classList.toggle('open', S.panels[k]); document.body.classList.toggle('p-' + k, S.panels[k]);
    $(`.dock [data-panel=${k}]`).setAttribute('aria-expanded', S.panels[k]);
  }
  document.body.classList.toggle('side', Object.values(S.panels).some(Boolean));
  dockLens.slide();
}
function panel(k) {
  S.panels[k] = !S.panels[k];
  if (S.panels[k]) for (const o in S.panels) if (o !== k) S.panels[o] = false;
  save(); drawPanels();
}
$$('[data-panel]').forEach(b => b.onclick = () => panel(b.dataset.panel));
function theme(t) {
  S.theme = t; document.documentElement.dataset.theme = t; save();
  $('meta[name=theme-color]').content = t === 'dark' ? '#000000' : '#f4f4f4';
}
$('#themeBtn').onclick = () => theme(S.theme === 'dark' ? 'light' : 'dark');

let lock, idle;
const isZen = () => document.body.classList.contains('zen');
async function wake() { try { if (isZen()) lock = await navigator.wakeLock.request('screen'); if (!isZen()) lock?.release(); } catch { /* không bắt buộc */ } }
function zen(on) {
  if (on === isZen()) return;
  document.body.classList.toggle('zen', on); refresh();
  if (on) { document.activeElement?.blur(); document.documentElement.requestFullscreen?.().catch(() => {}); wake(); stir(); }
  else { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); lock?.release(); lock = null; }
}
function stir() {
  if (!isZen()) return;
  document.body.classList.add('awake'); clearTimeout(idle);
  idle = setTimeout(() => document.body.classList.remove('awake'), 2200);
}
['pointermove', 'pointerdown'].forEach(e => addEventListener(e, stir, { passive: true }));
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) zen(false); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); wake(); } });
$('#zenBtn').onclick = () => zen(true); $('#zenExit').onclick = () => zen(false);

/* Hiệu ứng theo chuột: đốm sáng trôi theo con trỏ, mặt kính sáng lên ở chỗ gần chuột, số nghiêng nhẹ theo */
const mouse = { x: 0, y: 0, cx: 0, cy: 0, raf: 0, on: false };
function mouseOff() {
  mouse.on = false; $('#cursor').style.opacity = 0;
  $$('.glass').forEach(g => { g.style.removeProperty('--mx'); g.style.removeProperty('--my'); });
}
function mouseFrame() {
  const tx = mouse.on ? mouse.x : innerWidth / 2, ty = mouse.on ? mouse.y : innerHeight / 2;
  mouse.cx += (tx - mouse.cx) * .14; mouse.cy += (ty - mouse.cy) * .14;
  if (mouse.on) $('#cursor').style.transform = `translate(${mouse.cx}px,${mouse.cy}px)`;
  $('#digits').style.transform = isZen() ? '' : `translate(${((mouse.cx / innerWidth - .5) * 16).toFixed(2)}px,${((mouse.cy / innerHeight - .5) * 12).toFixed(2)}px)`;
  mouse.raf = Math.abs(tx - mouse.cx) + Math.abs(ty - mouse.cy) > .5 ? requestAnimationFrame(mouseFrame) : 0;
}
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  if (!S.opt.mouse || calm.matches || isZen()) { if (mouse.on) { mouseOff(); mouse.raf ||= requestAnimationFrame(mouseFrame); } return; }
  if (!mouse.on) { mouse.on = true; if (!mouse.cx) { mouse.cx = e.clientX; mouse.cy = e.clientY; } $('#cursor').style.opacity = 1; }
  mouse.x = e.clientX; mouse.y = e.clientY;
  for (const g of $$('.glass')) {
    const b = g.getBoundingClientRect(); if (!b.width) continue;
    g.style.setProperty('--mx', e.clientX - b.left + 'px'); g.style.setProperty('--my', e.clientY - b.top + 'px');
  }
  mouse.raf ||= requestAnimationFrame(mouseFrame);
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { if (mouse.on) { mouseOff(); mouse.raf ||= requestAnimationFrame(mouseFrame); } });

/* Cài đặt */
function openSettings() { drawTones(); notifState(); $('#settings').showModal(); }
$('#setBtn').onclick = openSettings; $('#setClose').onclick = () => $('#settings').close();
$('#settings').onclose = () => { if (!ringing) stopTone(); };
/* Bấm ra ngoài thì đóng hộp thoại, trừ hộp chuông reo. Phải nhấn xuống ở ngoài, để kéo chuột từ trong ra
   không làm đóng nhầm; nếu đang mở menu thì lần bấm đầu chỉ đóng menu. */
$$('dialog:not(#ring)').forEach(d => {
  let out = false;
  const outside = e => { const b = d.getBoundingClientRect(); return e.target === d && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom); };
  d.addEventListener('pointerdown', e => { out = outside(e) && !$('.menu:popover-open'); });
  d.addEventListener('click', e => {
    if (!out || !outside(e)) return;
    out = false;
    if (d.id === 'editor') $('#edSave').click(); else d.close(); // hộp sửa mốc: giữ lại những gì vừa sửa
  });
});
$('#digitHeight').value = S.opt.height; paintRange($('#digitHeight'));
$('#digitHeight').oninput = e => { S.opt.height = +e.target.value; save(); digitFont(); };
$('#volume').value = S.opt.volume; paintRange($('#volume'));
$('#volume').oninput = e => { S.opt.volume = +e.target.value; audio(); save(); };
$('#volume').onchange = () => { if (!ringing) playTone(S.tones.alarm, 2); };
$$('[data-opt]').forEach(i => { i.checked = S.opt[i.dataset.opt]; i.onchange = () => { S.opt[i.dataset.opt] = i.checked; save(); drawAlarms(); drawEvents(); alSync(); calSync(); refresh(); }; });
function notifState() {
  const p = 'Notification' in window ? Notification.permission : 'none', b = $('#notifBtn');
  b.disabled = p !== 'default';
  b.textContent = t({ granted: 'Đã bật', denied: 'Bị chặn', none: 'Không hỗ trợ' }[p] || 'Bật');
}
$('#notifBtn').onclick = async () => { await Notification.requestPermission(); notifState(); };

/* Phím tắt */
// Bấm chuột xong thì bỏ focus để phím Space luôn điều khiển đồng hồ
addEventListener('click', e => { if (e.detail) e.target.closest?.('button')?.blur(); });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || $('dialog[open]') || $('.menu:popover-open')) return;
  if (e.key === 'Escape') return zen(false);
  if (e.target.closest?.('input,[contenteditable]')) return;
  const go = { stopwatch: [swToggle, swReset], timer: [tmToggle, tmReset], pomodoro: [pmToggle, $('#pmReset').onclick] }[S.mode];
  if (e.code === 'Space') { if (go && !e.target.closest?.('button')) { e.preventDefault(); go[0](); } return; }
  const modes = Object.keys(render), k = e.key.toLowerCase();
  if (modes[k - 1]) setMode(modes[k - 1]);
  else if (k === 'f') zen(!isZen());
  else if (k === 't') theme(S.theme === 'dark' ? 'light' : 'dark');
  else if (isZen()) return;
  else if (k === 'r') go?.[1]();
  else if (k === 'm') panel('music');
  else if (k === 'p') toggleMusic();
  else if (k === 'l') panel('todo');
  else if (k === 'k') openStats();
  else if (k === 's') { e.preventDefault(); openSettings(); }
});
// Màn hình nhỏ: panel che nội dung, nên đổi tab hoặc chạm ra ngoài thì đóng lại (nhạc vẫn phát)
function closeSheets() {
  if (innerWidth >= 960 || !Object.values(S.panels).some(Boolean)) return;
  for (const k in S.panels) S.panels[k] = false;
  save(); drawPanels();
}
$$('.tabs button').forEach(b => b.onclick = () => { closeSheets(); setMode(b.dataset.mode); });
$('.stage').addEventListener('click', closeSheets);

function drawDisplayOpts() {
  const opt = (k, label, names, after) => ({ label: t(label), value: () => S.opt[k],
    items: () => Object.entries(names).map(([v, name]) => ({ v, name: t(name) })), pick: v => { S.opt[k] = v; save(); after(); } });
  dropdown($('#ddLang'), opt('lang', 'Ngôn ngữ', { vi: 'Tiếng Việt', en: 'English' }, language));
  dropdown($('#ddFont'), opt('font', 'Kiểu số', Object.fromEntries(Object.entries(FONTS).map(([k, f]) => [k, f[0]])), digitFont));
  dropdown($('#ddFace'), opt('face', 'Mặt đồng hồ', { auto: 'Tự động', digits: 'Chỉ số', ring: 'Vòng tròn' }, face));
}
function language() {
  document.documentElement.lang = S.opt.lang; statics.forEach(f => f());
  fitTabs(); drawDisplayOpts(); alSync(); calSync(); drawPresets(); drawPomoPresets(); drawTask(); drawAmbient(); drawLaps(); drawAlarms(); drawEvents(); drawTodos(); drawTracks(); drawDeck(); drawTones(); notifState();
  refresh();
}

collectStatics(); initStats(); initAmbient(); initMusic(); theme(S.theme);
if (S.panels.music && S.panels.todo) S.panels.music = false; // hai bảng dùng chung một chỗ
drawPanels();
setMode(render[S.mode] ? S.mode : 'clock'); language(); digitFont();
tick();
addEventListener('resize', fitTabs); fitTabs(); document.fonts.ready.then(fitTabs);

/* Cài như ứng dụng và chạy khi mất mạng */
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
let installer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; $('#installRow').hidden = false; });
addEventListener('appinstalled', () => { $('#installRow').hidden = true; });
$('#installBtn').onclick = async () => { if (!installer) return; installer.prompt(); await installer.userChoice; installer = null; $('#installRow').hidden = true; };
