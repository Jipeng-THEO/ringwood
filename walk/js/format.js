// 数据文件怎么拆（写法见 FORMAT.md，由 py/pack.py 生成）。其他模块只用这里返回的东西
function open(u8) {
  const n = new DataView(u8.buffer, u8.byteOffset, 4).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + n))), base = u8.byteOffset + 4 + n;
  return { head, buf: (name, T) => { const [o, len] = head.buffers[name], a = base + o; return a % T.BYTES_PER_ELEMENT ? new T(u8.buffer.slice(a, a + len)) : new T(u8.buffer, a, len / T.BYTES_PER_ELEMENT); } };
}

/** 一套房的一层。坐标每点占 4 格（第 4 格空着），显卡读得快；真实米数 = pos*scale+origin */
export function parseLayer(u8, index) {
  const { head: h, buf } = open(u8), nv = h.nv, dp = buf('pos', Int16Array), dn = buf('nrm', Int8Array), dl = buf('light', Uint8Array), hw = buf('index', Uint32Array);
  const pos = new Int16Array(nv * 4), nrm = new Int8Array(nv * 4), light = new Uint8Array(nv * 4), idx = nv > 65535 ? new Uint32Array(h.ni) : new Uint16Array(h.ni);
  for (let a = 0; a < 3; a++) { let v = 0; const o = a * nv; for (let i = 0; i < nv; i++) { v = (v + dp[o + i]) << 16 >> 16; pos[i * 4 + a] = v; nrm[i * 4 + a] = dn[o + i]; light[i * 4 + a] = dl[o + i]; } }
  let next = 0; for (let i = 0; i < h.ni; i++) { const d = hw[i]; idx[i] = next - d; if (d === 0) next++; }
  const G = g => g.map(([mat, start, count]) => ({ mat, start, count })), nodes = h.nodes && h.nodes.map(n => ({ groups: G(n.groups), door: index.doorById.get(n.door) || null }));
  return { pos, nrm, light, mid: buf('mid', Uint16Array).slice(), index: idx, scale: h.scale, origin: h.origin.map((o, a) => o + 32768 * h.scale[a]), groups: nodes ? nodes.flatMap(n => n.groups) : G(h.groups), nodes, lit: h.lit, member: (N, i) => N[h.members[i]], memberId: i => h.members[i] };
}

export function parseNav(u8) {
  const { head: h, buf } = open(u8), count = buf('count', Uint8Array), t = buf('top', Int16Array), f = buf('free', Uint8Array), g = buf('flag', Uint8Array), start = new Uint32Array(count.length + 1); for (let i = 0; i < count.length; i++) start[i + 1] = start[i] + count[i];
  return { x0: h.ox, z0: h.oz, cell: h.cell, nx: h.nx, nz: h.nz, start, top: Float32Array.from(t, v => v / 1000), head: Float32Array.from(f, v => v / 50), stand: Uint8Array.from(g, v => (v & 3) === 3 ? 1 : 0) };
}

/** index.json -> 页面用的样子 */
export function normIndex(d) {
  const files = {}; for (const [k, f] of Object.entries(d.files)) files[k] = f.size; const file = Object.fromEntries(Object.entries(d.files).map(([k, f]) => [k, f.file])), lvKey = ['G', 'L1', 'L2'];
  const units = d.units.filter(u => d.files[u.id + '_ext']).map(u => { const b = d.files[u.id + '_int'] || d.files[u.id + '_ext'], e = d.files[u.id + '_ext'], o = (d.outside || []).find(q => q.unit === u.id), lv = u.levels.filter(l => l.y !== null);
    return { id: u.id, pair: u.paired_with || null, bbox: [...b.box[0], ...b.box[1].map((v, i) => i === 1 ? e.box[1][1] : v)], levels: lv.map(l => ({ key: l.level, label: l.zh, y: l.y })), front: o ? { pos: o.pos, yaw: o.yaw } : null }; });
  const rooms = []; for (const r of d.rooms) { const u = units.find(q => q.id === r.unit); if (!u) continue; for (const s of r.spots) rooms.push({ id: r.id + '/' + s.name, unit: r.unit, lv: u.levels.findIndex(l => l.key === r.level), label: s.name_zh, en: s.name, pos: s.pos, yaw: s.yaw, poly: r.poly, area: r.area, walkable: s.walkable }); }
  // 同名的房间加上序号，按钮不会一样
  for (const r of rooms) { const same = rooms.filter(q => q.unit === r.unit && q.lv === r.lv && q.label === r.label); if (same.length > 1 && !r.n) same.forEach((q, i) => { q.n = i + 1; }); } for (const r of rooms) if (r.n) r.label += ' ' + '甲乙丙丁戊'[r.n - 1];
  for (const u of units) if (!u.front) { const r = rooms.find(q => q.unit === u.id && q.en === 'ENTRY') || rooms.find(q => q.unit === u.id); u.front = r ? { pos: r.pos, yaw: r.yaw } : { pos: [u.bbox[0], u.levels[0].y, u.bbox[5] + 2], yaw: 0 }; }
  const s = d.files.SITE_site ? d.files.SITE_site.box : null, lo = a => Math.min(...units.map(u => u.bbox[a])), hi = a => Math.max(...units.map(u => u.bbox[a + 3])), bounds = [lo(0), lo(1), lo(2), hi(0), hi(1), hi(2)], sun = d.sun || {};
  return { units, rooms, street: (d.outside || []).filter(o => o.unit === 'SITE'), mats: d.mats, doors: d.doors, doorById: new Map(d.doors.map(x => [x.id, { ...x }])), files, file, lamps: (d.lamps || []).filter(l => l.pos), bounds, siteBox: s ? [...s[0], ...s[1]] : bounds, faults: d.faults || [], nav: d.nav, sun: { lat: sun.lat || -37.81, lon: sun.lon || 145.23, tz: 11, day: 15, label: ' 1 月 15 日（夏天）' } };
}
export const normNames = d => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, { name: v[0], src: v[1] || '', tag: v[2] }]));
