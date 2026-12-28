// 射线找面：把三角形放进 0.5 m 的格子，手机上也很快。准星看东西、卷尺、第三人称镜头都用它
const CELL = .5;

/** pos: 量化的 Int16 坐标，每点 4 格；真实坐标 = pos*scale+origin */
export class TriGrid {
  constructor(pos, index, scale, origin) {
    this.pos = pos; this.index = index; this.s = scale; this.o = origin;
    const nt = index.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < pos.length; i += 4) for (let a = 0; a < 3; a++) { const v = pos[i + a] * scale[a] + origin[a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    this.lo = lo; this.hi = hi; const n = this.n = [0, 1, 2].map(a => Math.max(1, Math.ceil((hi[a] - lo[a]) / CELL + 1e-6)));
    const count = new Uint32Array(n[0] * n[1] * n[2] + 1), r = new Int32Array(6);
    const each = f => { for (let t = 0; t < nt; t++) { this.range(t, r); for (let y = r[2]; y <= r[3]; y++) for (let z = r[4]; z <= r[5]; z++) for (let x = r[0]; x <= r[1]; x++) f(x + n[0] * (z + n[2] * y), t); } };
    each(c => count[c + 1]++); for (let i = 1; i < count.length; i++) count[i] += count[i - 1];
    const items = new Uint32Array(count[count.length - 1]), at = count.slice(); each((c, t) => { items[at[c]++] = t; });
    this.start = count; this.items = items; this.stamp = new Uint32Array(nt); this.tick = 0;
  }
  range(t, r) {
    for (let a = 0; a < 3; a++) { let l = Infinity, h = -Infinity; for (let k = 0; k < 3; k++) { const v = this.pos[this.index[t * 3 + k] * 4 + a] * this.s[a] + this.o[a]; if (v < l) l = v; if (v > h) h = v; }
      const m = this.n[a] - 1; r[a * 2] = Math.min(m, Math.max(0, Math.floor((l - this.lo[a]) / CELL))); r[a * 2 + 1] = Math.min(m, Math.max(0, Math.floor((h - this.lo[a]) / CELL))); }
  }
  /** 返回 {t, tri} 或 null。accept(tri) 可以挑材料 */
  cast(o, d, tMin, tMax, accept) {
    const { lo, hi, n } = this; let t0 = tMin, t1 = tMax;
    for (let a = 0; a < 3; a++) { if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) return null; continue; }
      let p = (lo[a] - o[a]) / d[a], q = (hi[a] - o[a]) / d[a]; if (p > q) [p, q] = [q, p]; if (p > t0) t0 = p; if (q < t1) t1 = q; }
    if (t0 > t1) return null;
    const c = [0, 0, 0], step = [0, 0, 0], next = [0, 0, 0], delta = [0, 0, 0];
    for (let a = 0; a < 3; a++) { const p = o[a] + d[a] * (t0 + 1e-6); c[a] = Math.min(n[a] - 1, Math.max(0, Math.floor((p - lo[a]) / CELL))); step[a] = d[a] > 0 ? 1 : -1;
      delta[a] = Math.abs(d[a]) < 1e-9 ? Infinity : CELL / Math.abs(d[a]); next[a] = Math.abs(d[a]) < 1e-9 ? Infinity : (lo[a] + (c[a] + (d[a] > 0 ? 1 : 0)) * CELL - o[a]) / d[a]; }
    const tick = ++this.tick; let best = t1, tri = -1;
    for (;;) {
      const cell = c[0] + n[0] * (c[2] + n[2] * c[1]);
      for (let i = this.start[cell]; i < this.start[cell + 1]; i++) { const t = this.items[i]; if (this.stamp[t] === tick) continue; this.stamp[t] = tick;
        const h = this.hit(t, o, d); if (h > tMin && h < best && (!accept || accept(t))) { best = h; tri = t; } }
      const a = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : (next[1] < next[2] ? 1 : 2);
      if (tri >= 0 && best <= next[a]) break; if (next[a] > best) break;
      c[a] += step[a]; if (c[a] < 0 || c[a] >= n[a]) break; next[a] += delta[a];
    }
    return tri < 0 ? null : { t: best, tri };
  }
  hit(t, o, d) { return hitTri(this.pos, this.index, t, this.s, this.o, o, d); }
  normal(t) { const v = k => [0, 1, 2].map(a => this.pos[this.index[t * 3 + k] * 4 + a] * this.s[a]); const [a, b, c] = [v(0), v(1), v(2)], e = [0, 1, 2].map(i => b[i] - a[i]), f = [0, 1, 2].map(i => c[i] - a[i]);
    const x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...x) || 1; return x.map(q => q / l); }
}

export function hitTri(P, I, t, S, O, o, d) {
  const i = I[t * 3] * 4, j = I[t * 3 + 1] * 4, k = I[t * 3 + 2] * 4;
  const ax = P[i] * S[0] + O[0], ay = P[i + 1] * S[1] + O[1], az = P[i + 2] * S[2] + O[2];
  const e1x = P[j] * S[0] + O[0] - ax, e1y = P[j + 1] * S[1] + O[1] - ay, e1z = P[j + 2] * S[2] + O[2] - az, e2x = P[k] * S[0] + O[0] - ax, e2y = P[k + 1] * S[1] + O[1] - ay, e2z = P[k + 2] * S[2] + O[2] - az;
  const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return -1; const inv = 1 / det, tx = o[0] - ax, ty = o[1] - ay, tz = o[2] - az, u = (tx * px + ty * py + tz * pz) * inv; if (u < -1e-5 || u > 1.00001) return -1;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (v < -1e-5 || u + v > 1.00001) return -1;
  return (e2x * qx + e2y * qy + e2z * qz) * inv;
}

/** 边线：只被一个三角形用到的边（顶点在折角处已经分开，所以正好是轮廓和折角）。太短的不画，手机省力 */
export function edgeIndex(index, pos, scale, minLen = .06) {
  const nVert = pos.length / 4, long = (a, b) => { a *= 4; b *= 4; return Math.hypot((pos[a] - pos[b]) * scale[0], (pos[a + 1] - pos[b + 1]) * scale[1], (pos[a + 2] - pos[b + 2]) * scale[2]) > minLen; };
  const m = index.length; let cap = 1; while (cap < m * 1.5) cap <<= 1; const mask = cap - 1, ka = new Uint32Array(cap), kb = new Uint32Array(cap), cnt = new Uint8Array(cap);
  for (let i = 0; i < m; i++) { let a = index[i], b = index[i % 3 === 2 ? i - 2 : i + 1]; if (a > b) { const t = a; a = b; b = t; }
    let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) & mask; while (cnt[h] && (ka[h] !== a || kb[h] !== b)) h = (h + 1) & mask; ka[h] = a; kb[h] = b; if (cnt[h] < 250) cnt[h]++; }
  let n = 0; for (let h = 0; h < cap; h++) if (cnt[h] === 1) { if (long(ka[h], kb[h])) n++; else cnt[h] = 2; } const out = nVert > 65535 ? new Uint32Array(n * 2) : new Uint16Array(n * 2); n = 0;
  for (let h = 0; h < cap; h++) if (cnt[h] === 1) { out[n++] = ka[h]; out[n++] = kb[h]; } return out;
}
