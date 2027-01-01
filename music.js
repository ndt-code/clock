'use strict';
/* Nhạc. Nạp trước app.js; mọi hàm chỉ chạy sau khi app.js đã sẵn sàng.
   YouTube và file âm thanh dùng chung một bộ điều khiển (deck), video YouTube mặc định được thu gọn.
   Spotify, SoundCloud, Apple Music dùng trình phát của chính họ vì vốn không có video. */
function parseMusic(raw) {
  let u; try { u = new URL(raw.trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^(www|m|music)\.(?=youtube)/, ''), path = u.pathname.split('/').filter(Boolean);
  const id = s => /^[\w-]+$/.test(s || '') ? s : null;
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const list = id(u.searchParams.get('list'));
    const v = id(host === 'youtu.be' ? path[0] : u.searchParams.get('v') || (/^(shorts|live|embed)$/.test(path[0]) && path[1] !== 'videoseries' ? path[1] : ''));
    if (!v && !list) return null;
    return { name: list ? 'Playlist YouTube' : 'Video YouTube', yt: true,
      page: 'https://www.youtube.com/' + (list ? 'playlist?list=' + list : 'watch?v=' + v),
      src: `https://www.youtube.com/embed/${v || 'videoseries'}?autoplay=1${list ? '&list=' + list : `&loop=1&playlist=${v}`}` };
  }
  if (host === 'open.spotify.com') {
    const p = path.filter(x => !/^intl-|^embed$/.test(x));
    const names = { track: 'Bài hát', album: 'Album', playlist: 'Playlist', artist: 'Nghệ sĩ', episode: 'Podcast', show: 'Podcast' };
    if (!Object.hasOwn(names, p[0]) || !id(p[1])) return null;
    return { name: `${names[p[0]]} Spotify`, h: p[0] === 'track' ? 152 : 352, src: `https://open.spotify.com/embed/${p[0]}/${p[1]}` };
  }
  if (/(^|\.)soundcloud\.com$/.test(host) && path.length)
    return { name: 'SoundCloud', h: path.includes('sets') ? 320 : 166, src: `https://w.soundcloud.com/player/?auto_play=true&color=%23555555&url=${encodeURIComponent(u.href)}` };
  if (host === 'music.apple.com' || host === 'embed.music.apple.com')
    return { name: 'Apple Music', h: u.searchParams.has('i') || path.includes('song') ? 175 : 450, src: `https://embed.music.apple.com${u.pathname}${u.search}` };
  if (/\.(mp3|ogg|oga|opus|wav|m4a|aac|flac)$/i.test(u.pathname)) {
    let name = path.at(-1); try { name = decodeURIComponent(name); } catch { /* giữ tên gốc */ }
    return { name, audio: true, src: u.href };
  }
  return null;
}

/* deck: { track, media, on, title, pos, dur, live, ids, i, own, play, pause, seek, volume, go(±1), pick(i) }
   own: trình phát nhúng tự có nút, trang không điều khiển được */
let deck = null, deckUi = null;
const musicErr = s => { $('#muErr').textContent = s; };
const clockOf = s => {
  if (!Number.isFinite(s)) return '0:00';
  const [h, m, x] = split(s * 1000); return `${h ? h + ':' + pad(m) : m}:${pad(x)}`;
};

function fileDeck(m, track) {
  const a = el('audio', { autoplay: true, src: m.src });
  a.volume = loudness() / 100;
  const d = { track, media: a, title: t(track.name), ids: [], i: 0,
    play: () => a.play().catch(() => {}), pause: () => a.pause(), seek: s => a.currentTime = s, volume: v => a.volume = v / 100,
    go(n) { // file kế tiếp hoặc trước đó trong danh sách đã lưu
      const files = S.tracks.filter(x => parseMusic(x.url)?.audio), i = files.findIndex(x => x.id === track.id);
      if (S.opt.shuffle && files.length > 2) { const rest = files.filter((_, k) => k !== i); return play(rest[Math.random() * rest.length | 0]); }
      if (files.length) play(files[(i + n + files.length) % files.length]);
    },
    read() { d.title = t(track.name); d.pos = a.currentTime; d.dur = a.duration; d.live = a.duration === Infinity; },
    stop() { a.onended = a.onerror = null; a.pause(); },
  };
  a.onplay = a.onpause = () => { d.on = !a.paused; syncDeck(); };
  a.onended = () => {
    const files = S.tracks.filter(x => parseMusic(x.url)?.audio);
    if (S.opt.repeat === 'one' || (S.opt.repeat === 'all' && files.length < 2)) { a.currentTime = 0; d.play(); }
    else if (S.opt.repeat === 'all' || files.at(-1) !== track) d.go(1);
  };
  a.onerror = () => { d.on = false; syncDeck(); musicErr(t('Không phát được file này. Kiểm tra lại link.')); };
  return d;
}

let ytReady = null;
function ytApi() {
  return ytReady ||= new Promise((ok, fail) => {
    if (window.YT?.Player) return ok();
    window.onYouTubeIframeAPIReady = ok;
    document.head.append(el('script', { src: 'https://www.youtube.com/iframe_api', onerror: fail }));
    setTimeout(fail, 12000);
  }).catch(() => { ytReady = null; throw Error('yt'); });
}
function embed(src) {
  return el('iframe', { title: t('Trình phát nhạc'), allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', referrerPolicy: 'strict-origin-when-cross-origin', src });
}
function ytDeck(m, track) {
  const f = embed(`${m.src}&enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`);
  let p = null, bad = 0, bag = [], past = [], cur = 0, want = null, asked = 0, tries = 0; // cur: bài đang phát, want: bài vừa yêu cầu lúc asked
  const mix = () => { const a = d.ids.map((_, i) => i).filter(i => i !== cur); for (let i = a.length - 1; i > 0; i--) { const k = Math.random() * (i + 1) | 0; [a[i], a[k]] = [a[k], a[i]]; } return a; };
  const jump = i => { want = i; asked = Date.now(); tries = 0; p.playVideoAt(i); };
  const ended = () => { // bài vừa hết khi đang lặp một bài hoặc trộn bài
    if (S.opt.repeat === 'one') { if (d.i === cur) { asked = Date.now(); p.seekTo(0, true); } else jump(cur); }
    else if (bag.length || S.opt.repeat === 'all') d.go(1);
    else { jump(cur); p.pauseVideo(); d.remix(); }
  };
  const d = { track, media: f, video: true, title: t(track.name), ids: [], i: 0,
    play: () => p?.playVideo(), pause: () => p?.pauseVideo(), seek: s => p?.seekTo(s, true), volume: v => p?.setVolume(v),
    /* Tự trộn bài: YouTube có sẵn chức năng trộn nhưng không cho biết thứ tự, nên không tô sáng đúng bài được.
       bag là các bài chưa phát trong lượt này, past là các bài đã qua để lùi lại. */
    go(n) {
      const len = d.ids.length; if (!p || len < 2) return;
      if (!S.opt.shuffle) return jump((cur + n + len) % len);
      if (n < 0) { if (past.length) { bag.push(cur); jump(past.pop()); } else p.seekTo(0, true); return; }
      if (!bag.length) bag = mix();
      past.push(cur); jump(bag.pop());
    },
    pick(i) { if (!p) return; past.push(cur); bag = bag.filter(x => x !== i); jump(i); },
    busy: () => want !== null,
    order() { p?.setLoop(S.opt.repeat !== 'off'); },
    remix() { past = []; bag = S.opt.shuffle ? mix() : []; },
    read() {
      if (!p?.getVideoData) return;
      const v = p.getVideoData() || {}, got = p.getPlaylist?.() || [], ids = got.length ? got : d.ids, hold = S.opt.repeat === 'one' || S.opt.shuffle;
      const at = Math.max(0, p.getPlaylistIndex?.() ?? 0), same = ids.indexOf(v.video_id);
      const now = ids[at] === v.video_id || same < 0 ? at : same; // lúc chuyển bài, số thứ tự và tên có thể lệch nhau một nhịp
      if (ids.join() !== d.ids.join()) { // YouTube có thể gửi lại danh sách khác giữa chừng: giữ nguyên bài đang phát
        const keep = ids.indexOf(d.ids[cur]); d.ids = ids; cur = d.i = keep < 0 ? now : keep; d.remix();
      }
      if (want !== null) { // đang chờ YouTube chuyển sang bài đã yêu cầu
        if (now === want || tries > 3) { want = null; cur = now; }
        else { // đang dở việc thì YouTube bỏ qua lệnh, nên phải nhắc lại
          if (Date.now() - asked > 2500) { asked = Date.now(); tries++; p.playVideoAt(want); }
          return;
        }
      } else if (now !== cur) {
        /* YouTube tự sang bài khác (hết bài, hoặc mạng nghẽn nên nó bỏ qua): khi lặp một bài hay trộn bài thì làm theo ý người nghe.
           Đang hiện video thì có thể chính họ bấm trong khung YouTube, nên để yên. */
        if (hold && !S.opt.video && ids.length > 1) { d.i = now; return ended(); }
        cur = now;
      }
      d.i = cur;
      if (v.title) { d.title = v.title; if (v.video_id) ytNames.set(v.video_id, v.title); }
      d.live = !!v.isLive; d.pos = p.getCurrentTime?.() || 0; d.dur = p.getDuration?.() || 0;
      // Ra tay ngay trước khi hết để chuyển cho êm
      if (d.on && !d.live && d.dur > 5 && d.dur - d.pos < 1.3 && Date.now() - asked > 3000 && (S.opt.repeat === 'one' || (S.opt.shuffle && ids.length > 1))) ended();
    },
    stop() { try { p?.destroy(); } catch { /* khung đã bị gỡ */ } p = null; },
  };
  ytApi().then(() => {
    if (deck !== d) return;
    const q = new YT.Player(f, { events: {
      onReady() { if (deck !== d) return; p = q; p.setVolume(loudness()); p.playVideo(); syncDeck(); },
      onStateChange(e) {
        if (deck !== d) return;
        d.on = e.data === 1 || (e.data === 3 && d.on); if (e.data === 1) { bad = 0; musicErr(''); d.order(); }
        if (e.data === 0 && S.opt.repeat === 'one' && d.ids.length < 2) { p.seekTo(0, true); p.playVideo(); }
        syncDeck();
      },
      onError() { // chủ video không cho nhúng, hoặc video đã bị xóa
        if (deck !== d) return;
        d.on = false; syncDeck();
        bad++;
        if (S.opt.repeat === 'one' && bad === 1) jump(cur); // đang lặp một bài: thử lại chính nó trước
        else if (d.ids.length > 1 && bad < Math.min(8, d.ids.length)) d.go(1); else musicErr(t('YouTube không cho phát video này ở trang khác.'));
      },
    } });
  }, () => { if (deck === d) { d.own = true; drawDeck(); } }); // không tải được phần điều khiển: hiện khung YouTube gốc
  return d;
}

/* Tên video và playlist, lấy từ YouTube khi cần */
const ytNames = new Map();
async function ytName(page) {
  try { return (await (await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(page))).json()).title || ''; } catch { return ''; }
}

const playingId = () => deck?.track.id;
function stopMusic() { deck?.stop?.(); deck = null; $('#player').replaceChildren(); musicErr(''); syncDeck(); }
function play(track) {
  const m = parseMusic(track.url); if (!m) return;
  stopMusic();
  if (m.audio) deck = fileDeck(m, track);
  else if (m.yt && location.protocol !== 'file:') deck = ytDeck(m, track);
  else { deck = { track, own: true, media: embed(m.src), title: t(track.name), h: m.h }; }
  if (m.yt && location.protocol === 'file:') musicErr(t('YouTube không phát khi mở thẳng file. Hãy mở trang qua http://localhost.'));
  $('#player').replaceChildren(el('div', { className: 'screen' }, deck.media)); // khung phát không được dời chỗ, dời là tải lại
  drawDeck(); drawTracks();
  if (m.yt && track.name === m.name) ytName(m.page).then(n => { if (n && track.name === m.name) { track.name = n; save(); drawTracks(); syncDeck(); } });
}
function toggleMusic() { if (deck && !deck.own) deck.on ? deck.pause() : deck.play(); }

/* Dựng bộ điều khiển; chỉ dựng lại khi đổi bài trong danh sách đã lưu hoặc đổi ngôn ngữ */
function drawDeck() {
  deckUi?.box.remove(); deckUi = null;
  if (!deck) return syncDeck();
  const screen = $('#player .screen'), d = deck;
  const showVideo = () => {
    const on = d.own || (d.video && S.opt.video);
    screen.classList.toggle('shut', !on); screen.style.height = on ? (d.h ? d.h + 'px' : '') : '';
  };
  showVideo();
  if (d.own) return syncDeck();
  const u = deckUi = { ids: null, drag: false };
  const btn = (icon, cls, run) => { const b = iconBtn(icon, '', run); b.classList.add(cls); return b; };
  u.title = el('p', { className: 'mq' }, el('span'), el('span', { 'aria-hidden': 'true' }));
  new ResizeObserver(() => marquee(u.title)).observe(u.title);
  u.main = btn('play', 'main', toggleMusic);
  u.seek = el('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': t('Vị trí phát') });
  u.now = el('span', {}, '0:00'); u.end = el('span', {}, '0:00');
  u.seek.oninput = () => { u.drag = true; u.now.textContent = clockOf(u.seek.value / 1000 * d.dur); };
  u.seek.onchange = () => { u.drag = false; if (d.dur > 0) d.seek(u.seek.value / 1000 * d.dur); };
  const vol = el('input', { type: 'range', min: 0, max: 100, value: S.opt.music, 'aria-label': t('Âm lượng nhạc') });
  vol.oninput = () => { S.opt.music = +vol.value; d.volume(loudness()); save(); };
  u.video = btn('video', 'tog', () => { S.opt.video = !S.opt.video; save(); showVideo(); syncDeck(); });
  u.video.hidden = !d.video;
  u.shuffle = btn('shuffle', 'tog', () => { S.opt.shuffle = !S.opt.shuffle; save(); d.remix?.(); syncDeck(); });
  u.repeat = btn('repeat', 'tog', () => { S.opt.repeat = { all: 'one', one: 'off', off: 'all' }[S.opt.repeat]; save(); d.order?.(); syncDeck(); toast(t(REPEAT[S.opt.repeat])); });
  u.prev = iconBtn('prev', t('Bài trước'), () => d.go(-1)); u.next = iconBtn('next', t('Bài sau'), () => d.go(1));
  u.times = el('div', { className: 'times' }, u.now, u.seek, u.end);
  // Tên playlist là tiêu đề của danh sách bài, bấm vào để mở hoặc gập
  u.name = el('span', { className: 'name' }); u.count = el('span', { className: 'count' });
  u.head = el('button', { type: 'button', className: 'plhead', onclick: () => { S.opt.queue = !S.opt.queue; save(); u.at = -1; syncDeck(); } }, u.name, u.count);
  u.head.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>');
  u.queue = el('ol', { className: 'queue', 'aria-label': t('Danh sách phát') });
  const loud = el('label', { className: 'vol' }); loud.innerHTML = '<svg><use href="#i-volume"/></svg>'; loud.append(vol);
  u.box = el('div', { className: 'player' }, u.title, u.times, el('div', { className: 'keysrow' }, u.shuffle, u.prev, u.main, u.next, u.repeat),
    el('div', { className: 'volrow' }, loud, u.video), u.head, u.queue);
  paintRange(u.seek); paintRange(vol); $('#player').append(u.box); syncDeck();
}
const REPEAT = { all: 'Lặp lại tất cả', one: 'Lặp lại một bài', off: 'Không lặp lại' };
/* Tên dài hơn khung thì chạy chữ; bản thứ hai nối đuôi để vòng chạy liền mạch */
function marquee(p) {
  const w = p.firstChild.offsetWidth, run = w - 40 > p.clientWidth; // 40px là khoảng cách giữa hai bản
  p.classList.toggle('run', run); if (run) p.style.setProperty('--time', (w / 32).toFixed(1) + 's');
}
function drawQueue(u, d) {
  u.ids = d.ids;
  const seen = new IntersectionObserver(es => es.forEach(e => { // chỉ hỏi tên các bài đang nhìn thấy
    if (!e.isIntersecting) return;
    seen.unobserve(e.target); const id = e.target.dataset.id;
    if (ytNames.has(id)) return;
    ytName('https://www.youtube.com/watch?v=' + id).then(n => { if (n) { ytNames.set(id, n); syncDeck(); } });
  }), { root: u.queue });
  u.queue.replaceChildren(...d.ids.map((id, i) => {
    const li = el('li', {}, el('button', { type: 'button', onclick: () => d.pick(i) }, el('span', { className: 'no' }, String(i + 1)), el('span', { className: 'name' })));
    li.dataset.id = id; seen.observe(li); return li;
  }));
}
let deckSaid = '';
function syncDeck() {
  const d = deck, u = deckUi, on = !!d?.on;
  document.body.classList.toggle('playing', on);
  d?.read?.();
  $('.dock [data-panel=music]').dataset.tip = on ? d.title : t('Nhạc (M)');
  const said = `${playingId()}|${on}`; if (said !== deckSaid) { deckSaid = said; drawTracks(); }
  if (!u || !d) return;
  const many = d.ids.length > 1, files = d.video ? 0 : S.tracks.filter(x => parseMusic(x.url)?.audio).length, more = many || files > 1;
  if (u.title.firstChild.textContent !== d.title) { for (const n of u.title.children) n.textContent = d.title; marquee(u.title); }
  u.main.setAttribute('aria-label', t(on ? 'Tạm dừng' : 'Phát')); u.main.querySelector('use').setAttribute('href', on ? '#i-pause' : '#i-play');
  u.seek.style.visibility = d.live ? 'hidden' : ''; text(u.end, d.live ? t('Trực tiếp') : clockOf(d.dur));
  if (!u.drag) { text(u.now, clockOf(d.pos)); u.seek.value = d.dur > 0 && !d.live ? d.pos / d.dur * 1000 : 0; paintRange(u.seek); }
  const state = (b, on, label) => { b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', t(label)); b.title = t(label); };
  state(u.shuffle, !!S.opt.shuffle, 'Phát ngẫu nhiên'); state(u.repeat, S.opt.repeat !== 'off', REPEAT[S.opt.repeat]); state(u.video, !!S.opt.video, 'Hiện video');
  u.repeat.querySelector('use').setAttribute('href', S.opt.repeat === 'one' ? '#i-repeat1' : '#i-repeat');
  for (const b of [u.prev, u.next, u.shuffle]) b.classList.toggle('ghost', !more);
  u.head.hidden = !many; u.queue.hidden = !many || !S.opt.queue; u.head.setAttribute('aria-expanded', !u.queue.hidden);
  text(u.name, t(d.track.name)); text(u.count, `${d.i + 1}/${d.ids.length}`);
  if (!many) return;
  const fresh = u.ids !== d.ids; if (fresh) drawQueue(u, d);
  [...u.queue.children].forEach((li, i) => {
    li.classList.toggle('now', i === d.i); text(li.querySelector('.name'), ytNames.get(li.dataset.id) || t('Bài {0}', i + 1));
  });
  if ((fresh || u.at !== d.i) && !u.queue.hidden) { u.at = d.i; const li = u.queue.children[d.i]; if (li) u.queue.scrollTop = li.offsetTop - 44; }
}

const eqBars = () => { const e = el('i', { className: 'eq', 'aria-hidden': 'true' }); e.append(el('b'), el('b'), el('b')); return e; };
/* Lịch sử: các link đã mở, mới nhất ở trên; chỉ hiện khi bấm nút đồng hồ ở đầu bảng */
function showHistory(on) {
  $('#history').hidden = !on; $('#muHistory').setAttribute('aria-expanded', on);
}
function openTrack(tr) { S.tracks = [tr, ...S.tracks.filter(x => x !== tr)]; save(); showHistory(false); play(tr); }
function drawTracks() {
  $('#muHistory').hidden = !S.tracks.length; if (!S.tracks.length) showHistory(false);
  $('#tracks').replaceChildren(...S.tracks.map(tr => {
    const now = tr.id === playingId(), on = now && deck.on, run = () => now && !deck.own ? toggleMusic() : openTrack(tr);
    return el('li', { className: now ? 'now' : '' },
      iconBtn(on ? 'pause' : 'play', t(on ? 'Tạm dừng' : 'Phát {0}', t(tr.name)), run),
      el('button', { type: 'button', className: 'main', onclick: run }, el('span', { className: 'clip' }, t(tr.name))),
      iconBtn('x', t('Xóa {0}', t(tr.name)), () => { S.tracks = S.tracks.filter(x => x !== tr); if (now) stopMusic(); save(); drawTracks(); }));
  }));
}
/* Nhỏ nhạc dần khi chuông reo rồi to lại như cũ. Khung Spotify, SoundCloud, Apple Music không cho chỉnh từ ngoài */
let duck = 1, duckId;
const loudness = () => S.opt.music * duck;
function musicDuck(on) {
  const to = on ? .15 : 1; clearInterval(duckId);
  duckId = setInterval(() => {
    duck = Math.abs(to - duck) < .1 ? to : duck + Math.sign(to - duck) * .1;
    deck?.volume?.(loudness()); if (duck === to) clearInterval(duckId);
  }, 40);
}
function initMusic() {
  $('#music h2').append(eqBars()); $('.dock [data-panel=music] svg').after(eqBars());
  setInterval(() => { if (deck?.on || deck?.busy?.()) syncDeck(); }, 500);
  $('#muForm').onsubmit = e => {
    e.preventDefault();
    const url = $('#muUrl').value.trim(), m = parseMusic(url);
    if (!url) return invalid($('#muUrl'), t('Dán link nhạc trước'));
    if (!m) return musicErr(t('Chưa hỗ trợ link này. Dùng link YouTube, Spotify, SoundCloud, Apple Music hoặc file âm thanh.'));
    let tr = S.tracks.find(x => x.url === url);
    const name = $('#muName').value.trim();
    if (!tr) tr = { id: uid(), url, name: name || m.name }; else if (name) tr.name = name;
    e.target.reset(); openTrack(tr);
  };
  $('#muHistory').onclick = () => showHistory($('#history').hidden);
  $('#muClear').onclick = () => { S.tracks = S.tracks.filter(x => x.id === playingId()); save(); drawTracks(); showHistory(false); };
}
