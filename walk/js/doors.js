// 门：平开、推拉、车库翻板。关着的门挡人
import * as THREE from 'three';

export class Doors {
  constructor() { this.list = []; this.moved = false; }
  /** d: index.json 里的门 + 这里加上 mesh 和关门时占的位置（box：中心、方向、半长、半厚、高低） */
  add(d) { d.t = d.t || 0; d.want = d.want || 0; this.list.push(d); this.pose(d); }
  remove(unit, layer) { this.list = this.list.filter(d => !(d.unit === unit && d.layer === layer)); }
  pose(d) {
    if (!d.node) return; const e = d.t * d.t * (3 - 2 * d.t), m = d.node.matrix, [px, py, pz] = d.pivot; d.node.matrixAutoUpdate = false;
    if (d.type === 'slide') { const v = d.move || d.axis.map(a => a * d.open); m.makeTranslation(v[0] * e, v[1] * e, v[2] * e); }
    else if (d.type === 'lift' && d.path) {                    // 车库门一节一节：先直上，过了拐弯处往里平躺
      const w = d.path, T = d.open * e, R = w.radius, a = w.y_turn - R, q = R * Math.PI / 2, at = s => { if (s <= a) return [0, s]; if (s < a + q) { const f = (s - a) / R; return [R * (1 - Math.cos(f)), a + R * Math.sin(f)]; } return [R + s - a - q, w.y_turn]; };
      const [i0, y0] = at(w.s0 + T), [i1, y1] = at(w.s1 + T), inn = new THREE.Vector3(...w.inward);
      m.makeTranslation(px + inn.x * i0, y0, pz + inn.z * i0).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0, 1, 0).cross(inn).normalize(), Math.atan2(i1 - i0, y1 - y0))).multiply(new THREE.Matrix4().makeTranslation(-px, -w.s0, -pz));
    } else if (d.type === 'lift') m.makeTranslation(0, d.open * e, 0);
    else m.makeTranslation(px, py, pz).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...d.axis), d.open * e)).multiply(new THREE.Matrix4().makeTranslation(-px, -py, -pz));
    d.node.matrixWorldNeedsUpdate = true;
  }
  mates(d) { return d.group ? this.list.filter(o => o.unit === d.unit && o.group === d.group) : [d]; }
  /** 衣柜推拉门两扇互相叠，一次只开一扇；其他成组的一起动 */
  toggle(d) {
    const open = !d.want, all = this.mates(d), pair = d.kind === 'robe' && d.type === 'slide';
    for (const o of all) o.want = pair ? (o === d && open ? 1 : 0) : open ? 1 : 0; return open;
  }
  all(open, unit) { const seen = new Set(); for (const d of this.list) { if (unit && d.unit !== unit) continue; const pair = d.kind === 'robe' && d.type === 'slide'; if (pair) { d.want = open && !seen.has(d.group) ? 1 : 0; seen.add(d.group); } else d.want = open ? 1 : 0; } }
  update(dt, still) {
    let any = false;
    for (const d of this.list) if (d.t !== d.want) { const v = d.type === 'lift' ? .55 : 1.5; d.t = still ? d.want : d.want > d.t ? Math.min(1, d.t + dt * v) : Math.max(0, d.t - dt * v); this.pose(d); any = true; }
    return any;
  }
  /** 从 (x0,z0) 走到 (x1,z1) 会不会穿过关着的门。已经贴在门里的人可以走出去 */
  blocks(x0, z0, x1, z1, y) {
    for (const d of this.list) {
      const b = d.box; if (!b || d.t > .45 || d.want || Math.abs(x1 - b.cx) > 4 || Math.abs(z1 - b.cz) > 4) continue; if (y + 1.7 < b.y0 || y + .1 > b.y1) continue;
      const f = (x, z) => { const px = x - b.cx, pz = z - b.cz; return [Math.abs(px * b.ux + pz * b.uz) - b.hl, Math.abs(-px * b.uz + pz * b.ux) - b.hw]; };
      const [a, c] = f(x1, z1); if (a > .02 || c > .17) continue; const [p, q] = f(x0, z0);
      if (p <= .02 && q <= .17 && c >= q - 1e-6) continue; return true;
    }
    return false;
  }
  /** 手边、看着的那扇门 */
  near(x, y, z, dx, dz) {
    let best = null, bs = 1e9;
    for (const d of this.list) { const c = d.centre, vx = c[0] - x, vz = c[2] - z, r = Math.hypot(vx, vz); if (Math.abs(c[1] - (y + 1)) > 1.3 || r > Math.max(d.radius || 1.5, 1.5)) continue;
      const f = r < .35 ? 1 : (vx * dx + vz * dz) / r; if (f < .35) continue; const s = r - f * .9; if (s < bs) { bs = s; best = d; } }
    return best;
  }
}

/** 关门时门扇在地面上占的长条 */
export function footprint(pts) {
  let mx = 0, mz = 0, y0 = 1e9, y1 = -1e9; const n = pts.length / 3;
  for (let i = 0; i < pts.length; i += 3) { mx += pts[i]; mz += pts[i + 2]; y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); } mx /= n; mz /= n;
  let xx = 0, xz = 0, zz = 0; for (let i = 0; i < pts.length; i += 3) { const a = pts[i] - mx, b = pts[i + 2] - mz; xx += a * a; xz += a * b; zz += b * b; }
  const t = .5 * Math.atan2(2 * xz, xx - zz), ux = Math.cos(t), uz = Math.sin(t); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
  for (let i = 0; i < pts.length; i += 3) { const px = pts[i] - mx, pz = pts[i + 2] - mz, a = px * ux + pz * uz, b = -px * uz + pz * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  const a = (a0 + a1) / 2, b = (b0 + b1) / 2; return { cx: mx + a * ux - b * uz, cz: mz + a * uz + b * ux, ux, uz, hl: (a1 - a0) / 2, hw: (b1 - b0) / 2, y0, y1 };
}
