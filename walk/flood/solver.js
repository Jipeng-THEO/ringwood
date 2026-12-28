// 二维浅水方程求解器（只留本页要用的部分）。只管算，不碰页面，后台线程和测试都用它
//
// 算法思路改自 HydroSim Web（https://github.com/Yoy0o/hydrosim-web，src/core/solver.ts），MIT 协议：
//   Copyright (c) 2026 HydroSim Web contributors
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
//   documentation files (the "Software"), to deal in the Software without restriction, including without limitation
//   the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
//   to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above
//   copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
//   THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
//   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
//   TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
// 取用：HLL 通量、Chen–Noelle 静水重构、隐式曼宁摩阻、CFL 自适应步长、水量核对。
// 本页加的：只算能走水的格、每格自己的渗透率、落水管汇入、雨水井按堰流进水并有排水上限。

const G = 9.81, HG = G / 2, DRY = 1e-5, MMH = 1 / 3.6e6;
export const WALL = -1, OPEN = -2;
const bytes = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };

/** flood.json 里的一张网格 -> 数组。code：0 走水，1 挡水（房子），2 地块外 */
export function readGrid(data, k) {
  const g = data.grids[k], bed = new Int16Array(bytes(g.bed).buffer);
  return { d: g.d, nx: g.nx, nz: g.nz, x0: data.x0, z0: data.z0, bed: Float64Array.from(bed, v => v / 1000), code: bytes(g.code), cls: bytes(g.cls), zone: bytes(g.zone), wx: new Int16Array(bytes(g.wx).buffer), wz: new Int16Array(bytes(g.wz).buffer), rain: bytes(g.rain), drainCells: g.drainCells, dpCells: g.dpCells };
}

export class Flood {
  /** opt.qmax：{出水点 id: L/s}；opt.fence：地界围栏 'wall' 挡水 / 'open' 让水流走；opt.roof：'ground' 屋面水落到地面 / 'pipe' 直接进管 */
  constructor(data, k = 0, opt = {}) {
    const g = this.g = readGrid(data, k), { nx, nz, d } = g, n = nx * nz, street = data.zones.findIndex(z => /^街道/.test(z[0])), crossing = data.zones.findIndex(z => z[0] === '公用车道路口'), cross1 = data.zones.findIndex(z => z[0] === 'U1 车道路口'), strip = data.zones.findIndex(z => z[0] === '北界狭条');
    this.data = data; this.d = d; this.A = d * d; this.opt = { fence: 'wall', roof: 'ground', ...opt };
    const id = new Int32Array(n).fill(-1), cells = []; for (let c = 0; c < n; c++) if (g.code[c] === 0) { id[c] = cells.length; cells.push(c); }
    const N = this.N = cells.length; this.cells = Int32Array.from(cells); this.id = id;
    const F = () => new Float64Array(N); this.z = F(); this.h = F(); this.qx = F(); this.qz = F(); this.u = F(); this.w = F(); this.n2 = F(); this.inf = F(); this.rf = F(); this.max = new Float32Array(N); this.site = new Uint8Array(N);
    const base = Math.min(...cells.map(c => g.bed[c]));  // 小数字算得准
    this.base = base; this.siteCells = 0;
    cells.forEach((c, i) => { const m = data.classes[g.cls[c]] || data.classes[1]; this.z[i] = g.bed[c] - base; this.n2[i] = G * m.n * m.n; this.inf[i] = m.infil * MMH; this.rf[i] = g.rain[c] / 255; this.site[i] = g.zone[c] === street || g.zone[c] === crossing || g.zone[c] === cross1 ? 0 : g.zone[c] === strip ? 2 : 1; });
    // 面：左右（上下）两格的编号，负数 = 边界
    const side = (c, i, j, edge) => { if (edge) return this.site[id[c]] ? (this.opt.fence === 'open' ? OPEN : WALL) : edge === 's' ? OPEN : WALL; const q = j * nx + i; if (id[q] >= 0) return id[q]; return g.code[q] === 2 && this.opt.fence === 'open' ? OPEN : WALL; };
    const X = [], Z = [], E = this.E = new Int32Array(N), W = this.W = new Int32Array(N), S = this.S = new Int32Array(N), T = this.T = new Int32Array(N);
    for (let a = 0; a < N; a++) { const c = cells[a], i = c % nx, j = (c / nx) | 0;
      if (i === 0 || id[c - 1] < 0) { W[a] = X.length / 2; X.push(side(c, i - 1, j, i === 0 && 'w'), a); } E[a] = X.length / 2; const r = side(c, i + 1, j, i === nx - 1 && 'e'); X.push(a, r); if (r >= 0) W[r] = E[a]; }
    for (let a = 0; a < N; a++) { const c = cells[a], i = c % nx, j = (c / nx) | 0;
      if (j === 0 || id[c - nx] < 0) { T[a] = Z.length / 2; Z.push(side(c, i, j - 1, j === 0 && 'n'), a); } S[a] = Z.length / 2; const r = side(c, i, j + 1, j === nz - 1 && 's'); Z.push(a, r); if (r >= 0) T[r] = S[a]; }
    this.X = Int32Array.from(X); this.Z = Int32Array.from(Z); const B = m => ({ f0: new Float64Array(m), f1: new Float64Array(m), f2: new Float64Array(m), hl: new Float64Array(m), hr: new Float64Array(m), zl: new Float64Array(m), zr: new Float64Array(m), top: new Float64Array(m).fill(-1e3) }); this.bx = B(X.length / 2); this.bz = B(Z.length / 2);
    // 挡土墙：墙顶在两格之间的边上
    for (let a = 0; a < N; a++) { const c = cells[a]; if (g.wx[c] > -32768) this.bx.top[E[a]] = g.wx[c] / 1000 - base; if (g.wz[c] > -32768) this.bz.top[S[a]] = g.wz[c] / 1000 - base; }
    this.drains = data.drains.map((q, i) => ({ id: q.id, perim: q.perim, qmax: ((opt.qmax && opt.qmax[q.id]) ?? q.qmax) / 1000, cells: g.drainCells[i].map(c => id[c]).filter(v => v >= 0), q: 0, vol: 0 }));
    this.spouts = data.downpipes.map((q, i) => ({ cell: id[g.dpCells[i]], area: q.area }));
    let a = 0, s = 0; for (let i = 0; i < N; i++) { a += this.rf[i]; if (this.site[i]) s += this.rf[i]; } const roof = this.spouts.reduce((p, q) => p + q.area, 0); this.area = a * this.A + roof; this.siteArea = s * this.A + roof; this.roofArea = roof;
    this.reset();
  }
  reset() { for (const a of [this.h, this.qx, this.qz, this.max]) a.fill(0); this.t = 0; this.steps = 0; this.v = { rain: 0, inf: 0, drain: 0, out: 0, pipe: 0, clip: 0 }; this.areaMax = 0; for (const q of this.drains) { q.q = 0; q.vol = 0; } this.dt = .05; }
  setQmax(m) { for (const q of this.drains) if (m[q.id] !== undefined) q.qmax = m[q.id] / 1000; }

  /** 一个方向上所有面的通量。返回最大波速 */
  sweep(L, un, ut, b) {
    const { h, z } = this, { f0, f1, f2, hl: HL, hr: HR, zl: ZL, zr: ZR, top } = b; let amax = 0;
    for (let k = 0, m = f0.length; k < m; k++) {
      const p = L[2 * k], q = L[2 * k + 1]; let hL, zL, uL, tL, hR, zR, uR, tR;
      if (p >= 0) { hL = h[p]; zL = z[p]; uL = un[p]; tL = ut[p]; } if (q >= 0) { hR = h[q]; zR = z[q]; uR = un[q]; tR = ut[q]; }
      // 边界：挡水 = 镜像；让水流走 = 照搬里面的，只许往外
      if (p < 0) { hL = hR; zL = zR; tL = tR; uL = p === OPEN && uR < 0 ? uR : -uR; if (p === OPEN) zL -= .02; } else if (q < 0) { hR = hL; zR = zL; tR = tL; uR = q === OPEN && uL > 0 ? uL : -uL; if (q === OPEN) zR -= .02; }
      const wL = hL + zL, wR = hR + zR; let s = zL > zR ? zL : zR, y; const wm = wL < wR ? wL : wR, wall = top[k]; if (s > wm) s = wm; y = s;
      if (wall > s) { s = wall < wL ? wall : wL; y = wall < wR ? wall : wR; }          // 有墙：两边各自只有高过墙顶的水能过
      let a = wL - s; if (a > hL) a = hL; if (a < 0) a = 0; let c = wR - y; if (c > hR) c = hR; if (c < 0) c = 0; HL[k] = a; HR[k] = c; ZL[k] = s; ZR[k] = y;
      if (a <= DRY && c <= DRY) { f0[k] = 0; f1[k] = HG * (a > c ? a * a : c * c); f2[k] = 0; if (a <= 0 && c <= 0) f1[k] = 0; continue; }
      const cL = Math.sqrt(G * a), cR = Math.sqrt(G * c); let sL, sR;
      if (a <= 0) { sL = uR - 2 * cR; sR = uR + cR; } else if (c <= 0) { sL = uL - cL; sR = uL + 2 * cL; } else { const us = .5 * (uL + uR) + cL - cR, cs = .5 * (cL + cR) + .25 * (uL - uR); sL = Math.min(uL - cL, us - cs); sR = Math.max(uR + cR, us + cs); }
      const qL = a * uL, qR = c * uR; let F;
      if (sL >= 0) { F = qL; f1[k] = qL * uL + HG * a * a; } else if (sR <= 0) { F = qR; f1[k] = qR * uR + HG * c * c; } else { const v = 1 / (sR - sL), ss = sL * sR; F = (sR * qL - sL * qR + ss * (c - a)) * v; f1[k] = (sR * (qL * uL + HG * a * a) - sL * (qR * uR + HG * c * c) + ss * (qR - qL)) * v; }
      if (p === WALL || q === WALL) F = 0; f0[k] = F; f2[k] = F >= 0 ? F * tL : F * tR; const m2 = -sL > sR ? -sL : sR; if (m2 > amax) amax = m2;
    }
    return amax;
  }

  /** 走一步。rain = 雨强 mm/h。返回这一步多少秒 */
  step(rain, dtMax = 1) {
    const { N, h, qx, qz, u, w, z, d, A, bx, bz, E, W, S, T, n2, inf, rf, max, site, v } = this;
    for (let i = 0; i < N; i++) { const q = h[i]; if (q > DRY) { u[i] = qx[i] / q; w[i] = qz[i] / q; } else u[i] = w[i] = 0; }
    const a = Math.max(this.sweep(this.X, u, w, bx), this.sweep(this.Z, w, u, bz)), dt = this.dt = Math.min(dtMax, .5, a > 0 ? .45 * d / a : .5), r = dt / d, R = rain * MMH * dt;
    let clip = 0, inS = 0, out = 0;
    for (const [L, b] of [[this.X, bx], [this.Z, bz]]) for (let k = 0, m = b.f0.length; k < m; k++) { if (L[2 * k] === OPEN) out -= b.f0[k]; else if (L[2 * k + 1] === OPEN) out += b.f0[k]; }
    for (let i = 0; i < N; i++) {
      const e = E[i], o = W[i], s = S[i], t = T[i]; let hn = h[i] - r * (bx.f0[e] - bx.f0[o] + bz.f0[s] - bz.f0[t]);
      let px = qx[i] - r * (bx.f1[e] - bx.f1[o] + bz.f2[s] - bz.f2[t] + HG * (bx.hl[e] + bx.hr[o]) * (bx.zl[e] - bx.zr[o])), pz = qz[i] - r * (bx.f2[e] - bx.f2[o] + bz.f1[s] - bz.f1[t] + HG * (bz.hl[s] + bz.hr[t]) * (bz.zl[s] - bz.zr[t]));
      if (hn < 0) { clip -= hn; hn = 0; px = pz = 0; }
      hn += R * rf[i]; const lose = Math.min(hn, inf[i] * dt); if (lose > 0) { const k = (hn - lose) / hn; px *= k; pz *= k; hn -= lose; inS += lose; }
      if (hn <= DRY) px = pz = 0; else { const q = Math.sqrt(px * px + pz * pz); if (q > 0) { const k = 2 / (1 + Math.sqrt(1 + 4 * dt * n2[i] / (hn * hn * Math.cbrt(hn)) * q)); px *= k; pz *= k; } }
      h[i] = hn; qx[i] = px; qz[i] = pz;
    }
    // 屋面水：从落水管落到地面，或者直接进管
    const roof = R * this.roofArea; if (this.opt.roof === 'pipe') v.pipe += roof; else for (const s of this.spouts) if (s.cell >= 0) h[s.cell] += R * s.area / A;
    // 出水点：箅子当堰（算一半堵住），再受管子排水上限限制
    for (const g of this.drains) { let have = 0; for (const c of g.cells) have += h[c]; if (have <= 0) { g.q = 0; continue; } const hm = have / g.cells.length, take = Math.min(g.qmax, .5 * 1.66 * g.perim * hm * Math.sqrt(hm)) * dt, lim = Math.min(take, .9 * have * A), k = 1 - lim / (have * A); for (const c of g.cells) { h[c] *= k; qx[c] *= k; qz[c] *= k; } g.q = lim / dt; g.vol += lim; v.drain += lim; }
    let wet = 0; for (let i = 0; i < N; i++) { if (h[i] > max[i]) max[i] = h[i]; if (h[i] > .05 && site[i] === 1) wet++; } this.areaNow = wet * A; if (this.areaNow > this.areaMax) this.areaMax = this.areaNow;
    v.rain += R * this.area; v.inf += inS * A; v.out += out * dt * d; v.clip += clip * A; this.t += dt; this.steps++; return dt;
  }
  volume() { let s = 0; for (let i = 0; i < this.N; i++) s += this.h[i]; return s * this.A; }
  /** 水量对不对得上（立方米） */
  error() { const v = this.v; return this.volume() - (v.rain - v.inf - v.drain - v.out - v.pipe + v.clip); }
  /** 地块里最深的一格。街道（估算标高）和北界 0.3 m 宽的窄条（比格子还窄）不算 */
  deepest(a = this.max) { let b = -1, m = 0; for (let i = 0; i < this.N; i++) if (this.site[i] === 1 && a[i] > m) { m = a[i]; b = i; } if (b < 0) return null; const c = this.cells[b], g = this.g; return { h: m, i: b, x: g.x0 + (c % g.nx + .5) * g.d, z: g.z0 + (((c / g.nx) | 0) + .5) * g.d, y: this.z[b] + this.base, zone: g.zone[c] }; }
}
