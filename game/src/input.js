// Input: arrow keys / WASD held to move, a click on any corridor cell routes
// the keeper there along the shortest path, and touch works by swipe or by
// holding the side-panel d-pad. Discrete actions (start, pause, restart,
// mute, help) are reported through a callback so main.js owns the screens.

import { STAGE_W, STAGE_H, cellAtPoint, dpadButtons } from './render.js';

const KEY_DIRS = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

export class Input {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = hooks; // {onAction(name), onRoute(cell), maze()}
    this.held = [];
    this.touchDir = null;
    this.swipeDir = null;
    this.swipeUntil = 0;
    this.pointerStart = null;

    window.addEventListener('keydown', (e) => {
      if (KEY_DIRS[e.code]) {
        e.preventDefault();
        if (!this.held.includes(e.code)) this.held.push(e.code);
        this.hooks.onAction('any');
        return;
      }
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); this.hooks.onAction('confirm'); }
      else if (e.code === 'KeyP' || e.code === 'Escape') this.hooks.onAction('pause');
      else if (e.code === 'KeyR') this.hooks.onAction('restart');
      else if (e.code === 'KeyM') this.hooks.onAction('mute');
      else if (e.code === 'KeyH') this.hooks.onAction('help');
    });
    window.addEventListener('keyup', (e) => {
      this.held = this.held.filter((c) => c !== e.code);
    });
    window.addEventListener('blur', () => { this.held = []; this.touchDir = null; });

    canvas.addEventListener('pointerdown', (e) => {
      const p = this.toStage(e);
      this.pointerStart = p;
      this.hooks.onAction('any');
      for (const b of dpadButtons()) {
        if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 6) {
          this.touchDir = b.dir;
          return;
        }
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.pointerStart || this.touchDir) return;
      const p = this.toStage(e);
      const dx = p.x - this.pointerStart.x;
      const dy = p.y - this.pointerStart.y;
      if (Math.hypot(dx, dy) > 26) {
        this.swipeDir = Math.abs(dx) > Math.abs(dy)
          ? { x: Math.sign(dx), y: 0 }
          : { x: 0, y: Math.sign(dy) };
        this.swipeUntil = performance.now() + 650;
        this.pointerStart = p;
      }
    });
    const release = (e) => {
      const wasTap = this.pointerStart && !this.touchDir && !this.swipeDir;
      const p = this.toStage(e);
      this.touchDir = null;
      this.pointerStart = null;
      if (wasTap) {
        const cell = cellAtPoint(this.hooks.maze(), p.x, p.y);
        if (cell) this.hooks.onRoute(cell);
        else this.hooks.onAction('tap');
      }
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', () => {
      this.touchDir = null;
      this.pointerStart = null;
    });
  }

  toStage(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * STAGE_W,
      y: ((e.clientY - rect.top) / rect.height) * STAGE_H,
    };
  }

  /** Current desired direction; the most recently pressed key wins. */
  direction(now) {
    if (this.touchDir) return this.touchDir;
    if (this.swipeDir && now < this.swipeUntil) return this.swipeDir;
    this.swipeDir = null;
    for (let i = this.held.length - 1; i >= 0; i -= 1) {
      const d = KEY_DIRS[this.held[i]];
      if (d) return d;
    }
    return { x: 0, y: 0 };
  }
}
