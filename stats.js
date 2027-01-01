'use strict';
/* Thống kê học tập. Nạp trước app.js; mọi hàm chỉ chạy sau khi app.js đã sẵn sàng.
   S.log['YYYY-MM-DD'] = { ms, n, t: [{ name, ms, n }] }: thời gian tập trung, số phiên, chia theo việc. */
const STREAK_MIN = 10; // ngày có ít nhất 10 phút tập trung thì tính vào chuỗi

function logAdd(day, name, ms, n) {
  const d = S.log[day] ||= { ms: 0, n: 0, t: [] };
  d.ms += ms; d.n += n;
  if (!name) return;
  let x = d.t.find(i => i.name === name);
  if (!x) d.t.push(x = { name, ms: 0, n: 0 });
  x.ms += ms; x.n += n;
}
const taskNow = () => S.todos.find(x => x.id === S.task);

/* Ghi khoảng tập trung đang chạy vào nhật ký; qua nửa đêm thì chia cho hai ngày */
function bankFocus() {
  const P = S.pomo;
  if (!P.end || P.phase !== 'focus' || !P.since) return;
  const to = Math.min(Date.now(), P.end);
  for (let a = P.since; a < to;) {
    const d = new Date(a), next = Math.min(to, +new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
    logAdd(dayKey(d), taskNow()?.text, next - a, 0); a = next;
  }
  P.since = Math.max(P.since, to);
}
function renameTask(from, to) {
  for (const d of Object.values(S.log)) {
    const a = d.t.find(x => x.name === from), b = d.t.find(x => x.name === to);
    if (!a) continue;
    if (b) { b.ms += a.ms; b.n += a.n; d.t = d.t.filter(x => x !== a); } else a.name = to;
  }
}
function taskTotal(name) {
  const r = { ms: 0, n: 0 };
  for (const d of Object.values(S.log)) for (const x of d.t) if (x.name === name) { r.ms += x.ms; r.n += x.n; }
  return r;
}
const minutes = ms => Math.round(ms / MIN);
const spent = ms => minutes(ms) ? durName(minutes(ms) * MIN) : t('{0} phút', 0);
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayMs = d => S.log[dayKey(d)]?.ms || 0;

function streak() {
  let d = new Date(), n = 0;
  if (dayMs(d) < STREAK_MIN * MIN) d = addDays(d, -1); // hôm nay chưa học thì chuỗi vẫn chưa đứt
  while (dayMs(d) >= STREAK_MIN * MIN) { n++; d = addDays(d, -1); }
  return n;
}

let statWeek = 0; // 0 là tuần này, -1 là tuần trước
function drawStats() {
  bankFocus(); save();
  const now = new Date(), goal = S.goal * MIN, today = dayMs(now);
  const mon = addDays(now, -((now.getDay() + 6) % 7) + statWeek * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)), data = days.map(d => S.log[dayKey(d)] || { ms: 0, n: 0, t: [] });
  const total = data.reduce((a, d) => a + d.ms, 0), run = streak();
  const tile = (label, value, extra) => el('div', { className: 'tile' }, el('span', {}, label), el('strong', {}, value), extra);
  const bar = el('i', { className: 'meter' }, el('b')); bar.firstChild.style.width = Math.min(100, today / goal * 100) + '%';
  $('#stTiles').replaceChildren(
    tile(t('Hôm nay'), spent(today), bar),
    tile(t('Chuỗi ngày'), t('{0} ngày liền', run), el('small', {}, t('Từ {0} phút mỗi ngày', STREAK_MIN))),
    tile(statWeek ? t('Cả tuần') : t('Tuần này'), spent(total), el('small', {}, t('{0} phiên', data.reduce((a, d) => a + d.n, 0)))));

  const short = d => d.toLocaleDateString(locale(), { day: 'numeric', month: 'numeric' });
  $('#stRange').textContent = `${short(days[0])} – ${short(days[6])}`;
  $('#stNext').disabled = statWeek >= 0;
  const max = Math.max(goal, ...data.map(d => d.ms)) * 1.12;
  const tip = el('div', { className: 'bartip', hidden: true });
  const cols = days.map((d, i) => {
    const key = dayKey(d), b = el('b'), label = t(DAYS[d.getDay()]);
    b.style.height = data[i].ms ? Math.max(1.5, data[i].ms / max * 100) + '%' : '0';
    const c = el('button', { type: 'button', className: 'col' + (key === dayKey(now) ? ' today' : ''),
      'aria-label': `${d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}: ${spent(data[i].ms)}, ${t('{0} phiên', data[i].n)}` },
      el('span', { className: 'plot' }, b), el('span', { className: 'day' }, label));
    const show = () => {
      tip.replaceChildren(el('strong', {}, spent(data[i].ms)), `${label} ${short(d)} · ${t('{0} phiên', data[i].n)}`);
      tip.hidden = false; tip.style.left = Math.min(86, Math.max(14, (i + .5) / 7 * 100)) + '%';
      tip.style.bottom = `calc(${data[i].ms / max} * var(--ploth) + 34px)`;
    };
    c.onpointerenter = c.onfocus = c.onclick = show; c.onpointerleave = c.onblur = () => tip.hidden = true;
    return c;
  });
  const line = el('div', { className: 'goal' }, el('span', {}, t('Mục tiêu {0} phút', S.goal)));
  line.style.bottom = `calc(${goal / max} * var(--ploth) + 26px)`;
  $('#stChart').replaceChildren(line, ...cols, tip);

  const tasks = new Map();
  for (const d of data) for (const x of d.t) { const y = tasks.get(x.name) || { ms: 0, n: 0 }; y.ms += x.ms; y.n += x.n; tasks.set(x.name, y); }
  const top = [...tasks].sort((a, b) => b[1].ms - a[1].ms), named = top.reduce((a, x) => a + x[1].ms, 0);
  const rows = top.slice(0, 6).map(([name, x]) => [name, x.ms]);
  const other = total - named + top.slice(6).reduce((a, x) => a + x[1].ms, 0);
  if (rows.length && minutes(other)) rows.push([t('Không gắn việc hoặc việc khác'), other]);
  $('#stTasks').replaceChildren(...rows.map(([name, ms]) => el('li', {}, el('span', { className: 'main' }, name), el('span', {}, spent(ms)))));
  $('#stEmpty').hidden = !!rows.length;
}
function openStats() { statWeek = 0; $('#goal').value = S.goal; drawStats(); $('#stats').showModal(); }
function initStats() {
  $('#statBtn').onclick = openStats;
  $('#stPrev').onclick = () => { statWeek--; drawStats(); };
  $('#stNext').onclick = () => { statWeek++; drawStats(); };
  const g = $('#goal'), set = v => { S.goal = Math.min(960, Math.max(10, v)); save(); drawStats(); };
  const step = d => { set(Math.round(S.goal / 10) * 10 + d * 10); g.value = S.goal; };
  g.onfocus = () => g.select();
  g.oninput = () => set(parseInt(g.value.replace(/\D/g, ''), 10) || 0);
  g.onblur = () => g.value = S.goal;
  g.onkeydown = e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); step(e.key === 'ArrowUp' ? 1 : -1); } };
  onWheelStep(g, step);
}

/* Chọn việc đang làm ngay trong vòng Pomodoro */
function setTask(id) { bankFocus(); S.task = id; save(); drawTodos(); drawTask(); refresh(); }
function drawTask() {
  const open = S.todos.filter(x => !x.done);
  dropdown($('#pmTask'), { label: t('Việc đang làm'), value: () => S.task, text: () => t('Chọn việc'),
    items: () => [...open.map(x => ({ v: x.id, name: x.text })), ...(taskNow() ? [{ v: null, name: t('Không gắn việc') }] : [])],
    pick: setTask, foot: { name: t('+ Thêm việc'), run: () => { if (!S.panels.todo) panel('todo'); $('#tdText').focus(); } } });
}
