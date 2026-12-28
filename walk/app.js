// Ringwood 八套 走进去看 —— 主程序：装数据、走路、镜头、开关、画面循环
import * as THREE from 'three';
import { readBin, readJson, progress } from './js/loader.js';
import { normIndex, parseNav, normNames } from './js/format.js';
import { Sky, Rain, sunAt } from './js/sky.js';
import { U, setAnisotropy } from './js/materials.js';
import { World, SYS, LAYER_NAME } from './js/world.js';
import { Nav, Body } from './js/nav.js';
import { Input } from './js/input.js';
import './js/lang.js';
import { Hud, DIR, SEE } from './js/hud.js';
import { Walker, Tape, Glow } from './js/tools.js';
import { FloodLayer } from './flood/flood.js';

const EYE = 1.62, WALK = 1.9, RUN = 3.8, KEY = 'ringwood-walk-1', clamp = (v, a, b) => Math.min(b, Math.max(a, v)), calm = matchMedia('(prefers-reduced-motion:reduce)');
const STATUS = { 图: '图纸上有', 标准: '按标准定的', 厂家: '按厂家资料', 推算: '推算的，要核对', 待定: '待定，图纸没给' };

class App {
  constructor(saved) {
    this.s = { mode: 'start', unit: null, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, view: 'first', see: 'none', lens: false, lensR: .26, lensD: .6, lensInsul: false, cut: false, cutD: 1.2, fov: 65, hour: 15, lights: null, rain: false, quality: 'clear', allOpen: false, fly: null, dollH: null, doll: { yaw: .5, pitch: 1.0, dist: 20 } };
    try { Object.assign(this.s, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* 没有本地存储也能用 */ }
    if (saved && saved.s) Object.assign(this.s, saved.s); this.saved = saved && saved.s && saved.s.mode === 'play';
    this.orbit = .6; this.paused = false; this.need = 3; this.scale = 1; this.ms = 16; this.tmp = new THREE.Vector3(); this.names = new Map();
  }

  async boot() {
    const canvas = document.getElementById('gl');
    try { this.r = new THREE.WebGLRenderer({ canvas, antialias: this.s.quality === 'clear', powerPreference: 'high-performance', stencil: false }); } catch (e) { return window.__fail('这台设备打不开 3D', '浏览器的 3D（WebGL）没开，或者不支持。换新版 Safari 或 Chrome 再试。'); }
    const r = this.r; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.info.autoReset = true; setAnisotropy(Math.min(8, r.capabilities.getMaxAnisotropy()));
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.save(); window.__fail('3D 画面断了', '显存可能不够。点重试；还不行，在“更多”里选“流畅”。'); });
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(65, 1, .06, 400); this.cam.rotation.order = 'YXZ';
    this.input = new Input(canvas, { key: (c, e) => this.key(c, e), look: (x, y, lock) => this.look(x, y, lock), tap: (x, y, mouse, locked) => this.tap(x, y, mouse, locked), zoom: k => this.zoom(k), pan: (x, y) => this.pan(x, y), lock: () => { this.need = 2; }, touch: () => this.hud && this.hud.touchMode(true) });
    this.tape = { on: false }; this.hud = new Hud(this); this.input.bindStick(document.getElementById('stick')); this.input.bindFly(document.getElementById('fly'));
    this.backdrop = new THREE.Color('#33424e');
    addEventListener('resize', () => this.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); this.last = 0; this.need = 2; }); addEventListener('pagehide', () => this.save());
    await this.data();
  }

  /** 先读目录、场地、八套外面。读不到就给重试 */
  async data() {
    const show = s => this.s.mode === 'start' ? this.hud.bootProgress(s) : this.hud.loading(s.count ? this.loadText || '正在打开' : '', s); progress.listeners.add(show);
    try {
      this.index = normIndex(await readJson('./data/index.json')); this.world = new World(this.scene, this.index); this.sky = new Sky(this.scene, this.r, this.index.sun);
      this.hud.start(this.index.units); this.walker = new Walker(this.scene); if (this.index.lamps.length) this.glow = new Glow(this.scene, this.index.lamps); this.tape = new Tape(this.scene, document.getElementById('tag'));
      this.hud.mode(false); this.resize(); this.light(); window.__booted = true; this.loop();
      readJson('./img/list.json').then(l => this.hud.pictures(Array.isArray(l) ? l : []), () => this.hud.pictures([]));
      const nav = readBin('./data/nav.bin', this.index.nav.size).then(b => { this.nav = new Nav(parseNav(b, this.index)); this.body = new Body(this.nav, this.world.doors); }); nav.catch(() => {});
      await this.world.load('SITE', 'site'); this.flood = new FloodLayer(this);
      if (this.saved) { await nav; await this.resume(); }
      for (const u of this.index.units) await Promise.all([this.world.load(u.id, 'ext'), this.world.load(u.id, 'door')]);
      await nav; if (this.s.unit && !this.saved) { const b = document.getElementById('cont'); b.hidden = false; b.textContent = `接着上次：${this.s.unit}`; } this.ready = true; if (this.s.rain) this.light(); this.touched();
    } catch (e) { console.error(e); this.fail(e); }
  }
  fail(e) { window.__fail('有文件没读到', `${e && e.message || e}。检查网络，再点重试。`); }

  /* ---------- 进出一套 ---------- */
  unitInfo(u = this.s.unit) { return this.index.units.find(x => x.id === u); }
  async enterUnit(u, keep) {
    const s = this.s; if (!this.body) { this.hud.toast('正在读走路用的数据，等几秒'); this.want = u; try { await this.waitFor(() => this.body); } catch { return; } if (this.want !== u) return; }
    const U_ = this.unitInfo(u); s.unit = u; s.mode = 'play'; this.hud.mode(true); this.hud.sheet(null); this.hud.maps.clear(); if (!keep) { if (s.view === 'fly' || s.view === 'doll') s.view = 'first'; this.place(U_.front.pos, U_.front.yaw); s.pitch = 0; } this.resetDoll(); this.loadText = '正在打开 ' + u; this.world.see = s.see; this.views(); this.extra(); this.hud.sync(); this.input.lock();
    try { await this.world.enter(u); if (keep !== 'no') this.world.doors.all(s.allOpen, u); this.where(); this.touched(3); } catch (e) { console.error(e); this.fail(e); }
  }
  waitFor(f) { return new Promise((ok, no) => { const t0 = performance.now(), k = setInterval(() => { if (f()) { clearInterval(k); ok(); } else if (performance.now() - t0 > 60000) { clearInterval(k); no(); } }, 100); }); }
  async resume() { const s = this.s; if (!this.unitInfo()) return; await this.waitFor(() => this.body); this.body.put(s.x, s.y, s.z); await this.enterUnit(s.unit, true); }
  place(p, yaw) { const q = this.body.put(p[0], p[1], p[2]); if (yaw !== undefined && yaw !== null) this.s.yaw = yaw; this.s.fly = null; this.touched(3); return q; }
  goRoom(i) { const r = this.index.rooms[i], s = this.s; if (s.view === 'fly') this.setView('first'); if (r.unit !== s.unit) this.enterUnit(r.unit).then(() => this.place(r.pos, r.yaw)); else this.place(r.pos, r.yaw); this.where(); }
  goLevel(i) { const l = this.unitInfo().levels[i], s = this.s; if (s.view === 'doll') { s.dollH = clamp(l.y + 1.4, ...this.dollRange()); this.setTop(); this.hud.sheet('view'); this.level = i; return; } const p = this.nav.nearest(this.body.x, this.body.z, l.y, 1.2, .3), r = this.index.rooms.find(q => q.unit === s.unit && q.lv === i); if (p && this.insideUnit(p)) this.place([p.x, p.y, p.z]); else if (r) this.place(r.pos, r.yaw); this.where(); }
  insideUnit(p) { const b = this.unitInfo().bbox; return p.x > b[0] && p.x < b[3] && p.z > b[2] && p.z < b[5]; }
  toStart() { this.save(); this.s.mode = 'start'; this.input.unlock(); this.tape.toggle(false); this.hud.card(null); this.hud.sheet(null); this.hud.mode(false); this.setSee('none'); this.s.lens = this.s.cut = false; this.extra(); this.world.leave(); this.views(); const b = document.getElementById('cont'); b.hidden = false; b.textContent = `接着上次：${this.s.unit}`; }

  /* ---------- 视角 ---------- */
  setView(v) {
    const s = this.s; if (s.view === v) return; if (v === 'fly') { s.fly = [this.cam.position.x, this.cam.position.y, this.cam.position.z]; if (s.view === 'doll') { s.pitch = -.5; s.yaw = s.doll.yaw; } }
    s.view = v; if (v === 'first' || v === 'third') { s.pitch = clamp(s.pitch, -1.3, 1.3); if (s.fov > 90 && v === 'third') s.fov = 75; } if (v === 'doll') { this.resetDoll(); this.input.unlock(); this.tape.toggle(false); } this.views(); this.hud.sheet(v === 'doll' ? 'view' : null); this.hud.toast({ first: '第一人称', third: '第三人称', fly: this.input.touch ? '无人机：穿墙，右边按钮升降' : '无人机：能穿墙，E 升 Q 降', doll: '俯视剖开：拖动转，滚轮远近，滑块换高度' }[v]); this.touched(3);
  }
  resetDoll() { const b = this.unitInfo().bbox, s = this.s, l = this.unitInfo().levels[this.level || 0] || this.unitInfo().levels[0]; s.dollH = l.y + 1.4; this.dollC = new THREE.Vector3((b[0] + b[3]) / 2, l.y + .5, (b[2] + b[5]) / 2); s.doll = { yaw: .35, pitch: .98, dist: Math.max(b[3] - b[0], b[5] - b[2]) * (innerWidth < innerHeight ? 2.1 : 1.35) }; }
  dollRange() { const u = this.unitInfo(); return [+(u.levels[0].y + .1).toFixed(2), +(u.bbox[4] + .1).toFixed(2)]; }
  dollText() { const u = this.unitInfo(); if (!u || this.s.dollH === null) return ''; let l = u.levels[0]; for (const q of u.levels) if (this.s.dollH >= q.y) l = q; return `${l.label} ${(this.s.dollH - l.y).toFixed(2)} m`; }
  setTop() { U.uTopY.value = this.s.mode === 'play' && this.s.view === 'doll' ? this.s.dollH : 1e6; this.shadowForce = true; this.touched(2); }
  views() { this.setTop(); this.walker.root.visible = this.s.mode === 'play' && this.s.view === 'third'; const doll = this.s.mode === 'play' && this.s.view === 'doll'; for (const L of this.world.layers.values()) L.root.userData.off = false; this.world.solo = doll ? this.s.unit : null; this.world.apply(); this.hud.sync(); this.shadowForce = true; this.touched(3); }

  /* ---------- 透视、透视镜、剖切 ---------- */
  async setSee(k) { const s = this.s; s.see = k; if (this.hud.open === 'xray') this.hud.sheet(null); if (k !== 'none' && s.lens) s.lens = false; this.world.see = k; await this.fetchLayers(k === 'none' ? '' : '正在打开 ' + SEE.find(q => q[0] === k)[1].replace(/^看/, '')); }
  async toggleExtra(x) { const s = this.s; s[x] = !s[x]; if (x === 'lens' && s.lens) { s.see = this.world.see = 'none'; if (s.view === 'doll') this.setView('first'); } this.extra(); this.hud.sheet(s[x] ? 'extra' : this.hud.open === 'extra' && !s.lens && !s.cut ? null : this.hud.open); await this.fetchLayers('正在打开墙里面的东西'); }
  extra() { const s = this.s, inner = new Set(); if (s.lens || s.cut) { ['frame', 'steel', 'plumb', 'elec'].forEach(x => inner.add(x)); if (s.lensInsul) inner.add('insul'); } this.world.inner = inner; }
  async fetchLayers(text) {
    const w = this.world; w.apply(); this.hud.sync(); this.backdropOn = this.s.see !== 'none'; this.touched(3); if (!w.focus) return; const miss = w.missing();
    if (miss.length) { this.loadText = text; try { await Promise.all(miss.map(q => w.load(...q))); } catch (e) { console.error(e); this.fail(e); } } w.apply(); this.touched(3);
  }
  lensPx() { return Math.min(innerWidth, innerHeight) * this.s.lensR; }

  /* ---------- 光 ---------- */
  lightsOn() { return this.s.lights === null ? this.sky && this.sky.el < 3 : this.s.lights; }
  light() {
    const s = this.s; this.sky.set(s.hour, s.rain); const on = this.lightsOn(), day = this.sky.dayness; U.uSky.value.copy(this.sky.ambient); { const a = this.sky.ambient, l = a.r * .3 + a.g * .59 + a.b * .11; U.uSkyIn.value.copy(a).lerp(new THREE.Color(l * 1.03, l, l * .95), .8).multiplyScalar(1.25); } U.uLamp.value.setRGB(1, .80, .56).multiplyScalar(on ? .95 - .6 * day : 0); U.uWet.value = s.rain ? 1 : 0;
    if (s.rain && !this.rain && this.ready) this.rain = new Rain(this.scene, this.world.roofMap(), this.input.touch ? 2600 : 6000); this.sky.updateEnv(); this.shadowForce = true; this.touched(3);
  }
  sunText() { const { el, az } = sunAt(this.index.sun, this.s.hour); return (el > -.5 ? `太阳在${DIR[Math.round(az / 45) % 8]}边，高 ${Math.round(el)}°。` : '太阳下山了。') + `按 Ringwood ${this.index.sun.label}算。`; }

  /* ---------- 按钮 ---------- */
  slider(k, v) { const s = this.s; s[k] = v; if (k === 'hour') this.light(); if (k === 'dollH') this.setTop(); this.hud.lens(); this.touched(2); }
  act(d) {
    const s = this.s; if (d === 'fovEye') s.fov = 65; else if (d === 'fovWide') s.fov = 90; else if (d === 'lights') { s.lights = !this.lightsOn(); this.light(); } else if (d === 'rain') { s.rain = !s.rain; this.light(); } else if (d === 'doors') this.allDoors(); else if (d === 'gallery') this.hud.gallery(true); else if (d === 'home') return this.toStart();
    else if (d === 'insul') { s.lensInsul = !s.lensInsul; this.extra(); this.fetchLayers('正在打开保温'); } else if (d === 'smooth' || d === 'clear') { s.quality = d; this.scale = 1; this.resize(); this.shadowForce = true; this.hud.toast(d === 'smooth' ? '流畅' : '清晰'); }
    for (const e of document.querySelectorAll('[data-r=fov]')) e.value = s.fov; this.hud.outs(); this.hud.sync(); this.touched(3);
  }
  allDoors() { this.s.allOpen = !this.s.allOpen; this.world.doors.all(this.s.allOpen, this.s.unit); this.hud.sync(); this.hud.toast(this.s.allOpen ? '全部打开了' : '全部关上了'); this.touched(); }
  useDoor() { const d = this.near; if (!d) return; const open = this.world.doors.toggle(d); if (open && d.stopped_by && d.free_deg < 85) this.hud.toast(`注意：模型里这扇门开到 ${d.free_deg}° 就碰到${(d.stopped_by.match(/[\u4e00-\u9fff]+.*$/) || [d.stopped_by])[0]}`, 4000); this.touched(); }
  toggleTape() { this.tape.toggle(); if (this.tape.on) { this.hud.sheet(null); this.hud.card(null); if (this.s.view === 'doll') this.setView('first'); this.hud.toast(this.input.touch ? '点两个地方，量中间多长' : '对准一点按一下，再对准另一点按一下', 3200); } this.hud.sync(); this.touched(2); }
  key(c) {
    if (this.s.mode !== 'play' || !document.getElementById('gal').hidden) return; const V = { Digit1: 'first', Digit2: 'third', Digit3: 'fly', Digit4: 'doll' }, X = { Digit5: 'none', Digit6: 'frame', Digit7: 'steel', Digit8: 'plumb', Digit9: 'elec', Digit0: 'insul', Minus: 'all' };
    if (V[c]) this.setView(V[c]); else if (X[c]) this.setSee(X[c]); else if (c === 'KeyL') this.toggleExtra('lens'); else if (c === 'KeyC') this.toggleExtra('cut'); else if (c === 'KeyE' && this.s.view !== 'fly') this.useDoor(); else if (c === 'KeyF') this.inspect(); else if (c === 'KeyB') this.toggleTape(); else if (c === 'KeyO') this.allDoors(); else if (c === 'KeyM') this.hud.sheet(this.hud.open === 'room' ? null : 'room'); else if (c === 'Escape') { this.hud.sheet(null); this.hud.card(null); } this.touched();
  }

  /* ---------- 看、点 ---------- */
  look(dx, dy) { const s = this.s; if (s.mode === 'start') { this.orbit -= dx * .5; this.touched(); return; } if (s.view === 'doll') { s.doll.yaw -= dx * 1.3; s.doll.pitch = clamp(s.doll.pitch + dy * 1.1, .15, 1.55); } else { const k = this.cam.fov / 65; s.yaw -= dx * k; s.pitch = clamp(s.pitch - dy * k, -1.5, 1.5); } this.touched(); }
  zoom(k) { const s = this.s; if (s.mode !== 'play') return; if (s.view === 'doll') s.doll.dist = clamp(s.doll.dist * k, 4, 60); else if (s.view === 'third') this.boom = clamp((this.boom || 2.8) * k, 1.2, 6); else s.fov = Math.round(clamp(s.fov * (1 + (k - 1) * .6), 40, 100)); const e = document.querySelector('[data-r=fov]'); if (e) { e.value = s.fov; this.hud.outs(); } this.touched(); }
  pan(dx, dy) { const s = this.s; if (s.view !== 'doll' || !this.dollC) return; const k = s.doll.dist * .0016, c = Math.cos(s.doll.yaw), q = Math.sin(s.doll.yaw); this.dollC.x -= (dx * c + dy * q) * k; this.dollC.z -= (-dx * q + dy * c) * k; this.touched(); }
  ray(x, y) { const v = new THREE.Vector3(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, .5).unproject(this.cam), o = this.cam.getWorldPosition(new THREE.Vector3()); return [o, v.sub(o).normalize()]; }
  aim(x = innerWidth / 2, y = innerHeight / 2) {
    const [o, d] = this.ray(x, y), s = this.s, opt = { glass: true }; if (s.see !== 'none') { opt.only = this.world.need(); if (this.world.wantUnder()) opt.only.add('under'); }
    else if (s.lens && Math.hypot(x - innerWidth / 2, y - innerHeight / 2) < this.lensPx()) opt.shellNear = this.lensDepth;
    if (this.s.view === 'third') opt.near = (this.boomNow || 2) * .9; return this.world.cast(o, d, opt);
  }
  tap(x, y, mouse, locked) {
    if (this.s.mode !== 'play') return; if (this.hud.open) { this.hud.sheet(null); if (!locked && !this.tape.on) return; } if (mouse && !locked && !this.tape.on && this.s.view !== 'doll' && this.input.lock()) return; if (this.tape.on) { const h = this.aim(locked ? undefined : x, locked ? undefined : y); if (h) this.tape.add(h.point); else this.hud.toast('这里没有东西，换个地方点'); this.touched(3); return; }
    if (!mouse && this.near) { const h = this.aim(x, y); if (h && h.node && h.node.door && this.world.doors.mates(this.near).includes(h.node.door)) return this.useDoor(); } this.inspect(x, y);
  }
  async inspect(x, y) {
    const h = this.aim(x, y); if (!h) return this.hud.toast('没对准东西'); const u = h.L.unit, i = this.world.memberOf(h);
    if (!this.names.has(u)) this.names.set(u, readBin(`./data/${this.index.file['names_' + u]}`, this.index.files['names_' + u]).then(b => normNames(JSON.parse(new TextDecoder().decode(b)))).catch(() => { this.names.delete(u); return null; })); this.loadText = '正在读构件资料'; const N = await this.names.get(u); if (!N) return this.hud.toast('构件资料没读到，再点一次'); const n = h.L.d.member(N, i); if (!n) return this.hud.toast('这块没有资料');
    const st = (n.src.match(/^\[([^\]]+)\]\s*/) || [])[1], src = n.src.replace(/^\[[^\]]+\]\s*/, '').split(' | '), mat = this.index.mats[h.mat].name, zh = mat.replace(/[A-Za-z][\w .&+-]*$/, '').trim() || mat, rows = [['材料', zh], ['尺寸依据', src[0] || '框架模型'], ['状态', STATUS[st] || (h.L.name === 'frame' || h.L.name === 'steel' ? '按框架模型' : '没写')]]; if (src[1]) rows.push(['说明', src.slice(1).join('；')]); const F = this.index.faults.filter(f => f.member === h.L.d.memberId(i)); if (F.length) rows.push(['注意', [...new Set(F.map(f => (f.kind.match(/[\u4e00-\u9fff].*$/) || [f.kind])[0]))].join('；')]); rows.push(['在哪', `${u === 'SITE' ? '场地' : u} ${LAYER_NAME[h.L.name]}`]); this.lastCard = { name: n.name, rows, mat: this.index.mats[h.mat] }; this.hud.card(this.lastCard);
  }

  /* ---------- 每一帧 ---------- */
  touched(n = 1) { this.need = Math.max(this.need, n); }
  resize() { const w = innerWidth, h = innerHeight, cap = this.s.quality === 'smooth' ? (this.input.touch ? 1.25 : 1) : this.input.touch ? 1.6 : 2; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, cap) * this.scale); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.off = null; this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); this.hud.lens(); this.touched(2); }
  adapt(dt) { if (dt > .2) return; this.ms += (dt * 1000 - this.ms) * .05; if (++this.fc < 45) return; const old = this.scale, lo = this.s.quality === 'smooth' ? .55 : .6; if (this.ms > 24) this.scale = Math.max(lo, this.scale - .1); else if (this.ms < 17.6 && this.scale < 1) this.scale = Math.min(1, this.scale + .05); this.fc = 0; if (old !== this.scale) this.resize(); }
  loop() { this.fc = 0; const f = t => { requestAnimationFrame(f); if (this.paused) return; const dt = this.last ? Math.min(.25, (t - this.last) / 1000) : .016; this.last = t; try { this.frame(dt); } catch (e) { if (!this.bad) { this.bad = true; console.error(e); window.__fail('画面出错了', '点重试再打开。（' + e.message + '）'); } } }; requestAnimationFrame(f); }
  frame(dt) {
    const s = this.s, moving = this.step(Math.min(dt, .1)); let live = moving || this.world.dirty; if (s.mode === 'start' && !calm.matches && document.getElementById('gal').hidden) { this.orbit += dt * .035; live = true; } if (s.rain) live = true;
    if (live) this.need = Math.max(this.need, 2); if (this.need <= 0) return; this.need--; this.world.dirty = false; this.render(dt); if (live) this.adapt(dt);
  }
  /** 走路、门、镜头。返回这一帧有没有动 */
  step(dt) {
    let mv = this.world.doors.update(dt, calm.matches); if (mv) this.shadowForce = true; const s = this.s; if (s.mode !== 'play' || !this.body) { this.camera(0, dt); return mv; } const a = this.input.axes(), b = this.body, f = [-Math.sin(s.yaw), -Math.cos(s.yaw)], r = [Math.cos(s.yaw), -Math.sin(s.yaw)], sp = a.run ? RUN : WALK; let walked = 0;
    if (s.view === 'fly') { const k = sp * 1.8 * dt, c = Math.cos(s.pitch), p = s.fly || (s.fly = [b.x, b.y + EYE, b.z]); p[0] += (f[0] * c * a.y + r[0] * a.x) * k; p[1] += (Math.sin(s.pitch) * a.y + a.up) * k; p[2] += (f[1] * c * a.y + r[1] * a.x) * k; p[1] = clamp(p[1], this.index.bounds[1] - 3, 60); if (a.x || a.y || a.up) mv = true; }
    else if (s.view === 'doll') { if (a.x || a.y) { this.pan(-a.x * 520 * dt, a.y * 520 * dt); mv = true; } }
    else if (a.x || a.y) { const k = sp * dt; walked = b.move((f[0] * a.y + r[0] * a.x) * k, (f[1] * a.y + r[1] * a.x) * k); mv = true; }
    b.settle(dt); if (Math.abs(b.y - b.eyeY) > .001) mv = true; this.camera(walked, dt); if (this.tape.on && this.tape.a && !this.tape.b && (this.input.locked || !this.input.touch) && mv | this.need) { const h = this.aim(); this.tape.live = h ? h.point : null; } return mv;
  }
  camera(walked, dt) {
    const s = this.s, c = this.cam, b = this.body; let fov = s.fov;
    if (s.mode !== 'play' || !b) { const B = this.index.bounds, cx = (B[0] + B[3]) / 2, cz = (B[2] + B[5]) / 2, tall = innerWidth < innerHeight, R = (B[3] - B[0]) * (tall ? 1.55 : .95), a = this.orbit; c.position.set(cx + Math.sin(a) * R, tall ? 36 : 25, cz + Math.cos(a) * R * .85); c.lookAt(cx, tall ? -6 : -1, cz); fov = 42; }
    else if (s.view === 'doll') { const d = s.doll, p = this.dollC; c.position.set(p.x + Math.sin(d.yaw) * Math.cos(d.pitch) * d.dist, p.y + Math.sin(d.pitch) * d.dist, p.z + Math.cos(d.yaw) * Math.cos(d.pitch) * d.dist); c.lookAt(p); fov = 45; }
    else if (s.view === 'fly') { c.position.set(...s.fly); c.rotation.set(s.pitch, s.yaw, 0); }
    else {
      c.rotation.set(s.pitch, s.yaw, 0); const ey = b.eyeY + EYE;
      if (s.view === 'first') c.position.set(b.x, ey, b.z);
      else { const o = new THREE.Vector3(b.x, ey - .05, b.z), back = new THREE.Vector3(.28, .12, this.boom || 2.8).applyEuler(c.rotation), L = back.length(), d = back.divideScalar(L); const h = this.world.cast(o, d, { far: L + .25, glass: true, only: new Set(['int', 'ext', 'door', 'site']) }); let t = h ? Math.max(.25, h.dist - .22) : L; this.boomNow = this.boomNow && t > this.boomNow ? Math.min(t, this.boomNow + dt * 4) : t; c.position.copy(o).addScaledVector(d, this.boomNow); this.walker.root.visible = this.boomNow > .55; }
      if (this.walker.root.visible) { if (this.walker.set(b.x, b.eyeY, b.z, s.yaw, walked, dt)) this.touched(2); this.shadowWalk = walked > 0 && (!this.input.touch || (this.tick = (this.tick || 0) + 1) % 4 === 0); }
    }
    // 有小板挡着时，把画面中心让开一点
    const doll = s.mode === 'play' && s.view === 'doll', wide = s.mode !== 'play' && innerWidth > 820, off = doll ? Math.round(innerHeight * .1) : wide ? -Math.round(innerWidth * .11) : 0; if (off !== this.off) { this.off = off; if (off) c.setViewOffset(innerWidth, innerHeight, wide ? off : 0, wide ? 0 : off, innerWidth, innerHeight); else c.clearViewOffset(); }
    if (Math.abs(c.fov - fov) > .01) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  where() {
    if (this.s.mode !== 'play') return; const s = this.s, u = this.unitInfo(), p = s.view === 'fly' && s.fly ? { x: s.fly[0], y: s.fly[1] - EYE, z: s.fly[2] } : this.body; let lv = 0; u.levels.forEach((l, i) => { if (p.y >= l.y - .5) lv = i; }); if (s.view === 'doll') { u.levels.forEach((l, i) => { if (s.dollH >= l.y) lv = i; }); }
    this.level = lv; const r = this.roomAt(p, lv); this.room = r; this.hud.where(s.unit, r || this.insideUnit(p) ? u.levels[lv].label : '场地', r ? r.label : ''); this.hud.levels(u, lv); this.hud.minimap(u, lv, p.x, p.z, s.view === 'doll' ? s.doll.yaw : s.yaw);
    // 走到别家门口，就换成那一家
    if (!this.world.busy.size && s.view !== 'doll') { const o = this.index.units.find(q => q.id !== s.unit && p.x > q.bbox[0] && p.x < q.bbox[3] && p.z > q.bbox[2] && p.z < q.bbox[5]); if (o && !this.insideUnit(p)) { s.unit = o.id; this.loadText = '正在打开 ' + o.id; this.hud.maps.clear(); this.world.enter(o.id).then(() => this.touched(3), e => this.fail(e)); } }
  }
  /** 开敞的大间里有好几个名字，取离得最近的 */
  roomAt(p, lv) { let best = null, near = 0; for (const r of this.index.rooms) { if (r.unit !== this.s.unit || r.lv !== lv || !r.poly) continue; let c = false; for (let i = 0, j = r.poly.length - 1; i < r.poly.length; j = i++) { const [xi, zi] = r.poly[i], [xj, zj] = r.poly[j]; if ((zi > p.z) !== (zj > p.z) && p.x < (xj - xi) * (p.z - zi) / (zj - zi) + xi) c = !c; } const d = Math.hypot(r.pos[0] - p.x, r.pos[2] - p.z); if (c && (!best || r.area < best.area || r.area === best.area && d < near)) { best = r; near = d; } } return best; }
  render(dt = 0) {
    const s = this.s, c = this.cam, play = s.mode === 'play'; if (play) { if (!this.wt || performance.now() - this.wt > 90 || this.paused) { this.wt = performance.now(); this.where(); this.near = s.view === 'doll' || s.view === 'fly' ? null : this.world.doors.near(this.body.x, this.body.y, this.body.z, -Math.sin(s.yaw), -Math.cos(s.yaw)); this.hud.door(this.near); } }
    const f = c.getWorldDirection(this.tmp), db = this.r.getDrawingBufferSize(new THREE.Vector2());
    if (play && s.lens && s.view !== 'doll') { const h = this.world.cast(c.position, f, { far: 30, near: s.view === 'third' ? (this.boomNow || 2) * .9 : .05, only: new Set(['int', 'ext', 'door', 'site']), glass: true }); this.lensDepth = (h ? h.dist : 4) + s.lensD; U.uLens.value.set(db.x / 2, db.y / 2, this.lensPx() * db.y / innerHeight, this.lensDepth); } else U.uLens.value.set(0, 0, 0, 0);
    if (play && s.cut && s.view !== 'doll') { const l = Math.hypot(f.x, f.z) || 1, nx = f.x / l, nz = f.z / l, base = s.view === 'third' ? this.boomNow || 0 : 0; U.uCut.value.set(nx, 0, nz, nx * c.position.x + nz * c.position.z + s.cutD + base); } else U.uCut.value.set(0, 0, 0, -1e6);
    const near = play && (s.view === 'first' || s.view === 'third'), xray = play && s.see !== 'none', focus = near ? c.position : play && s.view === 'doll' ? this.dollC : play ? c.position : this.tmp2 || (this.tmp2 = new THREE.Vector3((this.index.bounds[0] + this.index.bounds[3]) / 2, 2, (this.index.bounds[2] + this.index.bounds[5]) / 2));
    const size = this.s.quality === 'smooth' ? 1024 : 2048; if (!xray) { this.sky.updateShadow(focus, near ? 13 : play && s.view === 'doll' ? 16 : 34, size, this.shadowForce || this.shadowWalk); this.shadowForce = this.shadowWalk = false; }
    U.uGhost.value = play && s.view === 'doll' ? .45 : play && s.view === 'fly' && !this.insideUnit({ x: c.position.x, z: c.position.z }) ? .6 : 1; this.sky.dome.visible = !xray; this.scene.background = xray ? this.backdrop : null; U.uLift.value = play && s.view === 'doll' ? .45 : 0; if (this.rain) { this.rain.mesh.visible = s.rain && !xray; this.rain.u.uT.value += dt; this.rain.u.uC.value.copy(c.position); }
    if (this.glow) { const on = this.lightsOn() && !xray; this.glow.mesh.visible = on; this.glow.k.value = .55 - .4 * this.sky.dayness; this.glow.h.value = db.y; }
    if (this.tape.on) this.tape.update(c, innerWidth, innerHeight); this.r.render(this.scene, c); if (this.flood) this.flood.tick();
  }
  state() { const s = this.s, b = this.body; if (b && s.mode === 'play') { s.x = b.x; s.y = b.y; s.z = b.z; } return { s: JSON.parse(JSON.stringify(s)) }; }
  save() { try { const { mode, ...s } = this.state().s; localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 存不了就算了 */ } }
}

function start(saved) {
  const app = new App(saved); window.claude?.hot?.snapshot?.(() => app.state());
  /** 测试用：不靠鼠标键盘也能走 */
  window.__game = {
    app, get ready() { return !!app.ready; }, get busy() { return progress.jobs.size; },
    async teleport(unit, room) { if (app.s.unit !== unit || app.s.mode !== 'play') await app.enterUnit(unit); if (room !== undefined) { const i = app.index.rooms.findIndex(r => r.unit === unit && (r.id === room || r.label === room)); if (i < 0) return null; const r = app.index.rooms[i]; app.place(r.pos, r.yaw); } return this.position(); },
    setView(v) { app.setView(v); }, setMode(m) { return app.setSee(m); }, extra(x, on) { if (!!app.s[x] !== on) return app.toggleExtra(x); }, set(k, v) { app.slider(k, v); if (k === 'rain' || k === 'lights') app.light(); },
    /** 朝 (dx,dz) 走 seconds 秒，走真的碰撞，不画 */
    walk(dx, dz, seconds, run) { const l = Math.hypot(dx, dz) || 1, v = run ? RUN : WALK; let far = 0; for (let t = 0; t < seconds; t += 1 / 60) { app.world.doors.update(1 / 60); far += app.body.move(dx / l * v / 60, dz / l * v / 60); app.body.settle(1 / 60); } return { ...this.position(), walked: far }; },
    look(yaw, pitch = 0) { app.s.yaw = yaw; app.s.pitch = pitch; }, position() { const b = app.body; app.where(); return { x: b.x, y: b.y, z: b.z, unit: app.s.unit, level: app.level, room: app.room && app.room.label }; },
    doors(open) { app.s.allOpen = !open; app.allDoors(); app.world.doors.update(9, true); }, renderOnce() { app.shadowForce = true; app.step(0); app.render(0); app.r.getContext().finish(); return app.r.info.render; }, pause(v = true) { app.paused = v; },
  };
  app.boot().catch(e => { console.error(e); window.__fail('打不开', e.message || String(e)); });
}
const hot = window.claude?.hot; if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
