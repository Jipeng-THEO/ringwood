// 后台线程：在这里算水，画面和走路不受影响
import { Flood } from './solver.js';
const SLOW = 45;                       // 每秒真实时间算不到 45 秒雨，就换 1 m 网格
let data, sim = null, k = 0, auto = true, qmax = null, rain = 40, end = 1800, on = false, posted = 0, spent = 0, from = 0, checked = false;
// 接着算下一段。不用 setTimeout：浏览器会在两段之间空等，慢好几倍。中间照样收得到“暂停”
const ch = new MessageChannel(); let queued = false; ch.port1.onmessage = () => { queued = false; tick(); }; const next = () => { if (!queued) { queued = true; ch.port2.postMessage(0); } };

function make() { sim = new Flood(data, k, { qmax }); spent = 0; from = 0; }
function post(state) {
  const g = sim.g, h = new Float32Array(g.nx * g.nz).fill(-1); for (let i = 0; i < sim.N; i++) h[sim.cells[i]] = sim.h[i];
  const m = sim.deepest(), v = sim.v, q = {}; for (const d of sim.drains) q[d.id] = d.q * 1000;
  postMessage({ type: 'frame', k, state, h, t: sim.t, end, rain, mm: sim.area ? v.rain / sim.area * 1000 : 0, m3: v.rain / sim.area * sim.siteArea, max: m && m.h > .001 ? { h: m.h, x: m.x, y: m.y, z: m.z, zone: m.zone } : null, over: sim.areaMax, overNow: sim.areaNow, q, error: sim.error(), rate: spent ? (sim.t - from) / spent * 1000 : 0 }, [h.buffer]);
  posted = performance.now();
}
function tick() {
  if (!on) return; const t0 = performance.now(); let t = t0;
  while (t - t0 < 30 && sim.t < end - 1e-6) { for (let i = 0; i < 12 && sim.t < end - 1e-6; i++) sim.step(rain, end - sim.t); t = performance.now(); }
  spent += t - t0;
  if (auto && !checked && spent > 1500 && sim.t < end - 1e-6) { checked = true; if (k === 0 && (sim.t - from) / spent * 1000 < SLOW) { k = 1; make(); post('run'); return next(); } }
  if (sim.t >= end - 1e-6) { on = false; return post('done'); }
  if (t - posted > 100) post('run'); next();
}
onmessage = e => { const m = e.data;
  if (m.type === 'init') { data = m.data; qmax = m.qmax; if (m.k !== undefined) { k = m.k; auto = false; } make(); post('idle'); }
  else if (m.type === 'set') { if (m.rain !== undefined) rain = m.rain; if (m.end !== undefined) end = m.end; if (m.qmax) { qmax = m.qmax; sim.setQmax(qmax); } }
  else if (m.type === 'run') { if (sim.t >= end - 1e-6) sim.reset(); if (!on) { on = true; next(); } }
  else if (m.type === 'pause') { on = false; post('pause'); }
  else if (m.type === 'reset') { on = false; sim.reset(); spent = 0; from = 0; post('idle'); }
};
