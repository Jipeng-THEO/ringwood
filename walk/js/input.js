// 键盘、鼠标、手指。鼠标锁不住（页面在框里）就按住拖动看，效果一样
const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range';

export class Input {
  constructor(canvas, on) {
    this.c = canvas; this.on = on; this.keys = new Set(); this.stick = { x: 0, y: 0 }; this.fly = 0; this.locked = false; this.noLock = false; this.touch = matchMedia('(pointer:coarse)').matches; this.pt = new Map();
    addEventListener('keydown', e => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return; const range = e.target.type === 'range'; if (range && e.code.startsWith('Arrow')) return;
      if (/^(Arrow|Space)/.test(e.code) && !(e.code === 'Space' && e.target.tagName === 'BUTTON')) e.preventDefault(); if (!e.repeat) { this.keys.add(e.code); on.key(e.code, e); } });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear()); document.addEventListener('visibilitychange', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; on.lock(this.locked); });
    document.addEventListener('pointerlockerror', () => { this.noLock = true; });
    document.addEventListener('mousemove', e => { if (this.locked && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) on.look(e.movementX * .0022, e.movementY * .0022, true); });
    canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.sawTouch(); canvas.focus({ preventScroll: true }); if (this.locked) return; this.pt.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), drag: false }); try { canvas.setPointerCapture(e.pointerId); } catch { /* 有的浏览器不给 */ } });
    canvas.addEventListener('pointermove', e => {
      const p = this.pt.get(e.pointerId); if (!p || this.locked) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (!p.drag && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > (e.pointerType === 'touch' ? 9 : 5)) p.drag = true; if (!p.drag) return;
      if (this.pt.size === 2) { const [a, b] = [...this.pt.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y); p.x = e.clientX; p.y = e.clientY; const d1 = Math.hypot(a.x - b.x, a.y - b.y); if (d0 > 10 && d1 > 10) on.zoom(d0 / d1); on.pan(dx / 2, dy / 2); return; }
      p.x = e.clientX; p.y = e.clientY; const k = e.pointerType === 'touch' ? .0052 : .0036; if (e.shiftKey || e.buttons === 2) on.pan(dx, dy); else on.look(dx * k, dy * k, false); });
    const up = e => { const p = this.pt.get(e.pointerId); this.pt.delete(e.pointerId); if (!p || p.drag || e.type === 'pointercancel' || performance.now() - p.t > 600) return; on.tap(e.clientX, e.clientY, e.pointerType === 'mouse'); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('click', () => { if (this.locked) on.tap(innerWidth / 2, innerHeight / 2, true, true); });
    canvas.addEventListener('wheel', e => { e.preventDefault(); on.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0022)); }, { passive: false });
  }
  sawTouch() { if (!this.touch) { this.touch = true; this.on.touch(); } }
  lock() { if (this.noLock || this.locked || !this.c.requestPointerLock) return false; try { const p = this.c.requestPointerLock(); if (p && p.catch) p.catch(() => { this.noLock = true; }); return true; } catch { this.noLock = true; return false; } }
  unlock() { if (this.locked) document.exitPointerLock(); }
  bindStick(el) {
    const knob = el.firstElementChild; let id = null; const set = e => { const r = el.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * .8), y = (e.clientY - r.top - R) / (R * .8); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick.x = Math.abs(x) < .1 ? 0 : x; this.stick.y = Math.abs(y) < .1 ? 0 : y; knob.style.transform = `translate(${x * R * .62}px,${y * R * .62}px)`; };
    const end = e => { if (e.pointerId !== id) return; id = null; this.stick.x = this.stick.y = 0; knob.style.transform = ''; };
    el.addEventListener('pointerdown', e => { id = e.pointerId; try { el.setPointerCapture(id); } catch { /* 同上 */ } set(e); e.preventDefault(); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); }); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  bindFly(root) { root.querySelectorAll('[data-fly]').forEach(b => { b.addEventListener('pointerdown', e => { this.fly = +b.dataset.fly; e.preventDefault(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { this.fly = 0; }); }); }
  /** 前后左右，-1..1；run：按住 Shift 或把摇杆推到头 */
  axes() {
    const k = this.keys, h = (...c) => c.some(x => k.has(x)); let x = (h('KeyD', 'ArrowRight') ? 1 : 0) - (h('KeyA', 'ArrowLeft') ? 1 : 0) + this.stick.x, y = (h('KeyW', 'ArrowUp') ? 1 : 0) - (h('KeyS', 'ArrowDown') ? 1 : 0) - this.stick.y; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y, up: (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0) + this.fly, run: h('ShiftLeft', 'ShiftRight') || Math.hypot(this.stick.x, this.stick.y) > .97 };
  }
}
