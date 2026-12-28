// 界面：按钮、小板、小地图、卡片、图库。只管显示和点按，做事都交给 app
import { t, onLang } from './lang.js';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const VIEWS = [['first', '第一人称', '1'], ['third', '第三人称', '2'], ['fly', '无人机', '3'], ['doll', '俯视剖开', '4']];
export const SEE = [['none', '正常', '#fbfcfa', '5'], ['frame', '看木架', '#e2b878', '6'], ['steel', '看钢梁', '#ff5a43', '7'], ['plumb', '看水管', '#2f7bff', '8'], ['elec', '看电线空调', '#ffd92e', '9'], ['insul', '看保温', '#ffb7c4', '0'], ['all', '全部透视', '#6b7f8c', '-']];
export const EXTRA = [['lens', '透视镜', 'L'], ['cut', '剖切', 'C']];
const DIR = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];

export class Hud {
  constructor(app) {
    this.app = app; this.open = null; this.maps = new Map(); const touch = () => app.input.touch;
    $('strip').innerHTML = SEE.map(([k, n, c, key]) => `<button data-see="${k}"><i style="--c:${c}"></i>${n}<kbd>${key}</kbd></button>`).join('') + EXTRA.map(([k, n, key], i) => `<button data-x="${k}" class="${i ? '' : 'gap'}"><i style="--c:#fbfcfa"></i>${n}<kbd>${key}</kbd></button>`).join('');
    document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.s) this.sheet(this.open === d.s ? null : d.s); else if (d.see) app.setSee(d.see); else if (d.x) app.toggleExtra(d.x); else if (d.view) app.setView(d.view); else if (d.room) { app.goRoom(+d.room); this.sheet(null); } else if (d.lv !== undefined) app.goLevel(+d.lv); else if (d.unit) app.enterUnit(d.unit); else if (d.do) app.act(d.do);
      if (!b.closest('.sheet') || d.room) b.blur(); });
    $('home').onclick = () => app.toStart(); $('wb').onclick = $('map').onclick = () => this.sheet(this.open === 'room' ? null : 'room'); $('tape').onclick = () => app.toggleTape(); $('doors').onclick = () => app.allDoors(); $('look').onclick = () => app.inspect(); $('act').onclick = () => app.useDoor(); $('sgal').onclick = () => this.gallery(true); $('cont').onclick = () => app.resume();
    $('gx').onclick = () => this.gallery(false); $('gp').onclick = () => this.slide(-1); $('gq').onclick = () => this.slide(1); $('gs').addEventListener('scroll', () => this.count(), { passive: true }); addEventListener('keydown', e => { if ($('gal').hidden) return; if (e.code === 'Escape') this.gallery(false); if (e.code === 'ArrowLeft') this.slide(-1); if (e.code === 'ArrowRight') this.slide(1); });
    $('sheet').addEventListener('input', e => { const k = e.target.dataset.r; if (k) { app.slider(k, +e.target.value); this.outs(); } }); this.touchMode(touch()); onLang(() => app.touched(3));
  }
  touchMode(v) { $('stick').hidden = !v; $('pad').hidden = !v; this.syncFly(); }
  syncFly() { $('fly').hidden = this.app.s.view !== 'fly'; $('look').hidden = this.app.s.view === 'fly'; }

  /* ---------- 开始画面 ---------- */
  start(units) {
    const cx = units.map(u => (u.bbox[0] + u.bbox[3]) / 2), cz = units.map(u => (u.bbox[2] + u.bbox[5]) / 2), mid = cz.reduce((a, b) => a + b, 0) / cz.length; const row = f => units.map((u, i) => [u, cx[i], cz[i]]).filter(q => f(q[2])).sort((a, b) => a[1] - b[1]).map(([u]) => `<button data-unit="${esc(u.id)}">${esc(u.id)}</button>`).join('');
    $('plan').innerHTML = row(z => z < mid) + '<div class="road">车道</div>' + row(z => z >= mid) + '<div class="st">Greenwood Ave</div>'; $('how').textContent = this.app.input.touch ? '点一套，就站在它的大门口。左手摇杆走路，右手拖动看。' : '点一套，就站在它的大门口。WASD 走路，鼠标看，E 开门。';
  }
  mode(play) { $('start').hidden = play; $('hud').hidden = !play; $('note').hidden = false; }
  bootProgress(s) { const p = $('sprog'); p.hidden = !s.count; p.firstElementChild.style.width = s.total ? Math.min(100, 100 * s.done / s.total) + '%' : '0'; }
  loading(text, s) { const e = $('load'); e.hidden = !text; if (!text) return; const mb = v => (v / 1048576).toFixed(1); e.firstElementChild.textContent = s && s.total ? `${text} ${mb(s.done)} / ${mb(s.total)} MB` : text; e.querySelector('b').style.width = s && s.total ? Math.min(100, 100 * s.done / s.total) + '%' : '0'; }
  toast(t, ms = 2200) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(this.tt); this.tt = setTimeout(() => { e.hidden = true; }, ms); }

  /* ---------- 当前状态 ---------- */
  sync() {
    const s = this.app.s; document.querySelectorAll('[data-see]').forEach(b => { b.classList.toggle('on', b.dataset.see === s.see); b.setAttribute('aria-pressed', b.dataset.see === s.see); }); document.querySelectorAll('[data-x]').forEach(b => { b.classList.toggle('on', !!s[b.dataset.x]); b.setAttribute('aria-pressed', !!s[b.dataset.x]); }); document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === s.view));
    document.querySelectorAll('#bar [data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === this.open)); $('tape').classList.toggle('on', this.app.tape.on); $('doors').lastElementChild.textContent = s.allOpen ? '全部关门' : '全部开门'; $('aim').hidden = s.view === 'third' && !this.app.tape.on || s.view === 'doll'; this.syncFly(); this.lens();
    document.querySelectorAll('[data-do]').forEach(b => { const v = { lights: this.app.lightsOn(), rain: s.rain, clear: s.quality === 'clear', smooth: s.quality === 'smooth', doors: s.allOpen, insul: s.lensInsul }[b.dataset.do]; if (v !== undefined) b.classList.toggle('on', !!v); });
  }
  lens() { const s = this.app.s, e = $('lens'); e.hidden = !(s.lens && s.view !== 'doll'); if (!e.hidden) e.style.width = e.style.height = this.app.lensPx() * 2 + 'px'; }
  where(unit, level, room) { const k = unit + level + room; if (k === this.wk) return; this.wk = k; $('wu').textContent = unit; $('wr').innerHTML = `${esc(room || '外面')}<small>${esc(level)}</small>`; }
  door(d) { const e = $('act'); if (d === this.dd && (!d || d.want === this.dw)) return; this.dd = d; this.dw = d && d.want; e.hidden = !d; if (d) e.innerHTML = `<kbd class="k">E</kbd>${d.want ? '关' : '开'}${{ garage: '车库门', robe: '柜门', gate: '院门', shower: '淋浴门', entry: '大门', 'sliding glass': '推拉门' }[d.kind] || '门'}`; }

  /* ---------- 小板 ---------- */
  sheet(name) {
    this.open = name; const e = $('sheet'); e.hidden = !name; if (name) { e.innerHTML = this[name + 'Sheet'](); e.scrollTop = 0; this.outs(); $('card').hidden = true; this.app.input.unlock(); } this.sync();
  }
  range(k, label, min, max, step, v) { return `<div class="row"><span>${label}</span><input type="range" id="r-${k}" data-r="${k}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${label}"><output data-o="${k}"></output></div>`; }
  outs() { const s = this.app.s, T = { fov: s.fov + '°', hour: `${Math.floor(s.hour)}:${String(Math.round(s.hour % 1 * 60)).padStart(2, '0')}`, lensR: Math.round(s.lensR * 100) + '%', lensD: s.lensD.toFixed(1) + ' m', cutD: s.cutD.toFixed(1) + ' m', dollH: this.app.dollText() }; document.querySelectorAll('[data-o]').forEach(o => { o.textContent = T[o.dataset.o]; }); const f = document.querySelector('[data-sun]'); if (f) f.textContent = this.app.sunText(); }
  viewSheet() { const s = this.app.s; return `<div class="seg">${VIEWS.map(([k, n, key]) => `<button data-view="${k}">${n}<kbd>${key}</kbd></button>`).join('')}</div>` + (s.view === 'doll' ? this.range('dollH', '剖到', ...this.app.dollRange(), .05, s.dollH) : this.range('fov', '视野', 40, 100, 1, s.fov) + `<div class="seg"><button data-do="fovEye">眼睛 65°</button><button data-do="fovWide">广角 90°</button></div>`); }
  xraySheet() { const s = this.app.s; return `<div class="chips">${SEE.map(([k, n, c]) => `<button data-see="${k}"><i style="--c:${c}"></i>${n}</button>`).join('')}${EXTRA.map(([k, n]) => `<button data-x="${k}">${n}</button>`).join('')}</div>` + this.extraRows(s); }
  extraRows(s) { return (s.lens ? this.range('lensR', '镜子大小', .12, .48, .01, s.lensR) + this.range('lensD', '看穿多深', .2, 3, .1, s.lensD) + '<div class="chips"><button data-do="insul">也看保温</button></div>' : '') + (s.cut ? this.range('cutD', '切在前面', .2, 8, .1, s.cutD) : ''); }
  extraSheet() { return this.extraRows(this.app.s) || this.xraySheet(); }
  roomSheet() { const a = this.app, U = a.unitInfo(); if (!U) return ''; return U.levels.map((l, i) => { const R = a.index.rooms.map((r, k) => [r, k]).filter(([r]) => r.unit === U.id && r.lv === i); return R.length ? `<h2>${esc(l.label)}</h2><div class="chips">${R.map(([r, k]) => `<button data-room="${k}">${esc(r.label)}</button>`).join('')}</div>` : ''; }).reverse().join('') + `<h2>换一套</h2><div class="seg">${a.index.units.map(u => `<button data-unit="${esc(u.id)}" class="${u.id === U.id ? 'on' : ''}">${esc(u.id)}</button>`).join('')}</div>`; }
  lightSheet() { const s = this.app.s; return this.range('hour', '几点', 6, 21, .25, s.hour) + `<div class="chips"><button data-do="lights">开灯</button><button data-do="rain">下雨</button></div><p data-sun></p>`; }
  moreSheet() { const t = this.app.input.touch, K = [['WASD / 方向键', '走路，按住 Shift 快走'], ['鼠标', '看四周；锁不住就按住拖动'], ['E', '开门关门'], ['F', '这是什么'], ['1 2 3 4', '换视角'], ['5 到 0，-', '透视'], ['L / C', '透视镜 / 剖切'], ['B / O', '卷尺 / 全部开门'], ['Q / E', '无人机降 / 升'], ['Esc', '放开鼠标']];
    return `<div class="chips"><button data-do="doors">全部开门</button><button data-do="gallery" ${this.pics && this.pics.length ? '' : 'hidden'}>看渲染图</button><button data-do="home">回到总图</button></div><h2>画质</h2><div class="seg"><button data-do="smooth">流畅</button><button data-do="clear">清晰</button></div><h2>怎么用</h2>` + (t ? '<p>左边摇杆走路，推到头是快走。右边拖动看四周。点一下东西，看它是什么。两指捏合调远近。</p>' : `<div class="keys">${K.map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join('')}</div>`) + '<p>墙面、地板、砖的花纹只是为了好看，不代表真实产品。</p>'; }

  /* ---------- 卡片 ---------- */
  card(c) { const e = $('card'); if (!c) { e.hidden = true; return; } if (this.open) this.sheet(null); e.innerHTML = `<button class="x" aria-label="关闭"><svg><use href="#i-x"/></svg></button><h3>${esc(c.name)}</h3><dl>${c.rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd${a === '材料' && c.mat ? ` data-mat="${esc(c.mat.name)}" data-en="${esc(c.mat.en)}"` : ''}>${esc(b)}</dd>`).join('')}</dl>`; e.hidden = false; e.querySelector('.x').onclick = () => { e.hidden = true; }; }

  /* ---------- 小地图 ---------- */
  mapFor(unit, lv) {
    const key = unit.id + lv; if (this.maps.has(key)) return this.maps.get(key); const N = this.app.nav, y = unit.levels[lv].y, b = unit.bbox, m = 1.6, w = Math.round((b[3] - b[0] + 2 * m) / N.cell), h = Math.round((b[5] - b[2] + 2 * m) / N.cell), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = N.cellAt(b[0] - m + (i + .5) * N.cell, b[2] - m + (j + .5) * N.cell), k = (j * w + i) * 4; let v = 0; if (q >= 0) for (let l = N.start[q]; l < N.start[q + 1]; l++) { const d = N.top[l] - y; if (N.head[l] < 1.7) continue; if (Math.abs(d) < .12) v = 3; else if (Math.abs(d) < 1.6 && v < 2) v = d > -.6 ? 2 : 1; else if (!v && lv === 0) v = 1; }
      const col = [[70, 84, 94], [201, 199, 190], [222, 214, 190], [251, 252, 250]][v]; im.data[k] = col[0]; im.data[k + 1] = col[1]; im.data[k + 2] = col[2]; im.data[k + 3] = 255; }
    x.putImageData(im, 0, 0); const r = { c, x0: b[0] - m, z0: b[2] - m, k: 1 / N.cell }; this.maps.set(key, r); return r;
  }
  levels(unit, lv) { const k = unit.id + lv; if (k === this.lk) return; this.lk = k; $('levels').innerHTML = unit.levels.map((l, i) => `<button data-lv="${i}" class="${i === lv ? 'on' : ''}">${esc(l.label)}</button>`).join(''); }
  minimap(unit, lv, x, z, yaw) {
    const cv = $('map').firstElementChild, px = Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1)); if (!px) return; if (cv.width !== px) cv.width = cv.height = px; const M = this.mapFor(unit, lv), g = cv.getContext('2d'), metres = 11, s = px / metres / M.k * 1;
    g.fillStyle = '#c9c7be'; g.fillRect(0, 0, px, px); g.save(); g.translate(px / 2, px / 2); g.scale(s, s); g.translate(-(x - M.x0) * M.k, -(z - M.z0) * M.k); g.imageSmoothingEnabled = true; g.drawImage(M.c, 0, 0); g.restore();
    if (px > 260) { g.fillStyle = '#51626d'; g.textAlign = 'center'; g.font = `500 ${px * .042}px "PingFang SC","Noto Sans CJK SC",sans-serif`; for (const r of this.app.index.rooms) if (r.unit === unit.id && r.lv === lv) { const u = px / 2 + (r.pos[0] - x) * px / metres, v = px / 2 + (r.pos[2] - z) * px / metres; if (Math.hypot(u - px / 2, v - px / 2) > px * .09) g.fillText(t(r.short || r.label), u, v); } }
    g.save(); g.translate(px / 2, px / 2); g.rotate(-yaw); const u = px / 176; g.fillStyle = 'rgba(27,92,158,.22)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 44 * u, -Math.PI / 2 - .55, -Math.PI / 2 + .55); g.fill(); g.fillStyle = '#1b5c9e'; g.strokeStyle = '#fff'; g.lineWidth = 1.6 * u; g.beginPath(); g.moveTo(0, -9 * u); g.lineTo(6.5 * u, 7 * u); g.lineTo(0, 3.6 * u); g.lineTo(-6.5 * u, 7 * u); g.closePath(); g.fill(); g.stroke(); g.restore();
    g.fillStyle = '#13222c'; g.font = `700 ${12 * u}px "PingFang SC","Noto Sans CJK SC",sans-serif`; g.textAlign = 'center'; g.fillText(t('北') === '北' && document.documentElement.lang === 'en' ? 'N' : '北', px / 2, 14 * u);
  }

  /* ---------- 图库 ---------- */
  pictures(list) { this.pics = list; $('sgal').hidden = !list.length; }
  gallery(v) { const g = $('gal'); g.hidden = !v; if (!v) return; this.app.input.unlock(); const s = $('gs'); if (!s.children.length) for (const p of this.pics) { const f = document.createElement('figure'), i = document.createElement('img'), c = document.createElement('figcaption'); i.loading = 'lazy'; i.decoding = 'async'; i.alt = p.t || ''; i.src = './img/' + p.f; c.textContent = p.t || ''; f.append(i, c); s.append(f); } this.count(); s.focus({ preventScroll: true }); }
  at() { const s = $('gs'); return Math.round(s.scrollLeft / Math.max(1, s.clientWidth)); }
  slide(d) { const s = $('gs'), n = Math.max(0, Math.min(s.children.length - 1, this.at() + d)); s.scrollTo({ left: n * s.clientWidth, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
  count() { $('gn').textContent = `${this.at() + 1} / ${this.pics.length}`; }
}
export { DIR };
