// 把每套房每一层文件变成画面，管理装进、放掉、透视开关
import * as THREE from 'three';
import { readBin } from './loader.js';
import { parseLayer } from './format.js';
import { realMaterial, sysMaterial, ghostFill, ghostLine, depthMaterial, isGlass, U } from './materials.js';
import { TriGrid, edgeIndex, hitTri } from './pick.js';
import { Doors, footprint } from './doors.js';

export const SYS = ['frame', 'steel', 'plumb', 'elec', 'insul'];
export const LAYER_NAME = { ext: '外面', int: '室内', door: '门', frame: '木架', steel: '钢梁', plumb: '水管', elec: '电线空调', insul: '保温', site: '场地', under: '地下' };
const PIPE = /污水|雨水|冷水|热水|地漏|管箍/;                  // 地下的管

export class World {
  constructor(scene, index) {
    this.scene = scene; this.index = index; this.layers = new Map(); this.busy = new Map(); this.doors = new Doors(); this.real = new Map(); this.sys = new Map();
    this.focus = null; this.see = 'none'; this.show = new Set(); this.dirty = true; this.version = 0;
  }
  /** 联排的两家共用一道墙，墙里的东西只画在其中一家，所以两家一起装 */
  team(u = this.focus) { const p = u && this.index.units.find(x => x.id === u); return p ? [u, p.pair].filter(x => x && this.has(x, 'ext')) : []; }
  get(u, l) { return this.layers.get(u + '_' + l); }
  has(u, l) { return !!this.index.files[u + '_' + l]; }
  realMat(i, inside) { const k = i + (inside ? 'i' : ''); if (!this.real.has(k)) this.real.set(k, realMaterial(this.index.mats[i], inside)); return this.real.get(k); }
  /** 没装进来的那几家，玻璃画成不透的，免得看见空壳 */
  farGlass() { return this.fg || (this.fg = realMaterial({ name: '远处玻璃', rgb: [58, 74, 86] })); }
  sysMat(i, l) { const k = l + i; if (!this.sys.has(k)) this.sys.set(k, sysMaterial(this.index.mats[i], l)); return this.sys.get(k); }

  /** 读一个文件并放进场景。重复叫只读一次 */
  async load(u, l) {
    const key = u + '_' + l; if (this.layers.has(key)) return this.layers.get(key); if (this.busy.has(key)) return this.busy.get(key); if (!this.has(u, l)) return null;
    const p = (async () => { const u8 = await readBin(`./data/${this.index.file[key]}`, this.index.files[key]); const L = this.build(u, l, parseLayer(u8, this.index, u, l)); this.layers.set(key, L); this.apply(); return L; })();
    this.busy.set(key, p); try { return await p; } finally { this.busy.delete(key); }
  }

  build(u, l, d) {
    const L = { unit: u, name: l, d, meshes: [], sys: SYS.includes(l) || l === 'under', grid: null };
    const attr = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', L.aPos); g.setAttribute('normal', L.aNrm); g.setAttribute('blight', L.aLight); g.setIndex(L.aIdx); return g; };
    L.aPos = new THREE.BufferAttribute(d.pos, 4); L.aNrm = new THREE.BufferAttribute(d.nrm, 4, true); L.aLight = new THREE.BufferAttribute(d.light, 4, true); L.aIdx = new THREE.BufferAttribute(d.index, 1);
    const root = L.root = new THREE.Group(); root.name = u + '_' + l; root.matrixAutoUpdate = false; this.scene.add(root);
    const place = m => { m.matrixAutoUpdate = false; m.matrix.makeScale(...d.scale).setPosition(...d.origin); return m; };
    const make = (parent, groups, tag, mats, cast) => {
      if (!groups.length) return null; const g = attr(), used = []; for (const q of groups) { let k = used.indexOf(q.mat); if (k < 0) { k = used.length; used.push(q.mat); } g.addGroup(q.start, q.count, k); }
      this.bound(g, d, groups); const m = place(new THREE.Mesh(g, used.map(mats))); m.castShadow = cast; m.receiveShadow = !L.sys; if (cast) m.customDepthMaterial = depthMaterial; m.userData.tag = tag; parent.add(m); L.meshes.push(m); return m;
    };
    const name = i => this.index.mats[i].name;
    const shell = (parent, groups) => {
      const rest = groups;
      make(parent, rest.filter(q => !isGlass(name(q.mat))), 'solid', i => this.realMat(i, l === 'int'), true); const gl = make(parent, rest.filter(q => isGlass(name(q.mat))), 'glass', i => this.realMat(i, l === 'int'), false); if (gl) { gl.renderOrder = 10; gl.userData.near = gl.material; gl.userData.far = gl.material.map((_, k) => this.farGlass()); }
    };
    if (l === 'under') { make(root, d.groups.filter(q => PIPE.test(name(q.mat))), 'pipe', i => this.sysMat(i, 'plumb'), false); make(root, d.groups.filter(q => !PIPE.test(name(q.mat))), 'soil', i => this.sysMat(i, 'under'), false); }
    else if (L.sys) { const m = make(root, d.groups, 'sys', i => this.sysMat(i, l), false); if (l === 'insul' && m) m.renderOrder = 5; }
    else if (d.nodes) { L.nodes = d.nodes; for (const n of d.nodes) this.addDoor(L, n, shell, d); }
    else shell(root, d.groups);
    L.attr = attr; L.place = place; return L;
  }
  bound(g, d, groups) {
    const b = new THREE.Box3(), p = new THREE.Vector3(); for (const q of groups) for (let i = q.start; i < q.start + q.count; i++) { const k = d.index[i] * 4; b.expandByPoint(p.set(d.pos[k], d.pos[k + 1], d.pos[k + 2])); }
    g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
  }
  addDoor(L, n, shell, d) {
    const node = new THREE.Group(); L.root.add(node); shell(node, n.groups); n.node = node;
    if (!n.door) return; const pts = []; for (const q of n.groups) for (let i = q.start; i < q.start + q.count; i += 1) { const k = d.index[i] * 4; pts.push(d.pos[k] * d.scale[0] + d.origin[0], d.pos[k + 1] * d.scale[1] + d.origin[1], d.pos[k + 2] * d.scale[2] + d.origin[2]); }
    this.doors.add(Object.assign(n.door, { unit: L.unit, layer: L.name, node, box: footprint(pts), t: 0, want: n.door.want || 0, inside: !['entry', 'external', 'garage', 'gate', 'sliding glass'].includes(n.door.kind) }));
  }

  /** 透视用的薄玻璃壳和边线，第一次用到才算 */
  ghost(L) {
    if (L.ghost || L.sys) return; L.ghost = [];
    const fill = (parent, groups) => { const g = L.attr(); let s = Infinity, e = 0; for (const q of groups) { s = Math.min(s, q.start); e = Math.max(e, q.start + q.count); } g.setDrawRange(s, e - s); this.bound(g, L.d, groups); const m = L.place(new THREE.Mesh(g, ghostFill)); m.renderOrder = 20; parent.add(m); L.ghost.push(m);
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', L.aPos); eg.setIndex(new THREE.BufferAttribute(edgeIndex(L.d.index.subarray(s, e), L.d.pos, L.d.scale), 1)); eg.boundingSphere = g.boundingSphere; eg.boundingBox = g.boundingBox; const k = L.place(new THREE.LineSegments(eg, ghostLine)); k.renderOrder = 21; parent.add(k); L.ghost.push(k); };
    if (L.nodes) for (const n of L.nodes) fill(n.node, n.groups); else fill(L.root, L.d.groups);
  }

  drop(u, l) {
    const key = u + '_' + l, L = this.layers.get(key); if (!L) return; this.layers.delete(key); this.scene.remove(L.root); if (L.nodes) this.doors.remove(u, l);
    for (const m of [...L.meshes, ...(L.ghost || [])]) m.geometry.dispose(); L.grid = null; L.d = null; this.version++;
  }

  /** 还没读进来的隐藏层 */
  missing() { const m = this.team().flatMap(u => [...this.need()].map(l => [u, l])); if (this.wantUnder()) m.push(['SITE', 'under']); return m.filter(([u, l]) => this.has(u, l) && !this.get(u, l)); }
  /** 现在要哪些隐藏层：看木架/钢梁/…，或者透视镜、剖切要全部 */
  need() {
    const s = new Set(); if (this.see === 'all') SYS.forEach(x => s.add(x)); else if (this.see !== 'none') s.add(this.see);
    if (this.inner) for (const x of this.inner) s.add(x); return s;
  }
  wantUnder() { return this.see === 'plumb' || this.see === 'all' || !!(this.inner && this.inner.size); }
  /** 装进 u 这套的室内和要看的层；其他套放掉。返回装好的 promise */
  async enter(u) {
    this.focus = u; const keep = new Set(this.team(u));
    for (const L of [...this.layers.values()]) if (L.unit !== 'SITE' && !keep.has(L.unit) && (L.name === 'int' || L.sys)) this.drop(L.unit, L.name);
    await Promise.all(['ext', 'door', 'int', ...this.need()].flatMap(l => this.team(u).map(x => this.load(x, l)))); if (this.focus === u) this.apply();
  }
  leave() { this.focus = null; for (const L of [...this.layers.values()]) if (L.unit !== 'SITE' && (L.name === 'int' || L.sys)) this.drop(L.unit, L.name); this.apply(); }

  apply() {
    const team = new Set(this.team()), ghost = this.see !== 'none', need = this.need(); U.uInsul.value = this.see === 'insul' ? .6 : .16;
    for (const L of this.layers.values()) {
      if (this.solo && !team.has(L.unit) && L.unit !== 'SITE') { L.root.visible = false; continue; }
      if (L.name === 'under') { const all = this.see === 'all' || !ghost; L.root.visible = this.wantUnder(); for (const m of L.meshes) m.visible = m.userData.tag === 'pipe' || all; continue; }
      if (L.sys) { L.root.visible = team.has(L.unit) && need.has(L.name); continue; }
      const mine = team.has(L.unit) || L.unit === 'SITE'; if (ghost && mine) this.ghost(L);
      L.root.visible = !ghost || mine;
      for (const m of L.meshes) { m.visible = !ghost; if (m.userData.far) m.material = L.unit === 'SITE' || team.has(L.unit) && this.get(L.unit, 'int') ? m.userData.near : m.userData.far; } for (const m of L.ghost || []) m.visible = ghost;
      if (L.nodes) for (const n of L.nodes) n.node.visible = mine || !(n.door && n.door.inside);
    }
    this.version++; this.dirty = true;
  }

  grid(L) { if (!L.grid) L.grid = new TriGrid(L.d.pos, L.d.index, L.d.scale, L.d.origin); return L.grid; }
  /** 射线找最近的面。opt: {far, near, shellNear(墙从这个距离以后才算), only:Set, glass:要不要算玻璃} */
  cast(o, d, opt = {}) {
    let best = null; const far = opt.far || 60, O = [o.x, o.y, o.z], D = [d.x, d.y, d.z], topY = U.uTopY.value, cut = U.uCut.value;
    let near = opt.near || .01; if (cut.w > -1e5) { const v = d.x * cut.x + d.y * cut.y + d.z * cut.z; if (v > 1e-4) near = Math.max(near, (cut.w - (o.x * cut.x + o.y * cut.y + o.z * cut.z)) / v); }
    if (topY < 1e5 && O[1] > topY && d.y < 0) near = Math.max(near, (topY - O[1]) / d.y);
    for (const L of this.layers.values()) {
      if (!L.root.visible && !opt.hidden) continue; if (opt.only && !opt.only.has(L.name)) continue; if (L.name === 'door' && opt.noDoor) continue;
      const lim = best ? best.dist : far, start = L.sys ? near : Math.max(near, opt.shellNear || 0);
      if (L.nodes) { for (const n of L.nodes) { if (!n.node.visible) continue; const h = this.castNode(L, n, O, D, start, best ? best.dist : far); if (h) best = h; } continue; }
      const g = this.grid(L); let near2 = start; const ok = opt.glass ? null : t => !isGlass(this.index.mats[this.matOf(L, t)].name);
      const h = g.cast(O, D, near2, lim, ok); if (h) best = { dist: h.t, L, tri: h.tri, mat: this.matOf(L, h.tri), normal: g.normal(h.tri) };
    }
    if (best) best.point = new THREE.Vector3(o.x + d.x * best.dist, o.y + d.y * best.dist, o.z + d.z * best.dist); return best;
  }
  castNode(L, n, O, D, near, far) {
    const m = n.node.matrix, inv = new THREE.Matrix4().copy(m).invert(), o = new THREE.Vector3(...O).applyMatrix4(inv), q = new THREE.Vector3(...D).transformDirection(inv), d = L.d;
    if (n.door) { const b = n.door.box, c = new THREE.Vector3(b.cx, (b.y0 + b.y1) / 2, b.cz), r = Math.hypot(b.hl, b.hw, (b.y1 - b.y0) / 2); if (new THREE.Ray(o, q).distanceSqToPoint(c) > r * r) return null; }
    const oa = [o.x, o.y, o.z], da = [q.x, q.y, q.z]; let best = null;
    for (const g of n.groups) for (let t = g.start / 3; t < (g.start + g.count) / 3; t++) { const h = hitTri(d.pos, d.index, t, d.scale, d.origin, oa, da); if (h > near && h < far) { far = h; best = { dist: h, L, tri: t, mat: g.mat, node: n, normal: null }; } }
    return best;
  }
  matOf(L, tri) { const i = tri * 3; if (!L.sorted) L.sorted = [...L.d.groups].sort((a, b) => a.start - b.start); const G = L.sorted; let a = 0, b = G.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (G[m].start <= i) a = m; else b = m - 1; } return G[a].mat; }
  /** 构件编号 */
  memberOf(hit) { const d = hit.L.d; return d.mid ? d.mid[d.index[hit.tri * 3]] : -1; }

  /** 屋顶高度图：给雨用，屋里不下雨 */
  roofMap() {
    const cell = .2, B = this.index.bounds, x0 = B[0] - 2, z0 = B[2] - 2, w = Math.ceil((B[3] - B[0] + 4) / cell), h = Math.ceil((B[5] - B[2] + 4) / cell), data = new Float32Array(w * h).fill(-50);
    for (const L of this.layers.values()) { if (L.name !== 'ext' && L.name !== 'site') continue; const { pos, index, scale, origin } = L.d;
      for (let t = 0; t < index.length; t += 3) { const v = [0, 1, 2].map(k => { const i = index[t + k] * 4; return [(pos[i] * scale[0] + origin[0] - x0) / cell, pos[i + 1] * scale[1] + origin[1], (pos[i + 2] * scale[2] + origin[2] - z0) / cell]; });
        const [a, b, c] = v, den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(den) < 1e-6) continue;
        for (let j = Math.max(0, Math.floor(Math.min(a[2], b[2], c[2]))); j <= Math.min(h - 1, Math.max(a[2], b[2], c[2])); j++) for (let i = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); i <= Math.min(w - 1, Math.max(a[0], b[0], c[0])); i++) {
          const p = ((b[2] - c[2]) * (i + .5 - c[0]) + (c[0] - b[0]) * (j + .5 - c[2])) / den, q = ((c[2] - a[2]) * (i + .5 - c[0]) + (a[0] - c[0]) * (j + .5 - c[2])) / den; if (p < -.05 || q < -.05 || p + q > 1.05) continue;
          const y = p * a[1] + q * b[1] + (1 - p - q) * c[1]; if (y > data[j * w + i]) data[j * w + i] = y; } } }
    return { data, w, h, cell, x0, z0 };
  }
}
