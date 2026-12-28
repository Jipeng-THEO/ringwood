// 积水层：开关、面板、颜色、指着哪里看多深。默认关；没打开以前什么都不下载，也不画
import * as THREE from 'three';
import { U } from '../js/materials.js';
import { lang, onLang } from '../js/lang.js';
import { readGrid } from './solver.js';

const S = {
  zh: { title: '积水模拟', fold: '收起', unfold: '展开', close: '关掉积水层', p10: '小雨', p40: '大雨', p80: '暴雨', rain: '雨强', dur: '多久', min: '分钟', start: '开始', pause: '暂停', go: '继续', again: '再来一次', reset: '重置', total: '总降雨量', max: '最大积水深度', where: '在哪里', over: '超过 50 mm 面积', none: '还没有积水', top: '俯瞰全场', drains: '出水点最大排水量（估算）', how: '怎么算的', prog: (a, b) => `第 ${a} 分 / ${b} 分`, done: '算完了', loading: '正在打开积水层', fail: '积水层没打开，检查网络再点一次', dry: '没有积水', at: v => `积水 ${v} mm`, coarse: '这台设备算得慢，已换成 1 m 网格', hint: '指着地面，或者点一下，看那里多深。木平台上的斜纹 = 平台下面有水。', warn: '积水模拟为估算，未经工程师批准，不能作为排水设计依据', per: 'L/s' },
  en: { title: 'Ponding', fold: 'Fold', unfold: 'Open', close: 'Turn ponding off', p10: 'Light', p40: 'Heavy', p80: 'Storm', rain: 'Rain', dur: 'Time', min: 'min', start: 'Start', pause: 'Pause', go: 'Carry on', again: 'Run again', reset: 'Reset', total: 'Total rainfall', max: 'Deepest water', where: 'Where', over: 'Area over 50 mm', none: 'No ponding yet', top: 'View from above', drains: 'Drain capacity (estimates)', how: 'How it is worked out', prog: (a, b) => `Minute ${a} of ${b}`, done: 'Finished', loading: 'Opening the ponding layer', fail: 'The ponding layer did not load. Check the connection and try again', dry: 'No water here', at: v => `Water ${v} mm`, coarse: 'This device is slow, so it now uses a 1 m grid', hint: 'Point at the ground, or tap it, to read the depth there. Stripes on a deck mean water under it.', warn: 'Ponding is an estimate, not approved by an engineer, and not a basis for drainage design', per: 'L/s' },
};
const how = (d, c) => lang === 'en'
  ? [`Ground levels come from the house12 model, on a ${d} m grid. Houses block water.`, 'Greenwood Ave has no surveyed levels. They are interpolated between the two crossings, so the street is left out of the figures above.', 'Roof water drops on the ground at each downpipe. In the model those downpipes run to tanks through sealed pipes, so this is on the high side.', `Soakage, estimated (mm/h): ${Object.values(c).map(q => `${q.en.toLowerCase()} ${q.infil}`).join(', ')}.`, 'Each drain is taken as one DN100 pipe at 1:100, about 6.1 L/s, with half the grate blocked. Pipes backing up is not modelled. Pits 8 and 13 have solid lids and take no surface water.', 'Boundary fences are taken as watertight. The 0.3 m strip behind the north wall is narrower than the grid and is left out of the figures.', 'Method adapted from HydroSim Web (MIT licence).']
  : [`地面标高取自 house12 模型，网格 ${d} m。房子挡水。`, 'Greenwood Ave 没有测量标高，按两个路口插值，所以上面的数字不算街道。', '屋面水按落水管位置落到地面。模型里落水管其实接密封管进水箱，所以结果偏大。', `渗透率是估算（mm/h）：${Object.values(c).map(q => `${q.zh} ${q.infil}`).join('，')}。`, '每个出水点按一根 DN100 管、坡度 1:100 估算，约 6.1 L/s，箅子按堵一半算。没有算管子倒灌。8 号井和 13 号井是实心盖，不进地面水。', '地界围栏当作不透水。北墙背后 0.3 m 宽的窄条比网格还窄，不算进数字。', '算法改自 HydroSim Web（MIT 协议）。'];

const CSS = `
#flood{position:fixed;left:calc(12px + var(--sal));top:calc(112px + var(--sat));width:286px;max-height:calc(100vh - 220px);overflow:auto;overscroll-behavior:contain;padding:10px 12px 12px;font-size:14px;line-height:1.4;touch-action:pan-y}
#flood header{display:flex;align-items:center;gap:4px;margin:-4px -6px 4px 0} #flood h2{margin:0;font-size:16px;font-weight:700;flex:1}
#flood header button{min-width:40px;height:40px;padding:0 8px;display:grid;place-items:center;color:var(--soft);font-size:13px}
#flood .row{gap:8px} #flood .row>span:first-child{min-width:2.6em} #flood .row output{min-width:4.9em;font-size:14px}
#flood .run{display:grid;grid-template-columns:2fr 1fr;gap:6px;margin:4px 0 8px} #flood .run button{min-height:44px;border-radius:5px;font-weight:600;border:1px solid var(--line)} #flood .run .main{background:var(--ink);color:#fff;border-color:var(--ink)}
#flood dl{margin:8px 0 0;display:grid;grid-template-columns:1fr auto;gap:5px 10px} #flood dt{color:var(--soft)} #flood dd{margin:0;text-align:right;font:600 15px/1.4 var(--num);font-variant-numeric:tabular-nums}
#flood dd button{color:var(--blue);font:600 14px/1.35 inherit;text-decoration:underline;text-underline-offset:3px;text-align:right}
#flood .leg{height:10px;border-radius:2px;margin-top:10px;background:linear-gradient(90deg,#cfeeff,#7cc4f5 25%,#2f86d6 50%,#0f4aa0 75%,#082a63);box-shadow:inset 0 0 0 1px rgba(19,34,44,.25)} #flood .num{display:flex;justify-content:space-between;font:600 12px/1.6 var(--num);color:var(--soft)}
#flood details{border-top:1px solid var(--line);margin-top:8px} #flood summary{min-height:40px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;color:var(--soft)} #flood summary::after{content:"";width:7px;height:7px;margin-right:4px;border:solid currentColor;border-width:0 1.8px 1.8px 0;transform:rotate(45deg)} #flood details[open] summary::after{transform:rotate(225deg)} #flood details p{margin:0 0 7px;color:var(--soft);font-size:13px}
#flood .dr{display:grid;grid-template-columns:1fr 70px 26px;gap:4px 6px;align-items:center;font-size:13px} #flood .dr input{font:600 14px/1 var(--num);width:100%;height:34px;text-align:right;padding:0 6px;border:1px solid var(--line);border-radius:4px;background:#fff;color:var(--ink);-webkit-user-select:text;user-select:text}
#flood .warn{color:var(--red);font-size:12.5px;margin:8px 0 0} #flood .hint{color:var(--soft);font-size:13px;margin:8px 0 0} #flood .top{min-height:44px;width:100%;margin-top:8px;border:1px solid var(--line);border-radius:5px}
#flood.fold .body{display:none} #flood.fold dl{margin-top:0} #flood.fold .opt{display:none}
#depth{position:fixed;left:0;top:0;padding:4px 9px;font:700 16px/1.15 var(--num);background:#0f4aa0;color:#fff;border-radius:3px;box-shadow:0 0 0 1px #fff;pointer-events:none;white-space:nowrap;z-index:2}
@media(max-width:820px){#flood{left:calc(8px + var(--sal));top:calc(152px + var(--sat));width:min(286px,calc(100vw - 16px));max-height:calc(100vh - 425px);min-height:0} #flood.fold .warn{display:none}}
@media(max-height:500px){#flood{top:calc(108px + var(--sat));max-height:calc(100vh - 200px)}}`;

const RAMP = /* glsl */`
uniform sampler2D uD; uniform vec4 uB; uniform vec2 uN; varying vec3 vW;
vec3 ramp(float d){ float t=clamp(d/.2,0.,1.); vec3 a=vec3(.81,.93,1.),b=vec3(.49,.77,.96),c=vec3(.18,.53,.84),e=vec3(.06,.29,.63),f=vec3(.03,.16,.39); return t<.25?mix(a,b,t*4.):t<.5?mix(b,c,t*4.-1.):t<.75?mix(c,e,t*4.-2.):mix(e,f,t*4.-3.); }
// 双线性取深度；挡水的格不参加平均
vec2 water(vec2 xz){ vec2 g=(xz-uB.xy)/uB.z-.5, i=floor(g), f=g-i; float s=0.,h=0.,z=0.; for(int k=0;k<4;k++){ vec2 o=vec2(float(k-2*(k/2)),float(k/2)), c=i+o; if(c.x<0.||c.y<0.||c.x>=uN.x||c.y>=uN.y) continue; vec4 q=texelFetch(uD,ivec2(c),0); if(q.r<0.) continue; float w=(o.x>.5?f.x:1.-f.x)*(o.y>.5?f.y:1.-f.y)+1e-4; if(abs(q.g-vW.y)>.45) continue; s+=w; h+=q.r*w; z+=q.g*w; } return s>0.?vec2(h,z)/s:vec2(-1.,0.); }`;
const VERT = 'varying vec3 vW; varying float vY; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vY=abs(normal.y); gl_Position=projectionMatrix*viewMatrix*w; }';
const GROUND = /草地|路面|透水混凝土|土面|混凝土|地漏|防草布|透汽膜/;

export class FloodLayer {
  constructor(app) {
    this.app = app; this.on = false; this.state = 'idle'; this.rain = 40; this.end = 30; this.frame = null; this.qmax = {}; this.folded = false; this.root = new THREE.Group(); this.root.visible = false; app.scene.add(this.root);
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    this.el = document.createElement('section'); this.el.id = 'flood'; this.el.className = 'plate'; this.el.hidden = true; this.el.dataset.keep = ''; document.getElementById('hud').prepend(this.el);
    this.tag = document.createElement('div'); this.tag.id = 'depth'; this.tag.hidden = true; this.tag.dataset.keep = ''; document.getElementById('hud').append(this.tag);
    this.btn = document.getElementById('wet'); this.btn.onclick = () => this.toggle(); onLang(() => { if (this.data) { this.draw(); this.stats(); } });
    const c = document.getElementById('gl'); c.addEventListener('pointermove', e => { if (this.on && e.pointerType === 'mouse' && !e.buttons) this.at = [e.clientX, e.clientY]; }); c.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; this.at = null; if (!this.app.input.locked) this.tag.hidden = true; });
    c.addEventListener('pointerup', e => { if (!this.on || e.pointerType === 'mouse') return; const d = this.down; if (d && Math.hypot(d[0] - e.clientX, d[1] - e.clientY) < 9) { this.probe(e.clientX, e.clientY - 26, e.clientX, e.clientY); clearTimeout(this.tt); this.tt = setTimeout(() => { this.tag.hidden = true; }, 4500); } }); c.addEventListener('pointerdown', e => { this.down = [e.clientX, e.clientY]; if (e.pointerType !== 'mouse') this.tag.hidden = true; });
  }
  get L() { return S[lang === 'en' ? 'en' : 'zh']; }

  async toggle(v = !this.on) {
    if (this.wait) return; if (v && !this.data) { this.wait = true; this.app.hud.toast(this.L.loading, 6000); try { await this.open(); this.app.hud.toast(this.L.title, 700); } catch (e) { console.error(e); this.app.hud.toast(this.L.fail, 4000); return; } finally { this.wait = false; } }
    this.on = v; this.root.visible = v; this.el.hidden = !v; this.tag.hidden = true; this.btn.classList.toggle('on', v); this.btn.setAttribute('aria-pressed', v); if (v) { this.app.input.unlock(); this.app.hud.sheet(null); } else if (this.state === 'run') this.send('pause'); this.app.touched(3);
  }
  async open() {
    const r = await fetch('./data/flood.json'); if (!r.ok) throw new Error('flood.json ' + r.status); const data = await r.json(); for (const d of data.drains) this.qmax[d.id] = d.qmax;
    this.w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); this.w.onmessage = e => this.got(e.data); this.w.onerror = e => { console.error(e.message || e); this.app.hud.toast(this.L.fail, 4000); };
    const k = /[?&]grid=1\b/.test(location.search) ? 1 : undefined; this.data = data; this.k = k || 0; this.g = readGrid(data, this.k); this.build(); this.draw(); this.w.postMessage({ type: 'init', data, k, qmax: this.qmax }); this.push();
  }
  send(type, more) { this.w.postMessage({ type, ...more }); }
  push() { this.send('set', { rain: this.rain, end: this.end * 60 }); }

  /* ---------- 画面 ---------- */
  build() {
    const g = this.g; this.tex = new THREE.DataTexture(new Float32Array(g.nx * g.nz * 4), g.nx, g.nz, THREE.RGBAFormat, THREE.FloatType); this.fill(null);
    this.u = { uD: { value: this.tex }, uB: { value: new THREE.Vector4(g.x0, g.z0, g.d, 0) }, uN: { value: new THREE.Vector2(g.nx, g.nz) } };
    const cut = 'uniform vec4 uLens,uCut; uniform float uTopY;', drop = 'if(vW.y>uTopY||dot(uCut.xyz,vW)<uCut.w) discard; if(uLens.z>0.&&distance(gl_FragCoord.xy,uLens.xy)<uLens.z&&distance(vW,cameraPosition)<uLens.w) discard;';
    const mat = deck => new THREE.ShaderMaterial({ defines: deck ? { DECK: 1 } : {}, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { ...U, ...this.u }, vertexShader: VERT,
      fragmentShader: `${cut}${RAMP} varying float vY; void main(){ ${drop} if(vY<.35) discard; vec2 q=water(vW.xz); float a=smoothstep(.003,.012,q.x)*mix(.5,.9,clamp(q.x/.12,0.,1.)); if(a<.02) discard;
#ifdef DECK
 if(fract((vW.x+vW.z)*4.)>.5) discard;
#endif
 gl_FragColor=vec4(pow(ramp(q.x),vec3(2.2)),a);\n#include <colorspace_fragment>\n}` });
    // 现有场地模型的地面，原样再盖一层颜色，不动原来的材质
    const L = this.app.world.get('SITE', 'site'), mats = this.app.index.mats, cover = (re, m) => {
      const G = L.d.groups.filter(q => re.test(mats[q.mat].name)), idx = new Uint32Array(G.reduce((n, q) => n + q.count, 0)); let o = 0; for (const q of G) { idx.set(L.d.index.subarray(q.start, q.start + q.count), o); o += q.count; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', L.aPos); geo.setAttribute('normal', L.aNrm); geo.setIndex(new THREE.BufferAttribute(idx, 1)); const k = L.place(new THREE.Mesh(geo, m)); k.frustumCulled = false; k.renderOrder = 6; this.root.add(k); };
    cover(GROUND, mat(false)); cover(/木平台/, mat(true));
    // 街道：模型里没有，用估算标高画一片素色的面
    const f = this.data.grids[0], fg = readGrid(this.data, 0), zs = this.data.zones.findIndex(z => /^街道/.test(z[0])), P = [], I = [], id = new Map(), v = (i, j) => { const key = j * 1000 + i; if (id.has(key)) return id.get(key); let s = 0, n = 0; for (const [a, b] of [[i, j], [i - 1, j], [i, j - 1], [i - 1, j - 1]]) { const c = b * fg.nx + a; if (a >= 0 && b >= 0 && a < fg.nx && b < fg.nz && fg.code[c] === 0 && fg.zone[c] === zs) { s += fg.bed[c]; n++; } } const q = P.length / 3; P.push(fg.x0 + i * f.d, s / n - .015, fg.z0 + j * f.d); id.set(key, q); return q; };
    for (let j = 0; j < fg.nz; j++) for (let i = 0; i < fg.nx; i++) { const c = j * fg.nx + i; if (fg.code[c] || fg.zone[c] !== zs) continue; const a = v(i, j), b = v(i + 1, j), e = v(i, j + 1), h = v(i + 1, j + 1); I.push(a, e, b, b, e, h); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setIndex(I); sg.computeVertexNormals();
    this.street = new THREE.Mesh(sg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, ...this.u }, vertexShader: VERT, fragmentShader: `${cut} uniform vec3 uSky; ${RAMP} varying float vY; void main(){ ${drop} vec3 c=(vW.x>32.8?vec3(.23,.24,.25):vec3(.36,.38,.33))*(.25+.75*uSky); vec2 q=water(vW.xz); float a=smoothstep(.003,.012,q.x)*mix(.5,.9,clamp(q.x/.12,0.,1.)); gl_FragColor=vec4(mix(c,pow(ramp(q.x),vec3(2.2)),a),1.);\n#include <colorspace_fragment>\n}` })); this.root.add(this.street);
    // 最深的地方插一根黄杆
    const y = new THREE.MeshBasicMaterial({ color: '#ffcf33', toneMapped: false }); this.pin = new THREE.Group(); const rod = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.5, 8), y), ball = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), y); rod.position.y = .75; ball.position.y = 1.55; this.pin.add(rod, ball); this.pin.visible = false; this.root.add(this.pin);
  }
  fill(h) { const g = this.g, a = this.tex.image.data; for (let c = 0; c < g.nx * g.nz; c++) { a[c * 4] = g.code[c] ? -1 : h ? h[c] : 0; a[c * 4 + 1] = g.bed[c]; } this.tex.needsUpdate = true; }
  got(m) {
    if (m.type !== 'frame') return; if (m.k !== this.k) { this.k = m.k; this.g = readGrid(this.data, m.k); const old = this.tex, g = this.g; this.tex = new THREE.DataTexture(new Float32Array(g.nx * g.nz * 4), g.nx, g.nz, THREE.RGBAFormat, THREE.FloatType); old.dispose(); this.u.uD.value = this.tex; this.u.uB.value.set(g.x0, g.z0, g.d, 0); this.u.uN.value.set(g.nx, g.nz); this.app.hud.toast(this.L.coarse, 3500); this.draw(); }
    this.frame = m; this.state = m.state; this.fill(m.h); this.pin.visible = !!m.max && m.max.h > .02; if (m.max) this.pin.position.set(m.max.x, m.max.y, m.max.z); this.stats(); this.fresh = true; if (this.on) this.app.touched(1);
  }
  /** 每一帧由主程序叫一次。锁住鼠标时看准星，没锁时看鼠标 */
  tick() {
    if (!this.on || this.app.s.mode !== 'play' || this.app.input.touch) return; const lock = this.app.input.locked, p = lock ? [innerWidth / 2, innerHeight / 2] : this.at; if (!p) { this.tag.hidden = true; return; } const now = performance.now(); if (now - (this.pt || 0) < 90) return; const c = this.app.cam.matrixWorld.elements, key = p.join() + [c[8], c[9], c[10], c[12], c[13], c[14]].map(v => v.toFixed(3)).join(); if (key === this.pk && !this.fresh) return; this.pk = key; this.fresh = false; this.pt = now; this.probe(p[0] + (lock ? 0 : 0), p[1] - 22, p[0], p[1]);
  }
  /** 屏幕上一点对应的积水深度（米）；没点到地面 = null */
  depthAt(x, y) {
    const [o, d] = this.app.ray(x, y), h = this.app.world.cast(o, d, { far: 120, glass: true, near: this.app.s.view === 'third' ? (this.app.boomNow || 2) * .9 : .01, only: new Set(['site', 'ext', 'int', 'door']) }); let p = h && h.point;
    const r = new THREE.Raycaster(o, d, .01, h ? h.dist : 120).intersectObject(this.street, false)[0]; if (r) p = r.point; else if (!h || h.L.name !== 'site') return null; return this.depthXZ(p.x, p.z, p.y);
  }
  depthXZ(x, z, y) { const g = this.g, i = Math.floor((x - g.x0) / g.d), j = Math.floor((z - g.z0) / g.d), c = j * g.nx + i; if (i < 0 || j < 0 || i >= g.nx || j >= g.nz || g.code[c]) return null; if (y !== undefined && y - g.bed[c] > .45) return null; return Math.max(0, this.tex.image.data[c * 4]); }
  probe(tx, ty, x, y) { const d = this.depthAt(x, y); this.tag.hidden = d === null; if (d === null) return; const mm = Math.round(d * 1000); this.tag.textContent = mm < 1 ? this.L.dry : this.L.at(mm); this.tag.style.transform = `translate(${Math.min(innerWidth - 70, Math.max(70, tx))}px,${Math.max(40, ty)}px) translate(-50%,-100%)`; }

  /* ---------- 面板 ---------- */
  draw() {
    const L = this.L, d = this.data, E = lang === 'en', keep = this.el.querySelectorAll('details'), open = [...keep].map(q => q.open);
    this.el.innerHTML = `<header><h2>${L.title}</h2><button data-f="fold">${this.folded ? L.unfold : L.fold}</button><button data-f="close" aria-label="${L.close}"><svg><use href="#i-x"/></svg></button></header>
      <div class="body"><div class="seg">${[[10, L.p10], [40, L.p40], [80, L.p80]].map(([v, n]) => `<button data-f="p" data-v="${v}">${n}<kbd style="display:block">${v} mm/h</kbd></button>`).join('')}</div>
      <div class="row"><span>${L.rain}</span><input type="range" data-f="rain" min="0" max="100" step="1" aria-label="${L.rain} mm/h"><output data-o="rain"></output></div>
      <div class="row"><span>${L.dur}</span><input type="range" data-f="end" min="5" max="180" step="5" aria-label="${L.dur} ${L.min}"><output data-o="end"></output></div></div>
      <div class="run"><button class="main" data-f="run"></button><button data-f="reset">${L.reset}</button></div>
      <div class="num"><span data-o="prog"></span></div><div class="prog"><b></b></div>
      <dl><dt>${L.total}</dt><dd data-o="total"></dd><dt>${L.max}</dt><dd data-o="max"></dd><dt>${L.where}</dt><dd data-o="where"></dd><dt>${L.over}</dt><dd data-o="over"></dd></dl>
      <div class="opt"><div class="leg"></div><div class="num"><span>0</span><span>50</span><span>100</span><span>150</span><span>200+ mm</span></div><p class="hint">${L.hint}</p><button class="top" data-f="top">${L.top}</button>
      <details><summary>${L.drains}</summary><div class="dr">${d.drains.map(q => `<span>${E ? q.en : q.zh}</span><input type="number" min="0" max="100" step="0.1" data-q="${q.id}" value="${this.qmax[q.id]}" aria-label="${E ? q.en : q.zh} L/s"><span>L/s</span>`).join('')}</div></details>
      <details><summary>${L.how}</summary>${how(this.g.d, d.classes).map(p => `<p>${p}</p>`).join('')}</details></div><p class="warn">${L.warn}</p>`;
    this.el.querySelectorAll('details').forEach((q, i) => { q.open = !!open[i]; }); this.el.classList.toggle('fold', this.folded);
    this.el.onclick = e => { const b = e.target.closest('button[data-f]'); if (!b) return; const f = b.dataset.f;
      if (f === 'close') this.toggle(false); else if (f === 'fold') { this.folded = !this.folded; this.el.classList.toggle('fold', this.folded); b.textContent = this.folded ? this.L.unfold : this.L.fold; } else if (f === 'p') { this.rain = +b.dataset.v; this.push(); this.outs(); } else if (f === 'reset') this.send('reset'); else if (f === 'run') this.run(); else if (f === 'top') this.above(); else if (f === 'go') this.goto(); };
    this.el.oninput = e => { const f = e.target.dataset.f; if (f === 'rain' || f === 'end') { this[f] = +e.target.value; this.push(); this.outs(); } };
    this.el.onchange = e => { const q = e.target.dataset.q; if (!q) return; const v = Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)); e.target.value = v; this.qmax[q] = v; this.send('set', { qmax: this.qmax }); }; this.outs(); this.stats();
  }
  run() { if (this.state === 'run') return this.send('pause'); this.push(); this.send('run'); if (this.app.input.touch && !this.folded) { this.folded = true; this.draw(); } }
  o(k) { return this.el.querySelector(`[data-o=${k}]`); }
  outs() { const L = this.L; this.el.querySelector('[data-f=rain]').value = this.rain; this.el.querySelector('[data-f=end]').value = this.end; this.o('rain').textContent = this.rain + ' mm/h'; this.o('end').textContent = `${this.end} ${L.min}`; this.el.querySelectorAll('[data-f=p]').forEach(b => { b.classList.toggle('on', +b.dataset.v === this.rain); b.setAttribute('aria-pressed', +b.dataset.v === this.rain); }); }
  stats() {
    if (!this.el.firstChild) return; const L = this.L, m = this.frame, E = lang === 'en', t = m ? m.t / 60 : 0; this.el.querySelector('[data-f=run]').textContent = this.state === 'run' ? L.pause : this.state === 'pause' && t > 0 ? L.go : this.state === 'done' ? L.again : L.start;
    this.o('prog').textContent = this.state === 'done' ? L.done : L.prog(t.toFixed(0), this.end); this.el.querySelector('.prog b').style.width = Math.min(100, 100 * t / this.end) + '%'; if (!m) return;
    this.o('total').textContent = `${m.mm.toFixed(1)} mm / ${m.m3.toFixed(1)} m³`; this.o('max').textContent = m.max ? Math.round(m.max.h * 1000) + ' mm' : '0 mm'; const w = this.o('where'), txt = m.max ? this.data.zones[m.max.zone][E ? 1 : 0] : ''; if (w.dataset.t !== txt + E) { w.dataset.t = txt + E; w.innerHTML = txt ? `<button data-f="go">${E ? txt.replace(/^[a-z]/, c => c.toUpperCase()) : txt}</button>` : L.none; } this.o('over').textContent = m.over.toFixed(0) + ' m²';
  }
  /** 从高处看：借用现有的无人机视角 */
  fly(x, y, z, pitch, yaw) { const a = this.app; a.input.unlock(); a.setView('fly'); a.s.fly = [x, y, z]; a.s.yaw = yaw; a.s.pitch = pitch; a.touched(3); }
  above() { const tall = innerWidth < innerHeight; this.fly(tall ? 5 : 2, tall ? 58 : 44, 9, -1.4, 0); }
/** 去最深的地方：八个方向里挑一个没被房子挡住的 */
  goto() {
    const m = this.frame && this.frame.max; if (!m) return; const w = this.app.world, p = new THREE.Vector3(m.x, m.y + 1.4, m.z); let best = null;
    for (const [r, h] of [[4.2, 3.6], [3, 5], [1.5, 7], [.4, 11]]) { for (let i = 0; i < 8 && !best; i++) { const a = i * Math.PI / 4, d = new THREE.Vector3(Math.sin(a) * r, h - 1.4, Math.cos(a) * r), l = d.length(); if (!w.cast(p, d.divideScalar(l), { far: l + .3, glass: true, only: new Set(['site', 'ext']) })) best = [a, r, h]; } if (best) break; }
    const [a, r, h] = best || [0, .4, 11]; this.fly(m.x + Math.sin(a) * r, m.y + h, m.z + Math.cos(a) * r, -Math.atan2(h - .3, r) + (innerWidth < innerHeight ? .24 : 0), a);
  }
}
