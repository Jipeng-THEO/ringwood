// 读文件：.bin 是 gzip 过的二进制；读不到就试同名 .json {"b64": "..."}。进度按真实字节算。
export class LoadError extends Error {}

export const progress = {
  jobs: new Map(), listeners: new Set(),
  set(key, done, total) { this.jobs.set(key, { done, total }); this.emit(); },
  end(key) { this.jobs.delete(key); this.emit(); },
  sum() { let d = 0, t = 0; for (const j of this.jobs.values()) { d += j.done; t += Math.max(j.total, j.done); } return { done: d, total: t, count: this.jobs.size }; },
  emit() { const s = this.sum(); for (const f of this.listeners) f(s); },
};

async function readStream(res, onBytes) {
  if (!res.body || !res.body.getReader) { const b = new Uint8Array(await res.arrayBuffer()); onBytes(b.length); return b; }
  const reader = res.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onBytes(n); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}

function fromB64(s) { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; }

async function gunzip(u) {
  if (u[0] !== 0x1f || u[1] !== 0x8b) return u;               // 服务器已经解开了
  if (typeof DecompressionStream === 'undefined') throw new LoadError('这个浏览器太旧，解不开模型文件。请更新系统或换新版 Safari / Chrome。');
  const s = new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** 读一个文件，返回解压后的 Uint8Array。size = index.json 里写的压缩后大小 */
export async function readBin(path, size = 0) {
  progress.set(path, 0, size);
  try {
    let err;
    for (let k = 0; k < 3; k++) {
      for (const alt of [path, path.replace(/(\.bin|\.json\.gz)$/, m => m === '.bin' ? '.json' : '.gz.json')]) {
        try {
          const res = await fetch(alt);
          if (!res.ok) { err = new LoadError(`${alt}（${res.status}）`); continue; }
          let u = await readStream(res, n => progress.set(path, alt === path ? n : n * .75, size || n));
          if (alt !== path) u = fromB64(JSON.parse(new TextDecoder().decode(u)).b64);
          return await gunzip(u);
        } catch (e) { err = e; }
      }
      await new Promise(r => setTimeout(r, 400 * (k + 1)));
    }
    throw err instanceof LoadError ? err : new LoadError(`${path}（${err && err.message || '网络断了'}）`);
  } finally { progress.end(path); }
}

export async function readJson(path, size = 0) {
  progress.set(path, 0, size);
  try {
    const res = await fetch(path);
    if (!res.ok) throw new LoadError(`${path}（${res.status}）`);
    return JSON.parse(new TextDecoder().decode(await readStream(res, n => progress.set(path, n, size || n))));
  } finally { progress.end(path); }
}
