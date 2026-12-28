// 走路：0.05 m 的格子，每格有几层可以站的高度。沿墙滑、上下楼、门挡人都在这里
export const STEP = .24, DROP = .24, RADIUS = .20, HEIGHT = 1.75;

export class Nav {
  /** {x0,z0,cell,nx,nz,start:Uint32Array,top:Float32Array(米),head:Float32Array(净高,米),stand:Uint8Array} */
  constructor(g) { Object.assign(this, g); }
  /** dz = -1：行号往北数（z 变小） */
  cellAt(x, z) { const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell * (this.dz || 1)); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i; }
  centre(c) { return [this.x0 + (c % this.nx + .5) * this.cell, this.z0 + (Math.floor(c / this.nx) + .5) * this.cell * (this.dz || 1)]; }
  /** 站在 y 附近能踩到的高度；没有就是 null */
  floor(x, z, y, up = STEP, down = DROP) {
    const c = this.cellAt(x, z); if (c < 0) return null; let best = null;
    for (let l = this.start[c]; l < this.start[c + 1]; l++) { if (!this.stand[l]) continue; const h = this.top[l]; if (h <= y + up + 1e-4 && h >= y - down - 1e-4 && (best === null || h > best)) best = h; }
    return best;
  }
  /** 下面第一层地面（任何高度，能不能站都算） */
  below(x, z, y) { const c = this.cellAt(x, z); if (c < 0) return null; let best = null; for (let l = this.start[c]; l < this.start[c + 1]; l++) { const h = this.top[l]; if (h <= y + .05 && (best === null || h > best)) best = h; } return best; }
  /** 离得最近、能站的点 */
  nearest(x, z, y, far = 2.5, dy = .6) {
    const R = Math.ceil(far / this.cell); let best = null, bd = 1e9;
    for (let r = 0; r <= R; r++) { if (best && r * this.cell > bd) break;
      for (let a = -r; a <= r; a++) for (const [i, j] of r ? [[a, -r], [a, r], [-r, a], [r, a]] : [[0, 0]]) { const px = x + i * this.cell, pz = z + j * this.cell, h = this.floor(px, pz, y, dy, dy); if (h === null) continue; const d = Math.hypot(i, j) * this.cell + Math.abs(h - y) * .5; if (d < bd) { bd = d; best = { x: px, y: h, z: pz }; } } }
    return best;
  }
}

const FAN = [0, 15, 30, 45, 60, 75, 85];
export class Body {
  constructor(nav, doors) { this.nav = nav; this.doors = doors; this.x = 0; this.y = 0; this.z = 0; this.eyeY = 0; this.side = 1; this.stuck = 0; }
  put(x, y, z) { const p = this.nav.nearest(x, z, y) || this.nav.nearest(x, z, y, 6, 2) || { x, y, z }; this.x = p.x; this.y = this.eyeY = p.y; this.z = p.z; return p; }
  try(nx, nz) { const h = this.nav.floor(nx, nz, this.y); if (h === null) return false; if (this.doors && this.doors.blocks(this.x, this.z, nx, nz, h)) return false; this.x = nx; this.z = nz; this.y = h; return true; }
  /** 走一段（米）。小步走；撞墙就换角度沿墙滑 */
  move(dx, dz) {
    const len = Math.hypot(dx, dz); if (len < 1e-6) return 0; const n = Math.ceil(len / .035), sx = dx / n, sz = dz / n, x0 = this.x, z0 = this.z;
    for (let i = 0; i < n; i++) {
      let ok = false; const h = this.hold;
      if (h && h.n-- > 0 && h.x * sx + h.z * sz > -1.1 * (h.x * h.x + h.z * h.z)) { if (this.try(this.x + h.x, this.z + h.z)) continue; } this.hold = null;
      // 推了半天没动多少（卡在小缺口里）：先试着往旁边让
      this.asked = (this.asked || 0) + len / n; if (!this.mark || this.asked > .4) { this.lost = !!this.mark && Math.hypot(this.x - this.mark[0], this.z - this.mark[1]) < .08; this.mark = [this.x, this.z]; this.asked = 0; }
      if (this.lost && !this.try(this.x + sx, this.z + sz)) { if (this.squeeze(sx, sz)) { this.lost = false; continue; } } else if (this.lost) continue;
      for (const a of FAN) { for (const s of a ? [this.side, -this.side] : [1]) { const r = a * s * Math.PI / 180, c = Math.cos(r), q = Math.sin(r), k = Math.max(c, .12);
        if (this.try(this.x + (sx * c - sz * q) * k, this.z + (sx * q + sz * c) * k)) { ok = true; if (a) this.side = s; break; } } if (ok) break; }
      if (!ok) ok = this.squeeze(sx, sz);
      if (!ok) { if (this.nav.floor(this.x, this.z, this.y) === null) { const p = this.nav.nearest(this.x, this.z, this.y, 1, .5); if (p) { this.x = p.x; this.y = p.y; this.z = p.z; } } break; }
    }
    return Math.hypot(this.x - x0, this.z - z0);
  }
  /** 正对门框边：往旁边让一点（最多 0.25 m）就能过去的，自动让 */
  squeeze(sx, sz) {
    const l = Math.hypot(sx, sz), fx = sx / l, fz = sz / l, f = (x, z) => this.nav.floor(x, z, this.y) !== null && !(this.doors && this.doors.blocks(this.x, this.z, x, z, this.y));
    for (const q of [this.side, -this.side]) for (let d = .05; d <= .25; d += .05) { const x = this.x - fz * q * d, z = this.z + fx * q * d; if (!f(x, z)) break; if ([.03, .06, .09, .12].every(k => f(x + fx * k, z + fz * k))) { this.side = q;
        for (const back of [0, .2, .5, 1]) { const hx = (-fz * q - fx * back) * l * .7, hz = (fx * q - fz * back) * l * .7; if (this.try(this.x + hx, this.z + hz)) { this.hold = { x: hx, z: hz, n: Math.ceil(d / (l * .7)) }; return true; } } return false; } }
    return false;
  }
  /** 眼睛高度跟着脚走，上楼不一顿一顿 */
  settle(dt) { const d = this.y - this.eyeY; if (Math.abs(d) > 1.2) this.eyeY = this.y; else this.eyeY += d * (1 - Math.exp(-dt * 11)); }
}
